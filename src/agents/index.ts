/**
 * Pipeline d'agents de chiffrage — le calcul des ouvrages passe par les agents.
 *
 *   ┌────────────────┐   récolte dimensions, types de pièces, travaux
 *   │ Agent Orchestre │──► sélectionne les pièces concernées par travaux
 *   └───────┬────────┘
 *           │  dispatch par corps d'état
 *   ┌───────▼─────────────────────────────┐
 *   │ Agents métiers (plomberie, peinture,│  sélectionnent les OUVRAGES
 *   │ électricité, plâtrerie, revêtements,│  concernés de leur métier
 *   │ chaufferie, …)                      │
 *   └───────┬─────────────────────────────┘
 *           │  propositions {ouvrages + pièces}
 *   ┌───────▼────────┐  structure les lignes, calcule (pose ← donnees_calcul,
 *   │ Agent Métreur  │  fourniture ← unite_calcul_fourniture, type_forfait),
 *   └───────┬────────┘  PRÉSÉLECTIONNE types de surfaces et fourniture,
 *           │           édite le devis structuré
 *   ┌───────▼────────┐
 *   │ Agent Validation│ points « manuel », incohérences, document interne
 *   └────────────────┘
 *
 * Chaque agent est un module pur { name, description, run } utilisable en
 * backend Next, ou orchestré plus tard via n8n / API. Les agents métiers
 * encapsulent le moteur déterministe (pas de LLM pour le chiffrage : un même
 * projet produit toujours le même devis). Les agents LLM (SEO, Blog, Support,
 * Admin, Offre commerciale) sont prévus en Phase 3.
 */
import {
  assemblerDevis,
  buildValidationDoc,
  collectWorkUnits,
  metrerPropositions,
  prepareContexte,
  PRICE_BASE_VERSION,
  type ContexteChiffrage,
  type WorkUnit,
} from "@/calculateur/moteur";
import { checkRoomConsistency, computeAllMetrics } from "@/calculateur/metrage";
import { surfacesParDefaut, flagsForfait } from "@/calculateur/artisan";
import { scenarios as allScenarios } from "@/services/catalogue";
import type { Agent, AgentContext, MetrageOutput, OrchestratorOutput, SeoSuggestion, ValidationOutput } from "./types";
import type { ProjectInput, Quote, QuoteLine, TradeSlug } from "@/types";

/* ------------------------------ 2. Agent Métrage ------------------------------ */

export const agentMetrage: Agent<ProjectInput, MetrageOutput> = {
  name: "agent-metrage",
  description:
    "Calcule surfaces (sol, murs nets, plafonds), périmètres et volumes par pièce ; vérifie les dimensions et signale les incohérences.",
  async run(project) {
    return {
      metrics: computeAllMetrics(project.rooms),
      inconsistencies: project.rooms.flatMap((r) => checkRoomConsistency(r)),
    };
  },
};

/* --------------------------- 3-8. Agents métiers ----------------------------- */

export interface TradeSelectionInput {
  project: ProjectInput;
  /** Unités de travail récoltées par l'orchestrateur (ouvrage + pièces). */
  units: WorkUnit[];
}

/**
 * Un agent métier retient, parmi les unités de travail récoltées, celles de
 * SON corps d'état (ouvrages cochés par le client). Il les transmet à l'agent
 * métreur.
 */
function makeTradeAgent(metier: TradeSlug, label: string): Agent<TradeSelectionInput, WorkUnit[]> {
  return {
    name: `agent-${String(metier).replace(/_/g, "-")}`,
    description: `Retient les ouvrages ${label} sélectionnés (RG-CALC-01/02) et les transmet à l'agent métreur.`,
    async run({ units }) {
      return units.filter((u) => u.item.metier === metier);
    },
  };
}

