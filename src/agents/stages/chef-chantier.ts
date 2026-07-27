/**
 * AGENT 1 — Chef de chantier.
 * Comprend le projet : analyse les descriptions libres, détecte les métiers,
 * les infos manquantes et les incohérences, et pose UNIQUEMENT les questions
 * utiles au chiffrage. Ne sélectionne aucun ouvrage (périmètre strict).
 *
 * Mode heuristique (0 token) par défaut ; bascule LLM si ctx.llm.enabled.
 */
import { registerAgent } from "@/agents/core/registry";
import type { AgentDefinition, Metier } from "@/agents/core/types";
import { roomTypes } from "@/services/catalogue";
import { computeRoomMetrics } from "@/calculateur/metrage";
import type { AgentRoom, ChefInput, ChefOutput, ChefQuestion } from "./contracts";

/** Mots-clés français → métier (détection dans les descriptions libres). */
const KEYWORDS: Record<Metier, string[]> = {
  peinture: ["peind", "peinture", "lessiv", "enduit", "rebouch", "blanc", "couleur"],
  platrerie_isolation: ["cloison", "placo", "plâtr", "platr", "isolation", "isoler", "doublage", "faux plafond", "ba13", "ossature"],
  electricite: ["électr", "electr", "prise", "interrupteur", "tableau", "luminaire", "spot", "câbl", "cabl", "courant", "rj45"],
  plomberie: ["plomb", "wc", "lavabo", "douche", "baignoire", "évier", "evier", "robinet", "chauffe-eau", "sanitaire", "fuite", "tuyau", "eau"],
  revetement_sols_murs: ["carrelage", "parquet", "faïence", "faience", "carreaux", "lino", "moquette", "plinthe", "revêtement", "revetement", "sol", "stratifié"],
  chaufferie_aeration: ["chauffage", "radiateur", "vmc", "ventilation", "chaudière", "chaudiere", "pompe à chaleur", "pac", "clim", "aération", "aeration"],
};

const ALL_METIERS = Object.keys(KEYWORDS) as Metier[];

const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

function detectByText(text: string): { metiers: Metier[]; keywords: string[] } {
  const t = norm(text);
  const metiers: Metier[] = [];
  const keywords: string[] = [];
  for (const [metier, words] of Object.entries(KEYWORDS) as [Metier, string[]][]) {
    const hit = words.find((w) => t.includes(norm(w)));
    if (hit) {
      metiers.push(metier);
      keywords.push(hit);
    }
  }
  return { metiers, keywords };
}

/** Métiers applicables à un type de pièce (matrice) — repli si desc vide. */
function metiersForRoomType(typeId: string): Metier[] {
  const rt = roomTypes.find((r) => r.id === typeId);
  if (!rt) return [];
  return ALL_METIERS.filter((m) => rt.metiers[m] === true);
}

