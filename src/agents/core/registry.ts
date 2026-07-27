/**
 * Registre des agents — extensibilité. Ajouter un métier ou un agent de
 * gestion d'activité = un seul registerAgent(), rien d'autre à modifier.
 */
import type { AgentDefinition } from "./types";

const registry = new Map<string, AgentDefinition<unknown, unknown>>();

export function registerAgent<I, O>(def: AgentDefinition<I, O>): AgentDefinition<I, O> {
  registry.set(def.name, def as AgentDefinition<unknown, unknown>);
  return def;
}

export function getAgent<I = unknown, O = unknown>(name: string): AgentDefinition<I, O> | undefined {
  return registry.get(name) as AgentDefinition<I, O> | undefined;
}

export function listAgents(): { name: string; version: string; description: string }[] {
  return [...registry.values()].map((a) => ({ name: a.name, version: a.version, description: a.description }));
}
