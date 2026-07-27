/**
 * AGENT DEVIS.
 * Reçoit les ouvrages métrés, organise les lignes par pièce + métier, applique
 * la TVA (20 / 10 / 5,5 %), calcule HT / TVA / TTC, génère une vue CLIENT
 * lisible et une vue ARTISAN détaillée. Émet une alerte si la TVA est incertaine.
 */
import { registerAgent } from "@/agents/core/registry";
import type { AgentDefinition, Metier } from "@/agents/core/types";
import { UNIT_LABELS } from "@/lib/utils";
import type { Quote, ValidationDoc } from "@/types";
import { buildQuoteFromSelections, METIER_LABELS } from "./quote-builder";
import type { DevisLine, DevisOutputContract, MetreurInputContract } from "./contracts";

/** Sortie : vue client (contract) + vue artisan (quote + doc interne). */
export type DevisOutput = DevisOutputContract & { quote: Quote; validationDoc: ValidationDoc };

function tvaAlertFor(p: MetreurInputContract["project"]): string | null {
  if (p.profil === "particulier" && p.nature === "renovation" && p.dwellingOver2Years === undefined)
    return "TVA 10 % ou 20 % ? Confirmer que le logement est achevé depuis plus de 2 ans.";
  if (p.energyImprovement && !p.dwellingOver2Years)
    return "TVA 5,5 % sous conditions (amélioration énergétique éligible, logement > 2 ans) — à vérifier.";
  return null;
}

export const devis: AgentDefinition<MetreurInputContract, DevisOutput> = {
  name: "devis",
  version: "1.0",
  description: "Organise par pièce/métier, applique la TVA, calcule HT/TVA/TTC, génère vue client + vue artisan, alerte TVA.",
  async run(input) {
    const { quote, validationDoc } = buildQuoteFromSelections(input.project, input.rooms, input.selections, undefined);
    const roomName = new Map(input.rooms.map((r) => [r.id, r.name]));

    const lignes: DevisLine[] = quote.lines.map((l) => ({
      roomLabel:
        l.roomIds.length === 0 || l.roomIds.length === input.rooms.length
          ? "Ensemble du projet"
          : l.roomIds.map((id) => roomName.get(id) ?? id).join(", "),
      metier: l.metier as Metier,
      metierLabel: METIER_LABELS[l.metier] ?? l.metier,
      phase: l.phase,
      designation: l.designation,
      quantity: l.quantity,
      unit: UNIT_LABELS[l.unit] ?? l.unit,
      unitPriceHt: l.unitPriceHt,
      totalHt: l.totalHt,
      vatRate: l.vatRate,
    }));

    return {
      lignes,
      totals: {
        totalHt: quote.totals.totalHt,
        totalVat: quote.totals.totalVat,
        totalTtc: quote.totals.totalTtc,
        vatByRate: quote.totals.vatByRate,
      },
      tvaAlert: tvaAlertFor(input.project),
      quoteRef: quote.number,
      quote,
      validationDoc,
    };
  },
};

registerAgent(devis);
