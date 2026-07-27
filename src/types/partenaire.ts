/**
 * Espace partenaire — types du portefeuille d'estimations.
 *
 * Un partenaire (architecte, agence immobilière, maître d'œuvre, gestionnaire…)
 * réalise des estimations pour ses clients, les diffuse aux artisans, et suit :
 *  - qui a consulté chaque demande de devis (vues) ;
 *  - les propositions chiffrées reçues des artisans ;
 *  - un tableau de bord récapitulatif.
 *
 * Mode démo : localStorage. Production : tables partner_estimates /
 * estimate_views / artisan_proposals, RLS privée partenaire.
 */
import type { ClientContact } from "@/types/artisan";

export type StatutEstimation =
  | "brouillon" // estimation créée, non diffusée
  | "diffusee" // envoyée aux artisans, en attente de retours
  | "propositions" // au moins une proposition reçue
  | "cloturee"; // artisan retenu / dossier clos

export type StatutProposition = "recue" | "retenue" | "ecartee";

/** Consultation d'une demande de devis par un artisan. */
export interface VueArtisan {
  id: string;
  artisanNom: string;
  metier: string;
  ville: string;
  /** Date ISO de consultation. */
  vueLe: string;
}

/** Proposition chiffrée envoyée par un artisan en réponse à la demande. */
export interface PropositionArtisan {
  id: string;
  artisanNom: string;
  metier: string;
  ville: string;
  montantTtc: number;
  delaiJours: number;
  note?: string;
  /** Date ISO de réception. */
  recuLe: string;
  statut: StatutProposition;
  /** Note qualité affichée (0-5), indicative. */
  notation?: number;
}

/* ----------------------- Suivi du cycle de vie du devis ---------------------- */

export type StatutSuivi =
  | "propose" // proposition retenue, devis à formaliser
  | "devis_envoye" // l'artisan a transmis son devis formel
  | "accepte" // devis accepté par le partenaire / son client
  | "en_cours" // travaux en cours
  | "termine" // chantier terminé
  | "annule"; // devis annulé

/** Une étape de l'historique de suivi. */
export interface EtapeSuivi {
  statut: StatutSuivi;
  le: string;
  note?: string;
}

/** Suivi du devis engagé avec l'artisan retenu. */
export interface SuiviDevis {
  artisanNom: string;
  metier: string;
  ville: string;
  montantTtc: number;
  statut: StatutSuivi;
  historique: EtapeSuivi[];
  majLe: string;
}

/* --------------------------- Échanges avec l'artisan ------------------------- */

export type RoleEchange = "partenaire" | "artisan";

export type TypePiece = "devis" | "plan" | "photo" | "document";

/** Élément échangé (devis, plan, photo, document). */
export interface PieceJointe {
  id: string;
  nom: string;
  type: TypePiece;
  /** Taille lisible (démo). */
  taille?: string;
}

/**
 * Message d'un fil d'échange. Chaque fil est CLOISONNÉ par artisan :
 * `artisanNom` identifie la conversation (partenaire ↔ CET artisan). Un artisan
 * ne voit que les messages dont `artisanNom` est le sien.
 */
export interface MessageEchange {
  id: string;
  auteur: RoleEchange;
  auteurNom: string;
  /** Artisan auquel ce fil appartient (cloisonnement des conversations). */
  artisanNom: string;
  texte: string;
  pieces: PieceJointe[];
  envoyeLe: string;
  lu: boolean;
}

/* --------------------- Facturation & suivi financier (client) --------------------- */

export type TypeFactureClient = "acompte" | "situation" | "solde";
export type StatutFactureClient = "due" | "payee" | "en_retard";
export type ModePaiementClient = "cb" | "virement" | "cheque";

/** Facture adressée au client dans le cadre du chantier. */
export interface FactureClient {
  id: string;
  numero: string;
  type: TypeFactureClient;
  libelle: string;
  montantTtc: number;
  emiseLe: string;
  /** Échéance de paiement (ISO). */
  echeance: string;
  statut: StatutFactureClient;
  /** Paiement enregistré (démo : paiement en ligne simulé). */
  paiement?: { le: string; mode: ModePaiementClient };
}

/** Avoir émis au bénéfice du client. */
export interface AvoirClient {
  id: string;
  numero: string;
  libelle: string;
  montantTtc: number;
  emisLe: string;
}

/** Facturation du chantier côté client (factures + avoirs). */
export interface Facturation {
  factures: FactureClient[];
  avoirs: AvoirClient[];
}

/** Synthèse financière d'un chantier (calculée à partir de la facturation). */
export interface FinancierChantier {
  montantChantierTtc: number;
  factureTtc: number;
  avoirsTtc: number;
  payeTtc: number;
  resteTtc: number;
  prochaineEcheance: FactureClient | null;
}

/** Une estimation du portefeuille partenaire (synthèse + suivi). */
export interface EstimationPartenaire {
  id: string;
  /** Numéro de devis plateforme (traçabilité). */
  numero: string;
  nomProjet: string;
  /** Coordonnées client rattachées (facultatif). */
  client: ClientContact | null;
  clientNom: string;
  ville: string;
  metiers: string[];
  nbLignes: number;
  totalHt: number;
  totalTtc: number;
  /** Durée estimée du chantier (jours), issue du document interne. */
  joursEstimes: number;
  /** Date ISO de création. */
  creeLe: string;
  statut: StatutEstimation;
  vues: VueArtisan[];
  propositions: PropositionArtisan[];
  /** Suivi du devis engagé avec l'artisan retenu (null tant qu'aucun retenu). */
  suivi: SuiviDevis | null;
  /** Fil d'échange partenaire ↔ artisan (messages + pièces jointes). */
  messages: MessageEchange[];
  /** Email du compte propriétaire de l'estimation (client ou partenaire). */
  ownerEmail?: string;
  /** Facturation du chantier côté client (factures, avoirs). */
  facturation: Facturation;
  /** Marqueur des jeux de démonstration (non issus d'une vraie estimation). */
  demo?: boolean;
}

/** Indicateurs agrégés du tableau de bord partenaire. */
export interface StatsPartenaire {
  total: number;
  diffusees: number;
  valeurTotaleTtc: number;
  vuesCumulees: number;
  propositionsRecues: number;
  /** % de demandes diffusées ayant reçu au moins une proposition. */
  tauxReponse: number;
  /** Montant moyen des propositions reçues (TTC). */
  propositionMoyenneTtc: number;
  /** Devis engagés en cours (accepté / travaux en cours). */
  devisEnCours: number;
  /** Chantiers terminés. */
  chantiersTermines: number;
  /** Messages non lus (côté partenaire). */
  messagesNonLus: number;
}
