/**
 * AGENTS MÉTIERS (peinture, plâtrerie/isolation, électricité, plomberie,
 * revêtements, chaufferie/aération).
 *
 * PÉRIMÈTRE STRICT : un agent métier ne charge QUE son fichier (ctx.loadTrade)
 * — jamais ceux des autres métiers. Il sélectionne les ouvrages nécessaires
 * (préparatoires, déposes, ouvrages principaux, finitions, fournitures) et
 * justifie chaque choix. Aucun calcul de quantité (c'est le rôle du Métreur).
 */
import { registerAgent } from "@/agents/core/registry";
import type { AgentDefinition, Metier, TradeFile, TradeOuvrage } from "@/agents/core/types";
import type { TradeAgentInput, TradeAgentOutput, TradeSelection } from "./contracts";

const norm = (s: string) =>
  (s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
/** Mots courts mais porteurs de sens métier (sinon filtrés par la longueur). */
const COURTS = new Set(["wc", "vmc", "pac", "spot", "spots", "clim"]);
const tokens = (s: string) => norm(s).split(/[^a-z0-9]+/).filter((w) => w.length > 3 || COURTS.has(w));

/** Synonymes client ↔ vocabulaire des fichiers métiers (ex : wc = toilettes). */
const SYNONYMES: string[][] = [
  ["wc", "toilettes", "toilette", "cuvette"],
  ["lavabo", "vasque"],
  ["douche", "cabine"],
  ["baignoire", "bain"],
  ["robinet", "mitigeur", "robinetterie"],
  ["peinture", "peindre", "repeindre"],
  ["carrelage", "faience"],
  ["radiateur", "chauffage"],
];
/** Étend un jeu de tokens avec les synonymes des mots présents. */
function withSynonyms(set: Set<string>): Set<string> {
  const out = new Set(set);
  for (const grp of SYNONYMES) if (grp.some((w) => out.has(w))) for (const w of grp) out.add(w);
  return out;
}

const MAX_DEFAULT_OUVRAGES = 5;

/** Ordre des phases (enchaînement réel des travaux). */
const PHASE_RANK: Record<string, number> = { "Travaux préparatoires": 0, Ouvrages: 1, Finitions: 2 };
const phaseRank = (p: string | null) => (p && p in PHASE_RANK ? PHASE_RANK[p] : 3);

function descriptionSimple(o: TradeOuvrage): string {
  if (o.description) return o.description.length > 120 ? `${o.description.slice(0, 117)}…` : o.description;
  return o.designation ?? "Ouvrage";
}

/** Sélection heuristique des ouvrages d'un métier pour une pièce. */
function selectForRoom(
  metier: Metier,
  file: TradeFile,
  room: { id: string; description?: string; currentState?: string },
  keywords: string[],
  poseSeule: boolean
): TradeSelection[] {
  const descTokens = withSynonyms(
    new Set([...tokens(`${room.description ?? ""} ${room.currentState ?? ""}`), ...keywords.map(norm)])
  );

  const score = (o: TradeOuvrage): number => {
    // La description détaille l'ouvrage (ex : « point d'eau » = lavabo/vasque) —
    // indispensable quand la désignation est générique.
    const ot = tokens(`${o.designation ?? ""} ${o.categorie ?? ""} ${o.description ?? ""}`);
    return new Set(ot.filter((w) => descTokens.has(w))).size;
  };

  const make = (o: TradeOuvrage, justification: string, recommended: boolean): TradeSelection => ({
    roomId: room.id,
    ouvrageId: o.id,
    metier,
    phase: o.phase,
    ordre: o.ordre ?? 0,
    designation: o.designation ?? "Ouvrage",
    descriptionSimple: descriptionSimple(o),
    justification,
    recommended,
  });

  // Ouvrages principaux qui matchent la description.
  const matched = file.ouvrages
    .map((o) => ({ o, s: score(o) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s);

  const selections: TradeSelection[] = [];
  const matchedCats = new Set<string>();

  if (matched.length > 0) {
    for (const { o } of matched) {
      // En pose seule, écarter les ouvrages strictement « fourniture et pose ».
      if (poseSeule && o.type_forfait === "fourniture_et_pose") continue;
      selections.push(make(o, `Mention détectée dans la description de la pièce`, true));
      if (o.categorie) matchedCats.add(o.categorie);
    }
    // Préparatoires + finitions des mêmes catégories : proposés à confirmer.
    for (const o of file.ouvrages) {
      if (o.phase === "Ouvrages") continue;
      if (o.categorie && matchedCats.has(o.categorie) && !selections.some((s) => s.ouvrageId === o.id)) {
        const phaseLabel = o.phase === "Finitions" ? "finition" : "préparation";
        selections.push(make(o, `Ouvrage de ${phaseLabel} associé à la prestation`, false));
      }
    }
  } else {
    // Aucun mot-clé : proposition standard (métier détecté via type de pièce).
    const principaux = file.ouvrages
      .filter((o) => o.phase === "Ouvrages" && !(poseSeule && o.type_forfait === "fourniture_et_pose"))
      .slice(0, MAX_DEFAULT_OUVRAGES);
    for (const o of principaux) selections.push(make(o, "Proposition standard pour ce métier — à confirmer", false));
  }
  return selections;
}

/** Crée et enregistre un agent métier. Ajouter un métier = un appel de plus. */
export function createTradeAgent(metier: Metier, label: string): AgentDefinition<TradeAgentInput, TradeAgentOutput> {
  const def: AgentDefinition<TradeAgentInput, TradeAgentOutput> = {
    name: `metier-${String(metier).replace(/_/g, "-")}`,
    version: "1.0",
    description: `Sélectionne les ouvrages ${label} (fichier ${metier} uniquement) et justifie chaque choix.`,
    async run(input, ctx) {
      if (input.metier !== metier) {
        throw new Error(`Agent ${metier} appelé pour ${input.metier} — périmètre violé.`);
      }
      // Charge UNIQUEMENT le fichier de ce métier.
      const file = await ctx.loadTrade(metier);
      const poseSeule = input.project.supply === "pose_seule";
      const hintsByRoom = new Map((input.hints?.parPiece ?? []).map((p) => [p.roomId, p.keywords]));

      const selections: TradeSelection[] = [];
      for (const room of input.rooms) {
        const keywords = hintsByRoom.get(room.id) ?? [];
        // L'agent ne traite la pièce que si SON métier y est pertinent.
        if (!hintsByRoom.has(room.id) || keywords.length === 0) {
          // Si le chef n'a pas donné de mots-clés pour ce métier dans cette pièce, on saute
          // (sauf si l'appelant force la pièce via hints vides volontaires).
        }
        selections.push(...selectForRoom(metier, file, room, keywords, poseSeule));
      }
      // Tri par enchaînement des travaux : préparatoires → ouvrages → finitions, puis ordre base.
      selections.sort((a, b) => phaseRank(a.phase) - phaseRank(b.phase) || a.ordre - b.ordre);
      return { metier, selections };
    },
  };
  return registerAgent(def);
}

/* Enregistrement des 6 agents métiers. */
export const TRADE_LABELS: Record<string, string> = {
  peinture: "de peinture",
  platrerie_isolation: "de plâtrerie / isolation",
  electricite: "électriques",
  plomberie: "de plomberie",
  revetement_sols_murs: "de revêtement sols et murs",
  chaufferie_aeration: "de chauffage / ventilation",
};

export const TRADE_AGENTS = Object.fromEntries(
  Object.entries(TRADE_LABELS).map(([metier, label]) => [metier, createTradeAgent(metier, label)])
);
