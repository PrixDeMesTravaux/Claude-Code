/**
 * Exécuteur d'agent : cache par empreinte d'entrée + journalisation des runs.
 *
 * Réduction tokens / coûts :
 *  - même entrée ⇒ on réutilise le dernier résultat (pas de recalcul).
 *  - chaque run est tracé dans ai_agent_runs (durée, tokens, statut).
 * Le cache de SORTIE est porté par l'appelant (pipeline) qui stocke les
 * résultats intermédiaires ; le runner gère la décision « refaire ou non ».
 */
import { hashInput } from "./hash";
import type { AgentContext, AgentDefinition, AgentRun, RunStatus } from "./types";

let runSeq = 0;
function newRunId(agent: string): string {
  runSeq += 1;
  return `${agent}-${runSeq}-${Math.random().toString(36).slice(2, 7)}`;
}

export interface RunResult<O> {
  runId: string;
  output: O;
  status: RunStatus;
  inputHash: string;
  ms: number;
  tokens: number;
}

/**
 * Lance un agent avec cache optionnel. `cache` = sorties déjà calculées,
 * indexées par `${agent}:${inputHash}` (fournies/persistées par la pipeline).
 */
export async function runAgent<I, O>(
  def: AgentDefinition<I, O>,
  input: I,
  ctx: AgentContext,
  cache?: Map<string, O>
): Promise<RunResult<O>> {
  const inputHash = hashInput(input);
  const cacheKey = `${def.name}:${inputHash}`;
  const runId = newRunId(def.name);
  const startedAt = now();

  // Cache mémoire (pipeline) — réutilisation directe.
  if (cache?.has(cacheKey)) {
    const out = cache.get(cacheKey)!;
    log(ctx, { runId, agent: def.name, version: def.version, inputHash, status: "cached", ms: 0, tokens: 0 });
    return { runId, output: out, status: "cached", inputHash, ms: 0, tokens: 0 };
  }

  try {
    const output = await def.run(input, ctx);
    const ms = now() - startedAt;
    cache?.set(cacheKey, output);
    log(ctx, { runId, agent: def.name, version: def.version, inputHash, status: "ok", ms, tokens: 0 });
    return { runId, output, status: "ok", inputHash, ms, tokens: 0 };
  } catch (e) {
    const ms = now() - startedAt;
    const error = e instanceof Error ? e.message : String(e);
    log(ctx, { runId, agent: def.name, version: def.version, inputHash, status: "error", ms, tokens: 0, error });
    throw e;
  }
}

function log(ctx: AgentContext, partial: Omit<AgentRun, "projectId" | "createdAt">) {
  ctx.logger.log({
    ...partial,
    projectId: ctx.projectId,
    createdAt: new Date().toISOString(),
  });
}

function now(): number {
  // Évite Date.now() indispo en sandbox de tests déterministes ? perf si présent.
  return typeof performance !== "undefined" && performance.now ? performance.now() : 0;
}