/** Questions ciblées par métier quand une info clé manque dans la description. */
function questionsForRoom(
  room: AgentRoom,
  metiers: Metier[],
  text: string,
  answers: Record<string, string>
): ChefQuestion[] {
  const t = norm(text);
  const qs: ChefQuestion[] = [];
  const ask = (q: Omit<ChefQuestion, "roomId" | "id">) => {
    if (!answers[q.field]) qs.push({ ...q, id: `q-${q.field}`, roomId: room.id });
  };
  const has = (...kw: string[]) => kw.some((k) => t.includes(norm(k)));

  // Raffinements (non bloquants) : améliorent le chiffrage mais l'estimation
  // peut démarrer avec des hypothèses par défaut.
  if (metiers.includes("peinture") || metiers.includes("platrerie_isolation")) {
    if (!has("état", "etat", "abîm", "abim", "fissur", "bon état", "neuf"))
      ask({ field: `etat_murs_${room.id}`, metier: "peinture", importance: "moyenne", text: `Dans « ${room.name} », quel est l'état des murs et plafonds (bon, à reboucher, fissuré) ?` });
  }
  if (metiers.includes("revetement_sols_murs")) {
    if (!has("dépose", "depose", "enlever", "retir", "ancien", "existant"))
      ask({ field: `depose_sol_${room.id}`, metier: "revetement_sols_murs", importance: "moyenne", text: `Faut-il déposer le revêtement de sol existant dans « ${room.name} » ?` });
  }
  if (metiers.includes("plomberie")) {
    if (!has("remplac", "nouveau", "neuf", "instal"))
      ask({ field: `equipements_${room.id}`, metier: "plomberie", importance: "moyenne", text: `Quels équipements sanitaires remplacer/installer dans « ${room.name} » ?` });
  }
  // Humidité : pertinent pièces d'eau.
  const rt = roomTypes.find((r) => r.id === room.type);
  if (rt?.atmosphere === "humide" && !has("humid", "moisiss", "ventil"))
    ask({ field: `humidite_${room.id}`, metier: "plomberie", importance: "moyenne", text: `« ${room.name} » présente-t-elle des problèmes d'humidité ?` });
  return qs;
}

export const chefChantier: AgentDefinition<ChefInput, ChefOutput> = {
  name: "chef-chantier",
  version: "1.0",
  description: "Comprend le projet, détecte métiers/manques/incohérences, pose les questions utiles. Aucun ouvrage sélectionné.",
  async run(input, ctx) {
    // Mode LLM (upgrade) : même contrat, analyse fine. Sinon heuristique.
    if (ctx.llm.enabled) {
      const { data } = await ctx.llm.complete<ChefOutput>({
        system: "Tu es chef de chantier. Analyse le projet, renvoie le JSON ChefOutput.",
        user: JSON.stringify(input),
        schemaName: "ChefOutput",
      });
      return data;
    }

    const answers = input.answers ?? {};
    const parPiece: ChefOutput["parPiece"] = [];
    const questions: ChefQuestion[] = [];
    const incoherences: string[] = [];
    const manqueRooms: string[] = [];

    for (const room of input.rooms) {
      const text = `${room.description ?? ""} ${room.currentState ?? ""}`.trim();
      let { metiers, keywords } = detectByText(text);
      // Description vide → proposer les métiers du type de pièce, et demander.
      if (metiers.length === 0) {
        metiers = metiersForRoomType(room.type);
        manqueRooms.push(room.name);
        if (!answers[`travaux_${room.id}`])
          questions.push({
            id: `q-${room.id}-travaux`,
            roomId: room.id,
            field: `travaux_${room.id}`,
            importance: "haute",
            text: `Quels travaux souhaitez-vous réaliser dans « ${room.name} » ?`,
          });
      }
      parPiece.push({ roomId: room.id, metiers, keywords });
      questions.push(...questionsForRoom(room, metiers, text, answers));

      // Incohérences de métrage.
      const m = computeRoomMetrics(room);
      if (m.surface_floor < 1) incoherences.push(`${room.name} : surface au sol très faible (${m.surface_floor} m²).`);
      if (room.height < 1.8 || room.height > 6) incoherences.push(`${room.name} : hauteur inhabituelle (${room.height} m).`);
      if (m.surface_openings > m.surface_walls_gross * 0.9)
        incoherences.push(`${room.name} : surface d'ouvertures incohérente.`);
    }

    const metiersDetectes = [...new Set(parPiece.flatMap((p) => p.metiers))];
    const manques = [
      ...(manqueRooms.length ? [`Travaux non décrits : ${manqueRooms.join(", ")}.`] : []),
      ...questions.filter((q) => q.importance === "haute").map((q) => q.text),
    ];
    const pretAEstimer = metiersDetectes.length > 0 && questions.filter((q) => q.importance === "haute").length === 0;

    return { metiersDetectes, parPiece, questions, manques, incoherences, pretAEstimer };
  },
};

registerAgent(chefChantier);