export const agentPlomberie = makeTradeAgent("plomberie", "de plomberie");
export const agentElectricite = makeTradeAgent("electricite", "électriques");
export const agentPeinture = makeTradeAgent("peinture", "de peinture");
export const agentPlatrerie = makeTradeAgent("platrerie_isolation", "de plâtrerie / isolation");
export const agentRevetements = makeTradeAgent("revetement_sols_murs", "de revêtement sols et murs");
export const agentChaufferie = makeTradeAgent("chaufferie_aeration", "de chauffage / ventilation");
export const agentMenuiserie = makeTradeAgent("menuiserie", "de menuiserie");
export const agentMaconnerie = makeTradeAgent("maconnerie", "de maçonnerie");
export const agentToiture = makeTradeAgent("toiture", "de toiture");

export const TRADE_AGENTS: Record<string, Agent<TradeSelectionInput, WorkUnit[]>> = {
  plomberie: agentPlomberie,
  electricite: agentElectricite,
  peinture: agentPeinture,
  platrerie_isolation: agentPlatrerie,
  revetement_sols_murs: agentRevetements,
  chaufferie_aeration: agentChaufferie,
  menuiserie: agentMenuiserie,
  maconnerie: agentMaconnerie,
  toiture: agentToiture,
};

/* ------------------------------ Agent Métreur -------------------------------- */

export interface MetreurInput {
  project: ProjectInput;
  ctx: ContexteChiffrage;
  units: WorkUnit[];
}

export interface MetreurOutput {
  lines: QuoteLine[];
  /** Présélections d'édition par ligne (types de surfaces, fourniture). */
  presets: Record<
    string,
    { typesSurface: string[]; inclureFourniture: boolean; fournitureObligatoire: boolean }
  >;
}

/**
 * L'agent métreur structure les lignes choisies par les agents métiers,
 * calcule quantités et montants (méthode de calcul : MO = coût × temps × qté ;
 * temps estimé = temps × durée × prix) et PRÉSÉLECTIONNE les éléments de
 * calcul : types de surfaces déduits de donnees_calcul, fourniture incluse
 * selon type_forfait et le mode de la demande.
 */
export const agentMetreur: Agent<MetreurInput, MetreurOutput> = {
  name: "agent-metreur",
  description:
    "Structure les lignes des agents métiers, calcule quantités/prix selon la méthode de calcul, présélectionne surfaces et fourniture, prépare l'édition du devis.",
  async run({ project, ctx, units }) {
    const lines = metrerPropositions(project, ctx, units);
    const poseSeule = project.supply_install === "pose_seule";
    const presets: MetreurOutput["presets"] = {};
    for (const line of lines) {
      const flags = flagsForfait(
        units.find((u) => u.item.id === line.ouvrageId || u.item.ouvrage_ref === line.ouvrageId)
          ?.item.type_forfait ?? null
      );
      presets[line.id] = {
        typesSurface: surfacesParDefaut(line.calcBasis.pose),
        inclureFourniture: poseSeule ? false : line.fournitureHt > 0 || flags.inclureFournitureDefaut,
        fournitureObligatoire: flags.fournitureObligatoire,
      };
    }
    return { lines, presets };
  },
};

/* ---------------------------- 9. Agent Validation ----------------------------- */

export const agentValidation: Agent<Quote, ValidationOutput> = {
  name: "agent-validation",
  description:
    "Vérifie la cohérence du devis, prépare le document interne artisan et bloque l'émission tant que des points « manuel » ne sont pas validés (RG-CALC-00).",
  async run(quote) {
    const validationDoc = buildValidationDoc(quote);
    return {
      approved: validationDoc.pointsToValidate.length === 0,
      blockingPoints: validationDoc.pointsToValidate,
      validationDoc,
    };
  },
};

/* ---------------------------- 1. Agent Orchestre ------------------------------ */

/**
 * L'orchestrateur récolte les éléments (dimensions, types de pièces, travaux
 * souhaités), sélectionne les pièces concernées par chaque travail, détermine
 * le contexte (nature, profil, TVA, fourniture/pose), délègue aux agents
 * métiers puis au métreur, et assemble le devis final + document interne.
 */
