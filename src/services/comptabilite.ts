"use client";

/**
 * Comptabilité de l'activité artisan.
 *
 *  - CHIFFRE D'AFFAIRES : factures émises MOINS les avoirs (les avoirs, édités
 *    depuis la section Factures, portent des montants négatifs et sont donc
 *    intégrés nativement à tous les calculs)
 *  - ENCAISSEMENTS : paiements enregistrés sur les factures
 *  - DÉPENSES : saisies au scanner OCR (facturettes) ou manuellement,
 *    avec justificatif et rapprochement bancaire automatique
 *
 * Les fonctions de calcul sont PURES (testables) ; les wrappers localStorage
 * sont en bas de fichier. Production : tables erp_invoices / erp_purchases +
 * agrégation bancaire, mêmes calculs côté SQL.
 */
import { calculerTotaux } from "@/calculateur/artisan";
import { totalPaye } from "@/services/documents-artisan";
import { loadTransactions, saveTransactions, type Transaction } from "@/services/artisan-settings";
import type { DevisArtisan } from "@/types/artisan";

const round2 = (n: number) => Math.round(n * 100) / 100;

/* --------------------------------- Dépenses --------------------------------- */

export interface Depense {
  id: string;
  date: string;
  fournisseur: string;
  libelle: string;
  montant_ttc: number;
  tva: number;
  categorie: string;
  /** ocr (facturette scannée) | manuel */
  source: "ocr" | "manuel";
  /** Nom du justificatif (archivé en GED). */
  justificatif?: string;
  /** Mouvement bancaire rapproché automatiquement. */
  transaction_id?: string | null;
}

export const CATEGORIES_DEPENSES = [
  "Fournitures & matériaux",
  "Carburant & véhicule",
  "Outillage",
  "Sous-traitance",
  "Repas & déplacements",
  "Assurances",
  "Autre",
];

/* ------------------------------ Calculs purs ------------------------------ */

const memePeriode = (dateISO: string, annee: number, mois?: number) => {
  const d = new Date(dateISO);
  return d.getFullYear() === annee && (mois === undefined || d.getMonth() === mois);
};

/** Documents comptabilisés dans le CA : factures et avoirs hors brouillon. */
const estComptabilise = (d: DevisArtisan) =>
  (d.kind === "facture" || d.kind === "avoir") && d.statut !== "brouillon";

export function ttcDocument(d: DevisArtisan): number {
  return calculerTotaux(d.lignes, d.remise, d.type_remise).totalTTC;
}

/**
 * Chiffre d'affaires TTC d'une période : somme des factures émises MOINS les
 * avoirs (totaux négatifs) — les avoirs réduisent donc le CA automatiquement.
 */
export function chiffreAffaires(docs: DevisArtisan[], annee: number, mois?: number): number {
  return round2(
    docs
      .filter(estComptabilise)
      .filter((d) => memePeriode(d.date_emission, annee, mois))
      .reduce((s, d) => s + ttcDocument(d), 0)
  );
}

/** Encaissements d'une période : paiements clients datés dans la période. */
export function encaissements(docs: DevisArtisan[], annee: number, mois?: number): number {
  return round2(
    docs
      .filter((d) => d.kind === "facture" || d.kind === "avoir")
      .flatMap((d) => d.paiements ?? [])
      .filter((p) => memePeriode(p.date, annee, mois))
      .reduce((s, p) => s + p.montant, 0)
  );
}

/** Reste à encaisser : factures émises non soldées, avoirs déduits. */
export function resteAEncaisser(docs: DevisArtisan[]): number {
  return round2(
    docs
      .filter(estComptabilise)
      .reduce((s, d) => s + (ttcDocument(d) - totalPaye(d)), 0)
  );
}

