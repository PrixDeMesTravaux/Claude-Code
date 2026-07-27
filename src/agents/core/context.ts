/**
 * Fabrique de contexte d'agent + journaux de runs (ai_agent_runs).
 *  - serveur/tests : journal mémoire (no-op persistant).
 *  - navigateur : journal localStorage (démo) ; Supabase en production.
 */
import { getLLM } from "./llm";
import { loadTrade } from "./trade-loader";
import type { AgentContext, AgentRun, RunLogger } from "./types";

/** Journal mémoire (par défaut). */
export function memoryLogger(): RunLogger {
  const runs: AgentRun[] = [];
  return {
    log: (r) => runs.push(r),
    lastSuccess: (agent, hash) =>
      [...runs].reverse().find((r) => r.agent === agent && r.inputHash === hash && r.status !== "error"),
  };
}

const RUNS_KEY = "pmt-ai-agent-runs";

/** Journal localStorage (démo navigateur) — borne à 300 entrées. */
export function browserLogger(): RunLogger {
  const read = (): AgentRun[] => {
    try {
      return JSON.parse(localStorage.getItem(RUNS_KEY) ?? "[]");
    } catch {
      return [];
    }
  };
  return {
    log: (r) => {
      const runs = read();
      runs.unshift(r);
      localStorage.setItem(RUNS_KEY, JSON.stringify(runs.slice(0, 300)));
    },
    lastSuccess: (agent, hash) => read().find((r) => r.agent === agent && r.inputHash === hash && r.status !== "error"),
  };
}

export function chargerRuns(): AgentRun[] {
  try {
    return JSON.parse(localStorage.getItem(RUNS_KEY) ?? "[]");
  } catch {
    return [];
  }
}

export function createContext(opts: { projectId?: string; logger?: RunLogger } = {}): AgentContext {
  return {
    projectId: opts.projectId,
    llm: getLLM(),
    logger: opts.logger ?? memoryLogger(),
    loadTrade,
  };
}