export const agentOrchestre: Agent<ProjectInput, OrchestratorOutput> = {
  name: "agent-orchestre",
  description:
    "Récolte dimensions/pièces/travaux, sélectionne les pièces concernées, détermine TVA et mode de prestation, pilote agents métiers + métreur + validation, assemble le devis.",
  async run(project, agentCtx) {
    // 1. Récolte + métrage + incohérences
    const metrage = await agentMetrage.run(project, agentCtx);
    // 2. Contexte : nature des travaux, profil, TVA (RG-TVA-01)
    const ctx = prepareContexte(project);
    // 3. Travaux décrits → unités de travail (seuls les ouvrages cochés)
    const allUnits = collectWorkUnits(project, allScenarios);
    // 4. Dispatch aux agents métiers concernés (sélection des ouvrages)
    const metiersConcernes = [...new Set(allUnits.map((u) => u.item.metier))];
    const units: WorkUnit[] = [];
    for (const metier of metiersConcernes) {
      const agent = TRADE_AGENTS[metier] ?? makeTradeAgent(metier, `« ${metier} »`);
      units.push(...(await agent.run({ project, units: allUnits }, agentCtx)));
    }
    // 5. Agent métreur : structure, calcule, présélectionne
    const metrage2 = await agentMetreur.run({ project, ctx, units }, agentCtx);
    // 6. Assemblage du devis (groupes, totaux, TVA par taux, traçabilité)
    const { quote } = assemblerDevis(project, ctx, metrage2.lines, {});
    quote.warnings.push(...metrage.inconsistencies.filter((w) => !quote.warnings.includes(w)));
    // 7. Agent validation : document interne + points bloquants
    const validation = await agentValidation.run(quote, agentCtx);
    return { quote, validationDoc: validation.validationDoc };
  },
};

/* ------------------------ Agents LLM (Phase 3) ------------------------- */

const notImplemented = (name: string) => async () => {
  throw new Error(
    `${name} : agent LLM prévu en Phase 3 — brancher ANTHROPIC_API_KEY et implémenter run().`
  );
};

export const agentSeo: Agent<{ pageSlug?: string }, SeoSuggestion[]> = {
  name: "agent-seo",
  description:
    "Propose des articles, optimise les méta-titres, génère des FAQ et améliore le maillage interne des pages SEO.",
  run: notImplemented("agent-seo"),
};

export const agentBlog: Agent<{ topic: string }, { title: string; outline: string[] }> = {
  name: "agent-blog",
  description: "Rédige des contenus travaux et propose un calendrier éditorial.",
  run: notImplemented("agent-blog"),
};

export const agentSupport: Agent<{ question: string; role: string }, { answer: string }> = {
  name: "agent-support",
  description: "Répond aux questions clients/artisans et aide à compléter un projet.",
  run: notImplemented("agent-support"),
};

export const agentAdmin: Agent<{ scope: string }, { findings: string[] }> = {
  name: "agent-admin",
  description: "Surveille les incohérences de la base métier et propose des corrections.",
  run: notImplemented("agent-admin"),
};

/** Offre commerciale dynamique (Phase 3) : interprète les souhaits du client
 * et compose une présentation attractive avec images et identité artisan. */
export const agentOffreCommerciale: Agent<
  { project: ProjectInput; artisanProfile: Record<string, unknown> },
  { title: string; sections: { heading: string; body: string }[] }
> = {
  name: "agent-offre-commerciale",
  description:
    "Compose une offre commerciale dynamique au nom de l'artisan : interprétation des souhaits travaux, images, éléments de l'entreprise.",
  run: notImplemented("agent-offre-commerciale"),
};

/* --------------------------------- Registre ----------------------------------- */

export const AGENTS = [
  agentOrchestre,
  agentMetrage,
  agentMetreur,
  agentPlomberie,
  agentElectricite,
  agentPeinture,
  agentPlatrerie,
  agentRevetements,
  agentChaufferie,
  agentMenuiserie,
  agentMaconnerie,
  agentToiture,
  agentValidation,
  agentSeo,
  agentBlog,
  agentSupport,
  agentAdmin,
  agentOffreCommerciale,
] as const;

export function makeContext(): AgentContext {
  return {
    traceId: `trace-${Date.now().toString(36)}`,
    priceBaseVersion: PRICE_BASE_VERSION,
  };
}
