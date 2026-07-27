/**
 * AGENT MÉTREUR — expert bâtiment.
 *
 * Méthode (l'agent n'invente rien) :
 *  1. ANALYSE : vérifie le rattachement aux pièces, retire les doublons,
 *     écarte les lignes non chiffrables en l'état.
 *  2. SÉLECTION : ne retient que les lignes qui correspondent réellement aux
 *     travaux (quantité calculable ou validation explicite).
 *  3. PRÉCISIONS : pour toute ambiguïté (base manuelle, marches, sol/murs,
 *     temps estimé, prix manquant), il DEMANDE une précision via le chef de
 *     chantier au lieu de figer une hypothèse silencieuse.
 *  4. QUANTIFIE : applique les méthodes de calcul des fichiers métiers.
 *
 * Pas de prix HT/TTC ici (rôle de l'agent Devis).
 */
import { registerAgent } from "@/agents/core/registry";
import type { AgentDefinition, Metier } from "@/agents/core/types";
import { UNIT_LABELS } from "@/lib/utils";
import { getOuvrageById } from "@/services/catalogue";
import { computeRoomMetrics } from "@/calculateur/metrage";
import { coefficientPiece, normeElec, prisesRequises, puissanceChauffageKw, spotsRequis, vmcNiveau } from "@/services/normes";
import { buildQuoteFromSelections } from "./quote-builder";
import { marketDistance, marketStatus } from "./market";
import type { MeasuredWork, MetreurInputContract, MetreurOutputContract, MetreurPrecision, NormeAdvisory } from "./contracts";
import type { QuoteLine } from "@/types";

const norm = (s: string) =>
  (s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\([^)]*\)/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/**
 * Filtre les RÉPÉTITIONS FONCTIONNELLES : même pièce + même métier + même
 * désignation normalisée (ouvrages équivalents pour réaliser le même travail).
 * On garde l'ouvrage dont le prix est le plus proche du marché ; les autres
 * sont retirés et listés.
 */
function dedupFonctionnel(lines: QuoteLine[]): { kept: QuoteLine[]; removed: string[] } {
  const groups = new Map<string, QuoteLine[]>();
  for (const l of lines) {
    const sig = `${[...l.roomIds].sort().join("+")}|${l.metier}|${norm(l.designation)}`;
    if (!groups.has(sig)) groups.set(sig, []);
    groups.get(sig)!.push(l);
  }
  const kept: QuoteLine[] = [];
  const removed: string[] = [];
  for (const grp of groups.values()) {
    if (grp.length === 1) {
      kept.push(grp[0]);
      continue;
    }
    // Représentatif = prix le plus proche du marché.
    const best = grp.reduce((a, b) =>
      marketDistance(a.metier, a.unit, a.unitPriceHt) <= marketDistance(b.metier, b.unit, b.unitPriceHt) ? a : b
    );
    kept.push(best);
    for (const l of grp) if (l !== best) removed.push(`${l.designation} (équivalent à « ${best.designation} »)`);
  }
  return { kept, removed };
}

/** Question type par base de calcul ambiguë (le métreur ne tranche pas seul). */
function precisionFor(base: string, designation: string, metier: Metier, ouvrageId: string): MetreurPrecision | null {
  const q = (reason: string, question: string): MetreurPrecision => ({ ouvrageId, metier, designation, reason, question });
  switch (base) {
    case "manuel":
      return q("Quantité non automatisable", `« ${designation} » : quelle quantité prévoir ?`);
    case "marche":
      return q("Nombre de marches inconnu", `« ${designation} » : combien de marches d'escalier ?`);
    case "surface_sol_murs":
      return q("Surface ambiguë (sol et/ou murs)", `« ${designation} » : appliquer au sol, aux murs, ou aux deux ?`);
    case "surface_murs_plafond":
      return q("Surface ambiguë (murs et/ou plafonds)", `« ${designation} » : appliquer aux murs, aux plafonds, ou aux deux ?`);
    case "temps_estime":
      return q("Durée à confirmer", `« ${designation} » : durée d'intervention estimée à valider.`);
    default:
      return null;
  }
}

