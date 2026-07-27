/**
 * Pont déterministe agents → moteur de chiffrage existant (testé).
 * Transforme des sélections d'ouvrages en WorkUnit[] puis réutilise
 * prepareContexte / metrerPropositions / assemblerDevis. Zéro token.
 */
import { assemblerDevis, metrerPropositions, prepareContexte, type WorkUnit } from "@/calculateur/moteur";
import { getOuvrageById } from "@/services/catalogue";
import type { ProjectInput, Quote, QuoteLine, ScenarioItem, ValidationDoc } from "@/types";
import type { AgentProject, AgentRoom } from "./contracts";

const METIER_LABELS: Record<string, string> = {
  peinture: "Peinture",
  platrerie_isolation: "Plâtrerie / Isolation",
  electricite: "Électricité",
  plomberie: "Plomberie",
  revetement_sols_murs: "Revêtement des sols et murs",
  chaufferie_aeration: "Chaufferie / Aération",
};

export function toProjectInput(project: AgentProject, rooms: AgentRoom[], name = "Estimation"): ProjectInput {
  return {
    project_name: name,
    work_nature: project.nature,
    client_profile: project.profil,
    supply_install: project.supply,
    dwelling_over_2_years: project.dwellingOver2Years,
    energy_improvement: project.energyImprovement,
    billing_address: {},
    site_address: {},
    description: project.description ?? "",
    attachments: [],
    rooms: rooms.map((r) => ({
      id: r.id,
      name: r.name,
      type: r.type,
      length: r.length,
      width: r.width,
      height: r.height,
      openings: r.openings,
      currentState: r.currentState,
      description: r.description,
      works: [],
    })),
  };
}

/** Construit les WorkUnit[] : un ouvrage agrège les pièces qui l'ont retenu. */
export function workUnitsFromSelections(
  selections: { roomId: string; ouvrageId: string; metier: string }[]
): WorkUnit[] {
  const byOuvrage = new Map<string, { ouvrageId: string; metier: string; roomIds: string[] }>();
  for (const sel of selections) {
    if (!byOuvrage.has(sel.ouvrageId)) byOuvrage.set(sel.ouvrageId, { ouvrageId: sel.ouvrageId, metier: sel.metier, roomIds: [] });
    byOuvrage.get(sel.ouvrageId)!.roomIds.push(sel.roomId);
  }
  const units: WorkUnit[] = [];
  for (const { ouvrageId, metier, roomIds } of byOuvrage.values()) {
    const ouvrage = getOuvrageById(ouvrageId);
    if (!ouvrage) continue;
    const item: ScenarioItem = { ...ouvrage, ouvrage_ref: ouvrage.id };
    units.push({
      scenario: { id: `agent-${metier}`, name: METIER_LABELS[metier] ?? metier, metiers: [metier], items: [item] },
      item,
      roomIds: [...new Set(roomIds)],
    });
  }
  return units;
}

export interface BuiltQuote {
  quote: Quote;
  validationDoc: ValidationDoc;
  lines: QuoteLine[];
}

/** Métré + assemblage du devis à partir des sélections. */
export function buildQuoteFromSelections(
  project: AgentProject,
  rooms: AgentRoom[],
  selections: { roomId: string; ouvrageId: string; metier: string }[],
  name?: string
): BuiltQuote {
  const projectInput = toProjectInput(project, rooms, name);
  const ctx = prepareContexte(projectInput);
  const units = workUnitsFromSelections(selections);
  const lines = metrerPropositions(projectInput, ctx, units);
  const { quote, validationDoc } = assemblerDevis(projectInput, ctx, lines, { quoteNumber: name });
  return { quote, validationDoc, lines };
}

export { METIER_LABELS };
