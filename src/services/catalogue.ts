/**
 * Service catalogue : accès typé à la base de prix (ouvrages, scénarios,
 * types de pièces). Source actuelle : JSON seedés depuis les fichiers Excel
 * métiers (scripts/export). Cible : tables Supabase `ouvrages`, `scenarios`,
 * `room_types` — l'interface reste identique.
 */
import ouvragesJson from "@/data/ouvrages.json";
import scenariosJson from "@/data/scenarios.json";
import roomTypesJson from "@/data/room-types.json";
import matrixJson from "@/data/ouvrage-room-matrix.json";
import type { Ouvrage, RoomType, Scenario, ScenarioItem } from "@/types";

export const ouvrages = ouvragesJson as unknown as Ouvrage[];
export const scenarios = scenariosJson as unknown as Scenario[];
export const roomTypes = roomTypesJson as unknown as RoomType[];

/** Ligne de la matrice Capibat : applicabilité d'un ouvrage par type de pièce. */
interface MatrixRow {
  metier: string;
  phase: string | null;
  categorie: string | null;
  designation: string | null;
  rooms: Record<string, boolean>;
}
const matrix = matrixJson as unknown as MatrixRow[];

export function getScenario(id: string): Scenario | undefined {
  return scenarios.find((s) => s.id === id);
}

const ouvrageById = new Map(ouvrages.map((o) => [o.id, o]));
export function getOuvrageById(id: string): Ouvrage | undefined {
  return ouvrageById.get(id);
}

export function getRoomType(id: string): RoomType | undefined {
  return roomTypes.find((r) => r.id === id);
}

/** Scénarios proposables pour un type de pièce (filtrés par métiers applicables). */
export function scenariosForRoomType(roomTypeId: string): Scenario[] {
  const rt = getRoomType(roomTypeId);
  if (!rt) return scenarios;
  return scenarios.filter((s) => s.metiers.some((m) => metierAppliesToRoom(m, roomTypeId)));
}

/* ----------------------- Matrice ouvrage ↔ type de pièce ----------------------- */

/**
 * Alias entre les ids de types de pièces (feuille « Type de pièces ») et les
 * clés de colonnes de la matrice (feuille « Ouvragestypes de pièces »), dont
 * les intitulés diffèrent légèrement.
 */
const ROOM_KEY_ALIASES: Record<string, string> = {
  "grenier-combles-amenages": "grenier-grenier-amenager",
  "salle-cinema-multimedia": "salle-cinema",
  "couloir-degagement": "couloir-degagement",
};

function matrixRoomKey(roomTypeId: string, rooms: Record<string, boolean>): string | undefined {
  if (roomTypeId in rooms) return roomTypeId;
  const alias = ROOM_KEY_ALIASES[roomTypeId];
  if (alias && alias in rooms) return alias;
  // Repli : recherche par préfixe (couloir-degagement ↔ couloir…).
  const base = roomTypeId.split("-")[0];
  return Object.keys(rooms).find((k) => k === base || k.startsWith(base));
}

/** Un métier s'applique-t-il à ce type de pièce ? (feuille « Type de pièces »). */
export function metierAppliesToRoom(metier: string, roomTypeId: string): boolean {
  const rt = getRoomType(roomTypeId);
  if (!rt) return true;
  return rt.metiers[metier] !== false;
}

const norm = (s: string | null | undefined) =>
  (s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

// Index matrice par métier|désignation normalisée.
const matrixIndex = new Map<string, MatrixRow>();
for (const row of matrix) {
  matrixIndex.set(`${row.metier}|${norm(row.designation)}`, row);
}

/**
 * Un ouvrage est-il pertinent pour ce type de pièce selon la matrice Capibat ?
 * Retourne `undefined` si la matrice n'a pas d'information (→ prédiction neutre).
 */
export function ouvrageAppliesToRoom(item: ScenarioItem, roomTypeId: string): boolean | undefined {
  const row = matrixIndex.get(`${item.metier}|${norm(item.designation)}`);
  if (!row) return undefined;
  const key = matrixRoomKey(roomTypeId, row.rooms);
  if (!key) return undefined;
  return row.rooms[key] === true;
}

/**
 * Ouvrages d'un scénario à PRÉSÉLECTIONNER pour un type de pièce (prédiction
 * matrice). Si la matrice ne renseigne aucun ouvrage du scénario, on retourne
 * tous les ouvrages (l'utilisateur affinera) — sinon on retourne les pertinents.
 */
export function predictedOuvrageIds(scenario: Scenario, roomTypeId: string): string[] {
  const verdicts = scenario.items.map((item) => ({ item, applies: ouvrageAppliesToRoom(item, roomTypeId) }));
  const connus = verdicts.filter((v) => v.applies !== undefined);
  if (connus.length === 0) return scenario.items.map((i) => i.id); // aucune info → tout proposé
  const retenus = connus.filter((v) => v.applies).map((v) => v.item.id);
  // Si la matrice exclut tout, on retient quand même les ouvrages sans info connue.
  return retenus.length > 0 ? retenus : verdicts.filter((v) => v.applies === undefined).map((v) => v.item.id);
}

export const METIERS = [
  { slug: "plomberie", label: "Plomberie" },
  { slug: "electricite", label: "Électricité" },
  { slug: "peinture", label: "Peinture" },
  { slug: "platrerie_isolation", label: "Plâtrerie / Isolation" },
  { slug: "revetement_sols_murs", label: "Revêtement des sols et murs" },
  { slug: "chaufferie_aeration", label: "Chaufferie / Aération" },
  { slug: "menuiserie", label: "Menuiserie" },
  { slug: "maconnerie", label: "Maçonnerie" },
  { slug: "toiture", label: "Toiture" },
] as const;
