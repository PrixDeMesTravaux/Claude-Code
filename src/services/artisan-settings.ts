"use client";

/**
 * Paramètres du compte artisan : identité entreprise (reprise sur les devis
 * et factures), connexions externes et rappels comptables.
 *
 * Mode démo : localStorage. Production : tables artisans / artisan_settings
 * (logo, couleurs, cachet, signature, IBAN) + intégrations OAuth.
 */

/** Modèles de mise en page des documents. */
export type ModeleDocument = "classique" | "moderne" | "premium";

export interface BrandingArtisan {
  /** Slogan affiché sous la raison sociale. */
  slogan: string;
  /** Couleur principale (en-têtes, titres de section). */
  couleurPrimaire: string;
  /** Couleur d'accent (totaux, éléments mis en avant). */
  couleurAccent: string;
  /** Police des documents. */
  police: "sans" | "serif";
  /** Modèle appliqué aux documents : Classique BTP, Moderne ou Premium. */
  modele: ModeleDocument;
}

export interface ArtisanSettings {
  entreprise: {
    nom: string;
    siret: string;
    adresse: string;
    codePostal: string;
    ville: string;
    telephone: string;
    email: string;
    logoUrl: string;
    assuranceDecennale: string;
    rcPro: string;
  };
  branding: BrandingArtisan;
  /**
   * Référencement des documents : un format par défaut est proposé, l'artisan
   * peut changer préfixes et compteurs dans les paramètres.
   * Format : {PREFIXE}-{ANNEE}-{NUMERO} (NUMERO sur 4 chiffres).
   */
  numerotation: {
    devis: { prefixe: string; prochain: number };
    facture: { prefixe: string; prochain: number };
    avoir: { prefixe: string; prochain: number };
    bordereau: { prefixe: string; prochain: number };
  };
  /** Mise en page des documents (appliquée par le renderer). */
  miseEnPage: {
    afficherDescriptions: boolean;
    masquerPrixParDefaut: boolean;
    piedDePage: string;
  };
  connexions: {
    /** Connexion Gmail pour synchroniser l'agenda chantier. */
    gmailAgenda: boolean;
    /** Agrégation bancaire : chaque entrée/sortie doit être justifiée. */
    banque: boolean;
    /** E-mail du comptable pour l'envoi périodique des pièces. */
    comptableEmail: string;
    /** Rappel mensuel d'envoi des éléments comptables. */
    rappelComptable: boolean;
  };
}

export const DEFAULT_SETTINGS: ArtisanSettings = {
  entreprise: {
    nom: "Votre Entreprise SARL",
    siret: "",
    adresse: "",
    codePostal: "",
    ville: "",
    telephone: "",
    email: "",
    logoUrl: "",
    assuranceDecennale: "",
    rcPro: "",
  },
  branding: {
    slogan: "",
    couleurPrimaire: "#1e3a8a",
    couleurAccent: "#f59e0b",
    police: "sans",
    modele: "classique",
  },
  numerotation: {
    devis: { prefixe: "DEV", prochain: 1 },
    facture: { prefixe: "FAC", prochain: 1 },
    avoir: { prefixe: "AV", prochain: 1 },
    bordereau: { prefixe: "BC", prochain: 1 },
  },
  miseEnPage: {
    afficherDescriptions: true,
    masquerPrixParDefaut: false,
    piedDePage: "",
  },
  connexions: {
    gmailAgenda: false,
    banque: false,
    comptableEmail: "",
    rappelComptable: true,
  },
};

const KEY = "pmt-artisan-settings";

export function loadArtisanSettings(): ArtisanSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        entreprise: { ...DEFAULT_SETTINGS.entreprise, ...parsed.entreprise },
        branding: { ...DEFAULT_SETTINGS.branding, ...parsed.branding },
        numerotation: { ...DEFAULT_SETTINGS.numerotation, ...parsed.numerotation },
        miseEnPage: { ...DEFAULT_SETTINGS.miseEnPage, ...parsed.miseEnPage },
        connexions: { ...DEFAULT_SETTINGS.connexions, ...parsed.connexions },
      };
    }
  } catch {
    // paramètres illisibles
  }
  return DEFAULT_SETTINGS;
}

export function saveArtisanSettings(settings: ArtisanSettings) {
  localStorage.setItem(KEY, JSON.stringify(settings));
}

/* ----------------------------- Numérotation documents ----------------------------- */

/**
 * Génère le prochain numéro pour un type de document selon le référencement
 * paramétré (préfixe + compteur), et incrémente le compteur.
 * Format : {PREFIXE}-{ANNEE}-{NUMERO sur 4 chiffres}.
 */
export function genererNumero(kind: "devis" | "facture" | "avoir" | "bordereau"): string {
  const settings = loadArtisanSettings();
  const conf = settings.numerotation[kind];
  const numero = `${conf.prefixe}-${new Date().getFullYear()}-${String(conf.prochain).padStart(4, "0")}`;
  settings.numerotation[kind] = { ...conf, prochain: conf.prochain + 1 };
  saveArtisanSettings(settings);
  return numero;
}

/* --------------------------- Rappels justificatifs --------------------------- */

export interface Transaction {
  id: string;
  date: string;
  libelle: string;
  montant: number; // négatif = dépense
  justificatif: string | null; // nom du document rattaché
}

/**
 * Transactions bancaires de démonstration : entrées comme sorties, chaque
 * mouvement doit être justifié par une facture ou pièce comptable —
 * les mouvements non justifiés génèrent un rappel.
 */
export function loadTransactions(): Transaction[] {
  try {
    const raw = localStorage.getItem("pmt-artisan-transactions");
    if (raw) return JSON.parse(raw);
  } catch {
    // ignorer
  }
  return [
    { id: "t1", date: "2026-06-02", libelle: "Virement client — acompte chantier Dupont", montant: 2150, justificatif: "facture-acompte-0034.pdf" },
    { id: "t2", date: "2026-06-04", libelle: "Leroy Merlin — fournitures carrelage", montant: -486.2, justificatif: null },
    { id: "t3", date: "2026-06-06", libelle: "Carburant véhicule utilitaire", montant: -92.4, justificatif: null },
    { id: "t4", date: "2026-06-09", libelle: "Virement client — solde chantier Martin", montant: 3870, justificatif: "facture-0031.pdf" },
  ];
}

export function saveTransactions(transactions: Transaction[]) {
  localStorage.setItem("pmt-artisan-transactions", JSON.stringify(transactions));
}

export function justificatifsManquants(transactions: Transaction[]): Transaction[] {
  return transactions.filter((t) => !t.justificatif);
}
