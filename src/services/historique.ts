"use client";

/**
 * Historique des modifications des devis et factures : chaque changement est
 * journalisé avec date, utilisateur, action et détail (avant → après).
 *
 * Mode démo : localStorage par document. Production : table audit_logs
 * (entity = 'devis' | 'facture', payload JSONB), alimentée côté serveur.
 */

export interface EntreeHistorique {
  id: string;
  date: string;
  utilisateur: string;
  action: string; // creation | ligne_modifiee | ligne_ajoutee | ligne_supprimee | ajustement | remise | pieces | statut | envoi
  detail: string;
  /** Valeurs avant/après pour les modifications de champ. */
  avant?: string;
  apres?: string;
  ligneId?: string;
  champ?: string;
}

const key = (documentId: string) => `pmt-historique-${documentId}`;
/** Fenêtre de fusion : frappes successives sur le même champ = une seule entrée. */
const COALESCE_MS = 4000;

export function chargerHistorique(documentId: string): EntreeHistorique[] {
  try {
    return JSON.parse(localStorage.getItem(key(documentId)) ?? "[]");
  } catch {
    return [];
  }
}

export function journaliser(
  documentId: string,
  entree: Omit<EntreeHistorique, "id" | "date" | "utilisateur"> & { utilisateur?: string }
): EntreeHistorique[] {
  const historique = chargerHistorique(documentId);
  const now = new Date();

  // Fusion des frappes successives sur le même champ de la même ligne :
  // on conserve la valeur « avant » d'origine et la dernière valeur « après ».
  const derniere = historique[0];
  if (
    derniere &&
    entree.ligneId &&
    entree.champ &&
    derniere.ligneId === entree.ligneId &&
    derniere.champ === entree.champ &&
    now.getTime() - new Date(derniere.date).getTime() < COALESCE_MS
  ) {
    derniere.apres = entree.apres;
    derniere.detail = entree.detail;
    derniere.date = now.toISOString();
    localStorage.setItem(key(documentId), JSON.stringify(historique));
    return historique;
  }

  const complete: EntreeHistorique = {
    id: `h-${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    date: now.toISOString(),
    utilisateur: entree.utilisateur ?? "Artisan",
    ...entree,
  };
  const next = [complete, ...historique].slice(0, 500);
  localStorage.setItem(key(documentId), JSON.stringify(next));
  return next;
}

export const LIBELLES_CHAMPS: Record<string, string> = {
  designation: "Désignation",
  description: "Description",
  quantite: "Quantité",
  prix_unitaire: "Prix unitaire HT",
  tva_rate: "Taux de TVA",
  inclure_fourniture: "Fourniture incluse",
  visibilite_fourniture: "Fourniture visible client",
  photo_produit: "Photo produit",
  pieces_concernees: "Pièces concernées",
  types_surface: "Types de surface",
  verrouillee: "Verrouillage ajustement",
  remise: "Remise globale",
  type_remise: "Type de remise",
  titre_projet: "Titre du projet",
};
