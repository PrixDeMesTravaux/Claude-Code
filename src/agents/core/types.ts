/**
 * Socle multi-agents PrixDeMesTravaux.fr.
 *
 * Principe : chaque agent est une boîte JSON → JSON, à périmètre strict.
 *   Entrée  : données structurées (typées)
 *   Sortie  : données structurées (typées)
 * Aucun agent ne sort de son périmètre ; aucun n'appelle un autre agent
 * directement (l'orchestration est externe, dans la pipeline).
 *
 * Le même socle sert l'estimation ET, plus tard, la gestion d'activité
 * artisan : il suffit d'enregistrer de nouveaux AgentDefinition.
 */

/** Métiers du bâtiment couverts (extensible). */
export type Metier =
  | "peinture"
  | "platrerie_isolation"
  | "electricite"
  | "plomberie"
  | "revetement_sols_murs"
  | "chaufferie_aeration"
  | string;

/** Statut d'exécution d'un agent. */
export type RunStatus = "ok" | "cached" | "error";

/** Trace d'un run d'agent — persistée dans ai_agent_runs. */
export interface AgentRun {
  runId: string;
  agent: string;
  version: string;
  projectId?: string;
  /** Empreinte de l'entrée : permet le cache (même entrée ⇒ pas de recalcul). */
  inputHash: string;
  status: RunStatus;
  ms: number;
  /** Tokens consommés si LLM utilisé (0 en mode heuristique). */
  tokens: number;
  error?: string;
  createdAt: string;
}

/** Journal des runs (no-op par défaut ; localStorage/Supabase fournis en façade). */
export interface RunLogger {
  log(run: AgentRun): void;
  /** Dernier run réussi pour (agent, inputHash) — sert le cache. */
  lastSuccess?(agent: string, inputHash: string): AgentRun | undefined;
}

/** Client LLM optionnel (heuristique par défaut → 0 token). */
export interface LLMClient {
  enabled: boolean;
  /** Complète un prompt et renvoie du JSON validé (mode upgrade). */
  complete<T>(opts: { system: string; user: string; schemaName: string }): Promise<{ data: T; tokens: number }>;
}

/** Contexte d'exécution passé à chaque agent. */
export interface AgentContext {
  projectId?: string;
  llm: LLMClient;
  logger: RunLogger;
  /** Chargement paresseux d'UN fichier métier (isolation tokens). */
  loadTrade: (metier: Metier) => Promise<TradeFile>;
}

/** Définition d'un agent : nom, version, périmètre, exécution. */
export interface AgentDefinition<I, O> {
  name: string;
  version: string;
  description: string;
  run(input: I, ctx: AgentContext): Promise<O>;
}

/* ------------------------------ Fichier métier ------------------------------ */

/** Ouvrage tel que stocké dans le fichier d'un métier (isolé). */
export interface TradeOuvrage {
  id: string;
  ordre?: number;
  phase: string | null;
  metier: Metier;
  categorie: string | null;
  designation: string | null;
  description: string | null;
  unite_calcul: string;
  prix_unitaire_ht: number | null;
  donnees_calcul: { base: string; multiplier: number; manual: boolean; raw: string | null };
  temps_pose: number | null;
  cout_main_oeuvre: number | null;
  fourniture_label: string | null;
  prix_fourniture_unitaire: number | null;
  unite_calcul_fourniture: { base: string; multiplier: number; manual: boolean; raw: string | null };
  type_forfait: string;
  visibilite_fourniture: boolean;
  photo_produit: string | null;
  warnings: string[];
}

export interface TradeFile {
  metier: Metier;
  metier_label: string;
  ouvrages_count: number;
  phases: string[];
  ouvrages: TradeOuvrage[];
  scenarios: { id: string; name: string; ouvrageIds: string[] }[];
}
