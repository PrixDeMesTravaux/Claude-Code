/**
 * Types de l'éditeur de devis artisan — logique portée de la v1
 * (devis-facile-maison) : chaque ligne porte son contexte de calcul complet
 * pour rester recalculable (pièces concernées, types de surface, données de
 * calcul, fourniture incluse ou non, coût MO, temps de pose, TVA par ligne).
 */
import type { QuantityRule, TypeForfait, UnitCode } from "@/types";

/** Pièce rattachée au devis artisan (gérable dans l'éditeur). */
export interface PieceDevis {
  id: string;
  nom: string;
  type: string;
  longueur: number;
  largeur: number;
  hauteur: number;
  /** Grandeurs dérivées (recalculées à chaque modification de dimension). */
  surface: number;
  surfaceMurs: number;
  surfacePlafond: number;
  volume: number;
  perimetre: number;
}

/**
 * Types de surface sélectionnables manuellement sur une ligne (surchargent le
 * calcul automatique). Référentiel complet : surface sol, surface murs,
 * surface plafond, périmètre, volume.
 */
export type TypeSurface = "sol" | "murs" | "plafond" | "perimetre" | "volume";

export type LigneType = "ligne" | "titre" | "sous-titre";

/**
 * Ligne de devis artisan. Pour type 'titre' / 'sous-titre', seuls id, type et
 * designation sont utilisés (sections avec sous-totaux).
 */
export interface LigneDevisArtisan {
  id: string;
  type: LigneType;
  designation: string;
  description?: string;
  quantite: number;
  unite: UnitCode | string;
  prix_unitaire: number;
  prix_total: number;
  tva_rate: number;

  metier?: string;
  categorie?: string;

  /* ----- Contexte de calcul (préservé pour le recalcul automatique) ----- */
  /** ids des pièces du devis concernées par la ligne. */
  pieces_concernees: string[];
  /** Surfaces cochées manuellement — surchargent donnees_calcul si non vide. */
  types_surface: TypeSurface[];
  donnees_calcul?: QuantityRule | null;
  unite_calcul_fourniture?: QuantityRule | null;
  type_forfait?: TypeForfait | null;
  /** Fourniture incluse dans le prix (toggle ; forcée si « fourniture et pose »). */
  inclure_fourniture: boolean;
  cout_main_oeuvre?: number;
  temps_pose?: number;
  prix_fourniture?: number;
  /** Prix de vente unitaire de la base plateforme (repli si pas de MO/temps). */
  prix_ht_unitaire?: number;
  /** Nom de la fourniture (colonne fournitures). */
  fourniture_label?: string | null;
  /** Fourniture visible par le client sur le devis (visibilite_fourniture). */
  visibilite_fourniture?: boolean;
  /** Photo de la fourniture / de l'ouvrage (photo_produit). */
  photo_produit?: string | null;

  /** Référence d'origine (traçabilité devis plateforme → brouillon artisan). */
  ouvrage_id?: string | null;
  needs_manual_validation?: boolean;
  note_ligne?: string;
  /** Ligne verrouillée : exclue de la répartition d'un ajustement global. */
  verrouillee?: boolean;
  /** Ligne dont le prix a été modifié par un ajustement global réparti. */
  ajustee?: boolean;
}

/* ------------------------------ Documents artisan ------------------------------ */

export type DocKind = "devis" | "facture" | "avoir" | "bordereau";

export type DocStatut =
  | "brouillon"
  | "enregistre"
  | "envoye"
  | "accepte"
  | "signe"
  | "refuse"
  | "expire";

/** Coordonnées client — obligatoires sur les documents générés. */
export interface ClientContact {
  id: string;
  civilite?: string;
  nom: string;
  prenom?: string;
  entreprise?: string;
  email?: string;
  telephone?: string;
  adresse?: string;
  codePostal?: string;
  ville?: string;
  notes?: string;
}

export interface AdresseChantier {
  adresse?: string;
  codePostal?: string;
  ville?: string;
}

export type ModePaiement = "virement" | "cheque" | "cb" | "especes" | "autre";

/** Paiement enregistré depuis une facture. */
export interface Paiement {
  id: string;
  date: string;
  montant: number;
  mode: ModePaiement;
  note?: string;
}

export interface DevisArtisan {
  id: string;
  /** devis | facture | avoir | bordereau (de commande). */
  kind: DocKind;
  numero: string;
  titre_projet: string;
  /** @deprecated remplacé par `client` — conservé pour migration. */
  client_nom?: string;
  /** Coordonnées client complètes (obligatoires sur les documents). */
  client?: ClientContact | null;
  /** Adresse du chantier si différente de celle du client. */
  adresse_chantier?: AdresseChantier | null;
  chantier_identique?: boolean;
  date_emission: string;
  date_validite?: string;
  statut: DocStatut;
  pieces: PieceDevis[];
  lignes: LigneDevisArtisan[];
  remise: number;
  type_remise: "euros" | "pourcentage";
  tva_rate_defaut: number;
  notes?: string;
  /** Demande plateforme d'origine, le cas échéant. */
  source_quote_number?: string;
  /** Estimation privée : calcul automatique disponible mais jamais distribué. */
  prive?: boolean;
  /** Masquer les prix sur le document (PU, TVA, totaux). */
  masquer_prix?: boolean;
  /** Document d'origine (facture/avoir/bordereau issu d'un devis ou d'une facture). */
  source_document_id?: string | null;
  /** Pour les factures : acompte / situation / solde / directe. */
  facture_type?: "acompte" | "situation" | "solde" | "directe" | null;
  /** Paiements enregistrés (factures). */
  paiements?: Paiement[];
}

export interface TotauxDevis {
  totalHT: number;
  montantRemise: number;
  tvaParTaux: { taux: number; montant: number }[];
  montantTVA: number;
  totalTTC: number;
}
