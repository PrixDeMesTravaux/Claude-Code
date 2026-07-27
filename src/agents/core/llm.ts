/**
 * Client LLM. Par défaut DÉSACTIVÉ : les agents fonctionnent en heuristique
 * déterministe (0 token, hors-ligne, testable). Mode upgrade : poser
 * NEXT_PUBLIC_AI_ENABLED=1 et brancher Claude dans `complete` (route serveur).
 *
 * Les contrats JSON des agents sont identiques dans les deux modes : passer en
 * LLM ne change que la qualité de l'analyse en langage naturel, pas la pipeline.
 */
import type { LLMClient } from "./types";

export const heuristicLLM: LLMClient = {
  enabled: false,
  async complete() {
    throw new Error("LLM désactivé (mode heuristique). Posez NEXT_PUBLIC_AI_ENABLED=1 et branchez Claude.");
  },
};

export function getLLM(): LLMClient {
  // Branchement Claude à venir : si enabled, complete() appelle /api/agents/llm
  // (clé serveur, jamais exposée client) avec system+user et renvoie le JSON.
  return heuristicLLM;
}