export const metreur: AgentDefinition<MetreurInputContract, MetreurOutputContract> = {
  name: "metreur",
  version: "1.1",
  description: "Expert bâtiment : analyse, retient les lignes pertinentes, demande des précisions pour l'ambigu (via le chef), puis quantifie selon les méthodes de calcul.",
  async run(input) {
    const roomIds = new Set(input.rooms.map((r) => r.id));

    // 1. Orphelins : ouvrage rattaché à une pièce inexistante.
    const orphelins = input.selections
      .filter((s) => !roomIds.has(s.roomId))
      .map((s) => `${s.ouvrageId} (pièce ${s.roomId} introuvable)`);
    const valides = input.selections.filter((s) => roomIds.has(s.roomId));

    // 1b. Doublons : même ouvrage + même pièce.
    const seen = new Set<string>();
    const doublonsSupprimes: string[] = [];
    const deduped = valides.filter((s) => {
      const key = `${s.roomId}|${s.ouvrageId}`;
      if (seen.has(key)) {
        doublonsSupprimes.push(key);
        return false;
      }
      seen.add(key);
      return true;
    });

    // 2. Métré (méthodes de calcul + dédoublonnage « 1 par projet »).
    const built = buildQuoteFromSelections(input.project, input.rooms, deduped, "metré");

    // 2b. Filtre des répétitions fonctionnelles (travaux équivalents en double).
    const { kept: lines, removed: doublonsFonctionnels } = dedupFonctionnel(built.lines);

    const measured: MeasuredWork[] = lines.map((l) => ({
      ouvrageId: l.ouvrageId,
      metier: l.metier,
      phase: l.phase,
      designation: l.designation,
      roomIds: l.roomIds,
      quantity: l.quantity,
      unit: UNIT_LABELS[l.unit] ?? l.unit,
      methode: l.calcBasis.pose.raw ?? l.calcBasis.pose.base,
      needsManualValidation: l.needsManualValidation,
      marketStatus: marketStatus(l.metier, l.unit, l.unitPriceHt),
    }));

    // SÉLECTION : ouvrages retenus = ceux qui ont produit une ligne.
    const retenus = new Set(lines.map((l) => l.ouvrageId));
    const ecartes = [...new Set(deduped.map((s) => s.ouvrageId))]
      .filter((id) => !retenus.has(id))
      .map((id) => {
        const o = getOuvrageById(id);
        return `${o?.designation ?? id} — non chiffrable en l'état (prix manquant ou exclu en pose seule)`;
      });

    // PRÉCISIONS : pour chaque ligne ambiguë ou hors marché, une question
    // routée vers le chef. Le métreur n'invente jamais : il demande.
    const precisionsMap = new Map<string, MetreurPrecision>();
    for (const l of lines) {
      const p = precisionFor(l.calcBasis.pose.base, l.designation, l.metier as Metier, l.ouvrageId);
      if (p) precisionsMap.set(l.ouvrageId, p);
      else if (l.unitPriceHt === 0)
        precisionsMap.set(l.ouvrageId, {
          ouvrageId: l.ouvrageId, metier: l.metier as Metier, designation: l.designation,
          reason: "Prix unitaire manquant", question: `« ${l.designation} » : prix unitaire à confirmer.`,
        });
      else {
        const st = marketStatus(l.metier, l.unit, l.unitPriceHt);
        if (st === "haut" || st === "bas")
          precisionsMap.set(l.ouvrageId, {
            ouvrageId: l.ouvrageId, metier: l.metier as Metier, designation: l.designation,
            reason: `Prix ${st === "haut" ? "supérieur" : "inférieur"} au marché`,
            question: `« ${l.designation} » : prix ${st === "haut" ? "au-dessus" : "en-dessous"} de la moyenne du marché — à vérifier.`,
          });
      }
    }

    // NORMES (Matrice Capibat) : avis par pièce + contrôle des obligations.
    const metiersParPiece = new Map<string, Set<string>>();
    for (const l of lines) for (const rid of l.roomIds) {
      if (!metiersParPiece.has(rid)) metiersParPiece.set(rid, new Set());
      metiersParPiece.get(rid)!.add(l.metier);
    }
    const normes: NormeAdvisory[] = input.rooms.map((r) => {
      const m = computeRoomMetrics(r);
      const ne = normeElec(r.type);
      return {
        roomId: r.id,
        roomLabel: r.name,
        coefficient: coefficientPiece(r.type),
        prisesMin: prisesRequises(r.type, m.surface_floor),
        spots: spotsRequis(r.type, m.surface_floor),
        rj45: ne?.rj45 ?? 0,
        circuitDedie: ne?.circuitDedie ?? false,
        puissanceChauffageKw: puissanceChauffageKw(r.type, m.volume, "elec"),
        vmc: vmcNiveau(r.type),
      };
    });
    // Contrôle VMC obligatoire : pièce humide sans ouvrage chaufferie/aération retenu → précision.
    for (const r of input.rooms) {
      if (vmcNiveau(r.type) === "obligatoire" && !metiersParPiece.get(r.id)?.has("chaufferie_aeration")) {
        precisionsMap.set(`vmc-${r.id}`, {
          ouvrageId: `vmc-${r.id}`, metier: "chaufferie_aeration", designation: `VMC — ${r.name}`,
          reason: "VMC obligatoire (pièce humide)", question: `« ${r.name} » : VMC obligatoire selon la norme — ajouter une ventilation ?`,
        });
      }
    }

    return { measured, normes, doublonsSupprimes, doublonsFonctionnels, orphelins, ecartes, precisions: [...precisionsMap.values()] };
  },
};

registerAgent(metreur);
