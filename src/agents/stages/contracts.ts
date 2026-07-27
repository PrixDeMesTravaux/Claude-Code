/**
 * Schémas JSON d'entrée/sortie des 4 agents de l'estimation.
 * Tout circule en JSON structuré ; chaque agent reste dans son périmètre.
 */
import type { Metier } from "@/agents/core/types";

/* ------------------------------ Données projet ------------------------------ */

export interface AgentRoom {
  id: string;
  name: string;
  /** id du type de pièce. */
  type: string;
  length: number;
  width: number;
  height: number;
  openings: { width: number; height: number; count: number }[];
  /** Description libre rédigée par le client pour cette pièce. */
  description?: string;
  currentState?: string;
}

export interface AgentProject {
  nature: "renovation" | "construction" | "extension";
  profil: "particulier" | "entreprise" | "collectivite";
  supply: "fourniture_pose" | "pose_seule";
  dwellingOver2Years?: boolean;
  energyImprovement?: boolean;
  /** Description générale (étape 1). */
  description?: string;
}

/* --------------------------- 1. Chef de chantier --------------------------- */

export interface ChefInput {
  project: AgentProject;
  rooms: AgentRoom[];
  /** Réponses déjà fournies par le client aux questions précédentes. */
  answers?: Record<string, string>;
}

export interface ChefQuestion {
  id: string;
  roomId?: string;
  metier?: Metier;
  text: string;
  /** Champ visé (utilisé pour réinjecter la réponse). */
  field: string;
  importance: "haute" | "moyenne";
}

export interface ChefOutput {
  /** Métiers détectés sur l'ensemble du projet. */
  metiersDetectes: Metier[];
  /** Détail par pièce : métiers + mots-clés repérés. */
  parPiece: { roomId: string; metiers: Metier[]; keywords: string[] }[];
  /** Questions UTILES uniquement (info manquante pour chiffrer). */
  questions: ChefQuestion[];
  /** Informations manquantes (résumé). */
  manques: string[];
  /** Incohérences détectées (dimensions, etc.). */
  incoherences: string[];
  /** true quand assez d'infos pour lancer les agents métiers. */
  pretAEstimer: boolean;
}

/* ------------------------------ 2. Agent métier ----------------------------- */

export interface TradeAgentInput {
  metier: Metier;
  project: AgentProject;
  rooms: AgentRoom[];
  /** Sortie du chef pour ce métier (mots-clés par pièce, réponses). */
  hints?: { parPiece: { roomId: string; keywords: string[] }[]; answers?: Record<string, string> };
}

/** Un ouvrage retenu par un agent métier, justifié, lisible client. */
export interface TradeSelection {
  roomId: string;
  ouvrageId: string;
  metier: Metier;
  phase: string | null;
  /** Ordre d'exécution dans la phase (tri logique). */
  ordre: number;
  designation: string;
  /** Description simplifiée pour le client (pas de calcul ni dimension). */
  descriptionSimple: string;
  /** Pourquoi cet ouvrage a été retenu. */
  justification: string;
  recommended: boolean;
}

export interface TradeAgentOutput {
  metier: Metier;
  selections: TradeSelection[];
}

/* ---------------------------- 2b. Agent Travaux ---------------------------- */

/** Question de l'agent travaux au client (avant l'étape « Vos travaux »). */
export interface TravauxQuestion {
  id: string;
  roomId: string;
  metier: Metier;
  field: string;
  text: string;
  importance: "haute" | "moyenne";
}

/** Décision de curation sur UNE proposition (jamais de création d'ouvrage). */
export interface CuratedSelection {
  roomId: string;
  ouvrageId: string;
  metier: Metier;
  checked: boolean;
  reason: string;
}

export interface TravauxInput {
  project: AgentProject;
  rooms: AgentRoom[];
  /** Propositions issues des agents métiers (périmètre : toggle uniquement). */
  proposals: TradeSelection[];
  /** Réponses du client aux questions de l'agent travaux. */
  answers?: Record<string, string>;
}

export interface TravauxOutput {
  selections: CuratedSelection[];
  questions: TravauxQuestion[];
  /** Notes de cohérence (marché, équivalents retirés). */
  notes: string[];
}

/* -------------------------------- 3. Métreur -------------------------------- */

export interface MetreurInputContract {
  project: AgentProject;
  rooms: AgentRoom[];
  /** Ouvrages validés par le client (issus des agents métiers + ajouts manuels). */
  selections: { roomId: string; ouvrageId: string; metier: Metier }[];
}

export interface MeasuredWork {
  ouvrageId: string;
  metier: Metier;
  phase: string | null;
  designation: string;
  roomIds: string[];
  quantity: number;
  unit: string;
  /** Méthode de calcul appliquée (traçabilité). */
  methode: string;
  needsManualValidation: boolean;
  /** Position du prix vs marché de référence : ok | haut | bas | inconnu. */
  marketStatus: string;
}

/** Précision demandée par le métreur, routée vers le chef de chantier. */
export interface MetreurPrecision {
  ouvrageId: string;
  metier: Metier;
  designation: string;
  reason: string;
  question: string;
}

/** Normes applicables à une pièce (électricité, chauffage, VMC, complexité). */
export interface NormeAdvisory {
  roomId: string;
  roomLabel: string;
  coefficient: number;
  prisesMin: number;
  spots: number;
  rj45: number;
  circuitDedie: boolean;
  puissanceChauffageKw: number | null;
  vmc: "obligatoire" | "recommandee" | "aucune";
}

export interface MetreurOutputContract {
  measured: MeasuredWork[];
  /** Normes applicables par pièce (Matrice Capibat). */
  normes: NormeAdvisory[];
  /** Doublons exacts supprimés (même ouvrage + même pièce). */
  doublonsSupprimes: string[];
  /** Répétitions FONCTIONNELLES retirées (travaux équivalents en double). */
  doublonsFonctionnels: string[];
  /** Ouvrages non rattachés à une pièce (signalés). */
  orphelins: string[];
  /** Ouvrages écartés à l'analyse (non chiffrables en l'état). */
  ecartes: string[];
  /** Précisions nécessaires avant de figer la quantité (le métreur n'invente pas). */
  precisions: MetreurPrecision[];
}

/* --------------------------------- 4. Devis --------------------------------- */

export interface DevisLine {
  roomLabel: string;
  metier: Metier;
  metierLabel: string;
  phase: string | null;
  designation: string;
  quantity: number;
  unit: string;
  unitPriceHt: number;
  totalHt: number;
  vatRate: number;
}

export interface DevisOutputContract {
  /** Vue client : lignes lisibles, regroupées pièce + métier. */
  lignes: DevisLine[];
  totals: { totalHt: number; totalVat: number; totalTtc: number; vatByRate: { rate: number; base: number; amount: number }[] };
  /** Alerte TVA pour l'artisan si le taux n'est pas certain. */
  tvaAlert: string | null;
  /** Référence du devis complet (Quote) stocké pour l'artisan. */
  quoteRef: string;
}
