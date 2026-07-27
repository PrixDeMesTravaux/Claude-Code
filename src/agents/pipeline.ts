/**
 * Orchestration de l'estimation multi-agents.
 *
 *   Chef de chantier ─▶ Agents métiers (parallèle, fichier isolé)
 *        ▼                       ▼
 *   questions/manques     ouvrages proposés (justifiés)
 *                                ▼
 *        client valide (étape 4) ▼
 *                          Agent Métreur ─▶ Agent Devis
 *
 * Réduction tokens / coûts :
 *  - cache mémoire par empreinte d'entrée (runAgent) → pas de recalcul.
 *  - RÉ-EXÉCUTION SÉLECTIVE :
 *      • le client modifie la liste d'ouvrages  → estimate() seul (Métreur+Devis)
 *      • une description de pièce change         → proposeWorksForTrade() (1 métier)
 *    On ne relance jamais toute la chaîne pour une petite modification.
 */
import { runAgent } from "@/agents/core/runner";
import { createContext } from "@/agents/core/context";
import type { AgentContext } from "@/agents/core/types";
import { chefChantier } from "./stages/chef-chantier";
import { TRADE_AGENTS } from "./stages/trade-agent";
import { travaux } from "./stages/travaux";
import { metreur } from "./stages/metreur";
import { devis, type DevisOutput } from "./stages/devis";
import type {
  AgentProject,
  AgentRoom,
  ChefInput,
  ChefOutput,
  MetreurOutputContract,
  TradeSelection,
  TravauxOutput,
} from "./stages/contracts";

export type SelectionRef = { roomId: string; ouvrageId: string; metier: string };
const refKey = (s: SelectionRef) => `${s.roomId}|${s.ouvrageId}`;

/** Cache d'un parcours d'estimation (sorties intermédiaires par agent). */
export function newPipelineCache() {
  return new Map<string, unknown>();
}

/* ----------------------------- 1. Chef de chantier ----------------------------- */

export async function analyzeProject(input: ChefInput, ctx: AgentContext, cache?: Map<string, unknown>): Promise<ChefOutput> {
  const res = await runAgent(chefChantier, input, ctx, cache as Map<string, ChefOutput> | undefined);
  return res.output;
}

/* ------------------------------- 2. Agents métiers ------------------------------ */

/** Lance UN agent métier sur les pièces où ce métier est pertinent. */
export async function proposeWorksForTrade(
  metier: string,
  project: AgentProject,
  rooms: AgentRoom[],
  chef: ChefOutput,
  ctx: AgentContext,
  cache?: Map<string, unknown>
): Promise<TradeSelection[]> {
  const agent = TRADE_AGENTS[metier];
  if (!agent) return [];
  const relevant = chef.parPiece.filter((p) => p.metiers.includes(metier));
  const roomIds = new Set(relevant.map((p) => p.roomId));
  const tradeRooms = rooms.filter((r) => roomIds.has(r.id));
  if (tradeRooms.length === 0) return [];
  const res = await runAgent(
    agent,
    {
      metier,
      project,
      rooms: tradeRooms,
      hints: { parPiece: relevant.map((p) => ({ roomId: p.roomId, keywords: p.keywords })), answers: undefined },
    },
    ctx,
    cache as never
  );
  return res.output.selections;
}

/** Lance tous les agents métiers détectés (en parallèle). */
export async function proposeWorks(
  project: AgentProject,
  rooms: AgentRoom[],
  chef: ChefOutput,
  ctx: AgentContext,
  cache?: Map<string, unknown>
): Promise<TradeSelection[]> {
  const results = await Promise.all(
    chef.metiersDetectes.map((m) => proposeWorksForTrade(m, project, rooms, chef, ctx, cache))
  );
  return results.flat();
}

/* ------------------------------ 2b. Agent Travaux ------------------------------ */

/**
 * Curation des propositions AVANT l'étape « Vos travaux » : coche/décoche selon
 * la demande réelle, questions client, cohérence marché. Rejouable seul quand
 * le client répond à une question (les agents métiers restent en cache).
 */
export async function cureTravaux(
  project: AgentProject,
  rooms: AgentRoom[],
  proposals: TradeSelection[],
  answers: Record<string, string> | undefined,
  ctx: AgentContext,
  cache?: Map<string, unknown>
): Promise<TravauxOutput> {
  const res = await runAgent(travaux, { project, rooms, proposals, answers }, ctx, cache as never);
  return res.output;
}

/* --------------------------- 3-4. Métreur + Devis (estimate) --------------------------- */

export interface EstimateResult {
  metreur: MetreurOutputContract;
  devis: DevisOutput;
}

/** Métré + Devis sur les ouvrages VALIDÉS par le client. Rejouable seul. */
export async function estimate(
  project: AgentProject,
  rooms: AgentRoom[],
  selections: SelectionRef[],
  ctx: AgentContext,
  cache?: Map<string, unknown>
): Promise<EstimateResult> {
  const input = { project, rooms, selections };
  const m = await runAgent(metreur, input, ctx, cache as never);
  const d = await runAgent(devis, input, ctx, cache as never);
  return { metreur: m.output, devis: d.output };
}

/* ------------------------------ Pipeline complète ------------------------------ */

export interface FullEstimation {
  chef: ChefOutput;
  proposals: TradeSelection[];
  /** Curation de l'agent travaux (coches, questions, notes de cohérence). */
  curation: TravauxOutput | null;
  /** Sélection par défaut = ouvrages COCHÉS par l'agent travaux. */
  selected: SelectionRef[];
  estimate: EstimateResult | null;
}

/**
 * Parcours complet (utilisé une fois après les réponses du chef). Les
 * modifications ultérieures du client passent par `estimate()` seul.
 */
export async function runFullEstimation(
  input: ChefInput,
  opts: { projectId?: string; ctx?: AgentContext } = {}
): Promise<FullEstimation> {
  const ctx = opts.ctx ?? createContext({ projectId: opts.projectId });
  const cache = newPipelineCache();

  const chef = await analyzeProject(input, ctx, cache);
  if (!chef.pretAEstimer) return { chef, proposals: [], curation: null, selected: [], estimate: null };

  const proposals = await proposeWorks(input.project, input.rooms, chef, ctx, cache);
  // Agent travaux : filtre les précochés selon la demande réelle du client.
  const curation = await cureTravaux(input.project, input.rooms, proposals, input.answers, ctx, cache);
  const selected: SelectionRef[] = curation.selections
    .filter((s) => s.checked)
    .map((s) => ({ roomId: s.roomId, ouvrageId: s.ouvrageId, metier: s.metier }));

  const est = selected.length ? await estimate(input.project, input.rooms, selected, ctx, cache) : null;
  return { chef, proposals, curation, selected, estimate: est };
}

export { refKey };
