/**
 * AGENT TRAVAUX — entre les agents métiers et l'étape « Vos travaux ».
 *
 * Mission : garantir que les ouvrages PRÉCOCHÉS correspondent à la demande
 * réelle du client (pas de devis gonflé par des propositions larges).
 *  - coche/décoche UNIQUEMENT parmi les propositions des agents métiers
 *    (jamais de création d'ouvrage) ;
 *  - match FORT exigé pour précocher un ouvrage principal (mot significatif
 *    de la demande, pas un token générique comme « sol » ou « mur ») ;
 *  - préparatoires/finitions suivent leur ouvrage principal coché (même
 *    catégorie) — sinon décochés « non demandé » ;
 *  - équivalents fonctionnels cochés en double → garde le plus proche du
 *    MARCHÉ (référence prix), décoche l'autre ;
 *  - prix hors marché sur une ligne cochée → note de cohérence ;
 *  - ambiguïtés → QUESTIONS au client avant l'étape 4 (plafond ? dépose ?
 *    métier détecté sans coche) — il ne devine pas.
 */
import { registerAgent } from "@/agents/core/registry";
import type { AgentDefinition, Metier } from "@/agents/core/types";
import { getOuvrageById } from "@/services/catalogue";
import { marketDistance, marketStatus } from "./market";
import type {
  AgentRoom,
  CuratedSelection,
  TradeSelection,
  TravauxInput,
  TravauxOutput,
  TravauxQuestion,
} from "./contracts";