/** Total des avoirs (valeur absolue) — suivi distinct dans le tableau de bord. */
export function totalAvoirs(docs: DevisArtisan[], annee: number, mois?: number): number {
  return round2(
    Math.abs(
      docs
        .filter((d) => d.kind === "avoir" && d.statut !== "brouillon")
        .filter((d) => memePeriode(d.date_emission, annee, mois))
        .reduce((s, d) => s + ttcDocument(d), 0)
    )
  );
}

export function depensesPeriode(depenses: Depense[], annee: number, mois?: number): number {
  return round2(
    depenses.filter((d) => memePeriode(d.date, annee, mois)).reduce((s, d) => s + d.montant_ttc, 0)
  );
}

export interface StatsDevis {
  enCours: number;
  signes: number;
  tauxSignature: number; // signés / (envoyés + acceptés + signés)
}

export function statsDevis(docs: DevisArtisan[]): StatsDevis {
  const devis = docs.filter((d) => (d.kind ?? "devis") === "devis");
  const envoyes = devis.filter((d) => ["envoye", "accepte", "signe"].includes(d.statut));
  const signes = devis.filter((d) => d.statut === "signe");
  return {
    enCours: devis.filter((d) => ["envoye", "accepte"].includes(d.statut)).length,
    signes: signes.length,
    tauxSignature: envoyes.length > 0 ? Math.round((signes.length / envoyes.length) * 100) : 0,
  };
}

/* --------------------------- Rapprochement bancaire --------------------------- */

export interface ResultatRapprochement {
  transaction: Transaction | null;
  /** Critère de correspondance utilisé. */
  critere?: "montant_exact" | "montant_proche";
}

/**
 * Rapprochement automatique d'une dépense avec un mouvement bancaire :
 * débit non justifié de montant identique (au centime), sinon proche (±1 €,
 * pourboire/arrondi ticket). Fonction pure — testée.
 */
export function rapprocherDepense(
  depense: Pick<Depense, "montant_ttc">,
  transactions: Transaction[]
): ResultatRapprochement {
  const candidats = transactions.filter((t) => t.montant < 0 && !t.justificatif);
  const exact = candidats.find((t) => Math.abs(Math.abs(t.montant) - depense.montant_ttc) < 0.005);
  if (exact) return { transaction: exact, critere: "montant_exact" };
  const proche = candidats.find((t) => Math.abs(Math.abs(t.montant) - depense.montant_ttc) <= 1);
  if (proche) return { transaction: proche, critere: "montant_proche" };
  return { transaction: null };
}

/* ------------------------- Wrappers localStorage ------------------------- */

const DEPENSES_KEY = "pmt-depenses-artisan";

export function chargerDepenses(): Depense[] {
  try {
    return JSON.parse(localStorage.getItem(DEPENSES_KEY) ?? "[]");
  } catch {
    return [];
  }
}

/**
 * Enregistre une dépense (scanner OCR ou saisie manuelle), tente le
 * rapprochement bancaire automatique et attache le justificatif au mouvement.
 */
export function enregistrerDepense(
  depense: Omit<Depense, "id" | "transaction_id">
): { depense: Depense; rapprochement: ResultatRapprochement } {
  const transactions = loadTransactions();
  const rapprochement = rapprocherDepense(depense, transactions);

  const complete: Depense = {
    ...depense,
    id: `dep-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    transaction_id: rapprochement.transaction?.id ?? null,
  };

  const depenses = chargerDepenses();
  localStorage.setItem(DEPENSES_KEY, JSON.stringify([complete, ...depenses]));

  if (rapprochement.transaction) {
    saveTransactions(
      transactions.map((t) =>
        t.id === rapprochement.transaction!.id
          ? { ...t, justificatif: depense.justificatif ?? `depense-${complete.id}.jpg` }
          : t
      )
    );
  }
  return { depense: complete, rapprochement };
}

export function supprimerDepense(id: string): Depense[] {
  const next = chargerDepenses().filter((d) => d.id !== id);
  localStorage.setItem(DEPENSES_KEY, JSON.stringify(next));
  return next;
}
