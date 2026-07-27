/**
 * Architecture d'agents IA — interfaces communes.
 *
 * Principe : chaque agent est un module pur { name, description, run(input, ctx) }
 * utilisable de trois façons :
 *  1. en local dans le backend Next (server actions / route handlers)
 *  2. orchestré par l'Agent Orchestre (chiffrage de bout en bout)
 *  3. exposé à n8n ou tout autre orchestrateur via une API (Phase 3)
 *
 * Phase 1 : les agents métiers encapsulent le moteur déterministe (aucun LLM
 * requis pour le chiffrage — fiabilité et reproductibilité d'abord).
 * Phase 3 : les agents conversationnels (SEO, Blog, Support, Admin) branchent
 * un LLM (ANTHROPIC_API_KEY) sur ces mêmes interfaces.
 */
import type { ProjectInput, Quote, RoomMetrics, ValidationDoc } from "@/types";

export interface AgentContext {
  /** Identifiant de trace pour l'audit (audit_logs). */
  traceId: string;
  /** Version de la base de prix utilisée. */
  priceBaseVersion: string;
}

export interface Agent<I, O> {
  name: string;
  description: string;
  run(input: I, ctx: AgentContext): Promise<O>;
}

/* ------------------------------ Entrées/sorties ------------------------------ */

export interface MetrageOutput {
  metrics: Record<string, RoomMetrics>;
  inconsistencies: string[];
}

export interface TradeAgentInput {
  project: ProjectInput;
  /** Scénarios sélectionnés relevant de ce métier. */
  scenarioIds: string[];
}

export interface TradeAgentOutput {
  metier: string;
  lines: Quote["lines"];
  warnings: string[];
}

export interface OrchestratorOutput {
  quote: Quote;
  validationDoc: ValidationDoc;
}

export interface ValidationOutput {
  approved: boolean;
  blockingPoints: string[];
  validationDoc: ValidationDoc;
}

export interface SeoSuggestion {
  kind: "article" | "title" | "faq" | "internal_link";
  target: string;
  suggestion: string;
}