const norm = (s: string) =>
  (s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
/** « papier peint » ≠ « peinture » : fusionné en un token dédié AVANT découpage. */
const pretreat = (s: string) => norm(s).replace(/papiers?\s+peints?/g, " tapisserie ");
const tokens = (s: string) => pretreat(s).split(/[^a-z0-9]+/).filter(Boolean);

/** Tokens trop génériques pour justifier un précochage à eux seuls. */
const WEAK_TOKENS = new Set([
  "sol", "sols", "mur", "murs", "piece", "pieces", "pose", "travaux", "refaire",
  "faire", "installation", "existant", "nouvelle", "nouveau", "remplacement",
]);

const OUI = /\b(oui|ok|yes|d accord|daccord|bien sur|volontiers)\b/;
const estOui = (v: string | undefined) => !!v && (OUI.test(norm(v)) || norm(v).trim() === "o");
const estNon = (v: string | undefined) => !!v && /\b(non|no|pas|aucun)\b/.test(norm(v));

/**
 * Groupes de racines de domaine bâtiment : chaque groupe rassemble les
 * synonymes/variantes d'un même sujet (« repeindre »/« peinture » → pein,
 * « wc »/« toilettes »/« cuvette » → wc). La clé du groupe est sa 1ʳᵉ racine.
 */
const ROOT_GROUPS: string[][] = [
  ["pein"], ["carrel", "faienc"], ["parquet"], ["lino"], ["moquett"], ["plinth"], ["papier"],
  ["plafond"], ["sol"], ["ragre"], ["tapisserie"],
  ["lavabo", "vasqu"], ["evier"], ["douch"], ["baignoir"], ["bidet"], ["sanitair"], ["robinet", "mitigeur"],
  ["chauffe", "cumulus", "ballon"], ["tuyau", "canalisation"], ["evacuation"],
  ["wc", "toilette", "cuvette"],
  ["prise"], ["interrupt"], ["luminair", "spot"], ["tablea"], ["electr", "cabl", "gaine"],
  ["radiat", "chauffag"], ["vmc", "ventil"], ["clim", "pomp"],
  ["isol"], ["placo", "platr", "cloison", "doubl"], ["enduit", "rebouch"], ["lessiv"], ["ponc"], ["fissur"], ["marche"],
];
/** Tokens courts mais significatifs, conservés malgré leur longueur. */
const SHORT = new Set(["wc", "vmc", "pac", "spot", "spots", "clim", "sol"]);

/** Clé du groupe de racine d'un mot (retire un éventuel préfixe « re- »). */
function rootOf(word: string): string | null {
  const w = word.startsWith("re") && word.length >= 7 ? word.slice(2) : word;
  for (const grp of ROOT_GROUPS)
    for (const r of grp) if (w.startsWith(r) || word.startsWith(r)) return grp[0];
  return null;
}

/** Mots significatifs de la demande d'une pièce (description + réponses chef). */
function demandTokens(room: AgentRoom, answers: Record<string, string>): Set<string> {
  const extra = Object.entries(answers)
    .filter(([k]) => k.endsWith(`_${room.id}`))
    .map(([, v]) => v)
    .join(" ");
  return new Set(
    tokens(`${room.description ?? ""} ${room.currentState ?? ""} ${extra}`).filter(
      (w) => (w.length >= 4 || SHORT.has(w)) && !WEAK_TOKENS.has(w)
    )
  );
}

/**
 * Match FORT : la désignation partage une racine de domaine avec la demande,
 * ou un mot significatif identique (≥5 lettres). « sol »/« murs » seuls ne
 * suffisent jamais à précocher.
 */
function strongMatch(designation: string, demand: Set<string>): boolean {
  const demandRoots = new Set([...demand].map(rootOf).filter(Boolean) as string[]);
  demandRoots.delete("sol"); // trop générique côté demande seule
  const dz = tokens(designation).filter((w) => (w.length >= 4 || SHORT.has(w)) && !WEAK_TOKENS.has(w));
  return dz.some((w) => {
    const r = rootOf(w);
    if (r && r !== "sol" && demandRoots.has(r)) return true;
    for (const d of demand) if (w === d && w.length >= 5) return true;
    return false;
  });
}

export const travaux: AgentDefinition<TravauxInput, TravauxOutput> = {
  name: "travaux",
  version: "1.0",
  description:
    "Filtre les propositions des agents métiers selon la demande client : coche/décoche, questionne avant l'étape 4, contrôle la cohérence prix vs marché. Ne crée aucun ouvrage.",
  async run(input) {
    const answers = input.answers ?? {};
    const selections: CuratedSelection[] = [];
    const questions: TravauxQuestion[] = [];
    const notes: string[] = [];
    const roomById = new Map(input.rooms.map((r) => [r.id, r]));

    const askedFields = new Set<string>();
    const ask = (q: Omit<TravauxQuestion, "id">) => {
      if (answers[q.field] || askedFields.has(q.field)) return; // 1 question par champ
      askedFields.add(q.field);
      questions.push({ ...q, id: `q-${q.field}` });
    };

    // Regroupe les propositions par pièce.
    const byRoom = new Map<string, TradeSelection[]>();
    for (const p of input.proposals) {
      if (!byRoom.has(p.roomId)) byRoom.set(p.roomId, []);
      byRoom.get(p.roomId)!.push(p);
    }

    for (const [roomId, props] of byRoom) {
      const room = roomById.get(roomId);
      if (!room) continue;
      const demand = demandTokens(room, answers);
      // Texte brut de la demande (verbes d'intention : remplacer, déposer…).
      const brut = norm(`${room.description ?? ""} ${room.currentState ?? ""}`);
      const veutRemplacer = /remplac|chang/.test(brut);
      const veutDeposer = /depos|arrach|enlev|retir|demont/.test(brut);
      const decided = new Map<string, CuratedSelection>();
      const decide = (p: TradeSelection, checked: boolean, reason: string) =>
        decided.set(p.ouvrageId, { roomId, ouvrageId: p.ouvrageId, metier: p.metier, checked, reason });
      // Match sur designation + description (les fichiers métiers ont souvent
      // une désignation générique, le détail est dans la description).
      const matchable = (p: TradeSelection) => `${p.designation} ${p.descriptionSimple}`;

      // 1. Ouvrages principaux : match FORT exigé + contrôle du SUPPORT.
      //    « repeindre les murs » ne coche pas la peinture de SOL ; un ouvrage
      //    d'escalier n'est coché que si escalier/marches sont mentionnés.
      const escalierDemande = /escalier|marche/.test(brut);
      const peintureSolDemandee = /(peind|peintur)[^,.;]*sol|sol[^,.;]*(peind|peintur)/.test(pretreat(brut));
      const principaux = props.filter((p) => p.phase === "Ouvrages" || p.phase === null);
      for (const p of principaux) {
        if (!strongMatch(matchable(p), demand)) { decide(p, false, "Non mentionné dans la demande"); continue; }
        if (!escalierDemande && /escalier|marche/.test(norm(p.designation))) {
          decide(p, false, "Escalier non mentionné dans la demande");
        } else if (p.metier === "peinture" && /\bsols?\b/.test(norm(p.designation)) && !peintureSolDemandee) {
          decide(p, false, "Peinture de sol non demandée (murs/plafond décrits)");
        } else {
          decide(p, true, "Demandé par le client");
        }
      }

      // 2. Ambiguïté peinture plafond : « peindre » sans « plafond » → question.
      //    (Réservé au métier peinture — un faux-plafond plomberie n'est pas concerné.)
      const veutPeindre = [...demand].some((d) => d.startsWith("peind") || d.startsWith("peintur") || d.startsWith("repein"));
      const plafondDemande = [...demand].some((d) => d.startsWith("plafond"));
      const champPlafond = `tvx_plafond_${roomId}`;
      for (const p of props.filter((x) => x.metier === "peinture" && norm(x.designation).includes("plafond"))) {
        if (plafondDemande || estOui(answers[champPlafond])) decide(p, true, "Plafond confirmé");
        else if (estNon(answers[champPlafond])) decide(p, false, "Plafond exclu par le client");
        else if (veutPeindre) {
          decide(p, false, "En attente : plafond à confirmer");
          ask({ roomId, metier: p.metier, field: champPlafond, importance: "moyenne",
            text: `« ${room.name} » : faut-il aussi traiter le plafond ?` });
        }
      }

      // 3. Dépose : cochée seulement si elle VISE un élément demandé.
      //    « remplacer X » implique la dépose de X ; sinon question (une seule).
      //    Filtre sur la DÉSIGNATION seule — une description qui mentionne un
      //    « retrait » au passage ne fait pas de la ligne une dépose.
      const champDepose = `tvx_depose_${roomId}`;
      for (const p of props.filter((x) => !decided.has(x.ouvrageId) && /depose|arrachage|retrait|demont/.test(norm(x.designation)))) {
        const vise = strongMatch(matchable(p), demand);
        if (!vise) decide(p, false, "Dépose d'un élément non mentionné dans la demande");
        else if (veutDeposer) decide(p, true, "Dépose demandée par le client");
        else if (veutRemplacer) decide(p, true, "Remplacement demandé — dépose de l'existant incluse");
        else if (estOui(answers[champDepose])) decide(p, true, "Dépose confirmée");
        else if (estNon(answers[champDepose])) decide(p, false, "Dépose exclue par le client");
        else {
          decide(p, false, "En attente : dépose à confirmer");
          ask({ roomId, metier: p.metier, field: champDepose, importance: "haute",
            text: `« ${room.name} » : faut-il déposer/retirer l'existant avant les travaux ?` });
        }
      }

      // 4. Préparatoires / finitions : suivent leur principal coché (même métier
      //    + même catégorie) ; sinon décochés « non demandé ».
      const catsCochees = new Set(
        principaux.filter((p) => decided.get(p.ouvrageId)?.checked).map((p) => `${p.metier}|${catOf(p)}`)
      );
      for (const p of props.filter((x) => x.phase === "Travaux préparatoires" || x.phase === "Finitions")) {
        if (decided.has(p.ouvrageId)) continue; // déjà tranché (dépose/plafond)
        if (catsCochees.has(`${p.metier}|${catOf(p)}`)) decide(p, true, "Nécessaire à l'ouvrage demandé");
        else decide(p, false, "Préparation/finition d'un ouvrage non demandé");
      }

      // 5. Métier détecté mais AUCUNE coche → question haute (on ne devine pas).
      const metiersPiece = [...new Set(props.map((p) => p.metier))];
      for (const metier of metiersPiece) {
        const aucun = props.filter((p) => p.metier === metier).every((p) => !decided.get(p.ouvrageId)?.checked);
        if (aucun) {
          ask({ roomId, metier: metier as Metier, field: `tvx_confirme_${metier}_${roomId}`, importance: "haute",
            text: `« ${room.name} » : préciser les travaux de ${metier.replace(/_/g, " ")} souhaités (aucun ouvrage clairement identifié).` });
        }
      }

      // 6. Équivalents fonctionnels cochés en double → garde le plus proche du marché.
      const groupes = new Map<string, CuratedSelection[]>();
      for (const sel of decided.values()) {
        if (!sel.checked) continue;
        const p = props.find((x) => x.ouvrageId === sel.ouvrageId)!;
        const sig = `${sel.metier}|${normSig(p.designation)}`;
        if (!groupes.has(sig)) groupes.set(sig, []);
        groupes.get(sig)!.push(sel);
      }
      for (const grp of groupes.values()) {
        if (grp.length < 2) continue;
        const best = grp.reduce((a, b) => (distance(a.ouvrageId) <= distance(b.ouvrageId) ? a : b));
        for (const sel of grp) {
          if (sel !== best) {
            sel.checked = false;
            sel.reason = "Équivalent retiré (prix de référence marché conservé)";
            notes.push(`${room.name} : doublon retiré, tarif le plus proche du marché conservé.`);
          }
        }
      }

      // 7. Cohérence marché sur les cochés.
      for (const sel of decided.values()) {
        if (!sel.checked) continue;
        const o = getOuvrageById(sel.ouvrageId);
        if (!o?.prix_unitaire_ht) continue;
        const st = marketStatus(o.metier, o.unite_calcul, o.prix_unitaire_ht);
        if (st === "haut" || st === "bas")
          notes.push(`${room.name} — « ${o.designation} » : prix ${st === "haut" ? "au-dessus" : "en-dessous"} du marché, à vérifier.`);
      }

      selections.push(...decided.values());
    }

    return { selections, questions, notes };
  },
};

function catOf(p: TradeSelection): string {
  const o = getOuvrageById(p.ouvrageId);
  return norm(o?.categorie ?? "");
}
function normSig(designation: string): string {
  // On CONSERVE le contenu des parenthèses : « (murs) » vs « (plafonds) »
  // distingue deux supports différents, pas deux équivalents.
  return norm(designation).replace(/[^a-z0-9]+/g, " ").trim();
}
function distance(ouvrageId: string): number {
  const o = getOuvrageById(ouvrageId);
  if (!o?.prix_unitaire_ht) return Number.POSITIVE_INFINITY;
  return marketDistance(o.metier, o.unite_calcul, o.prix_unitaire_ht);
}

registerAgent(travaux);
