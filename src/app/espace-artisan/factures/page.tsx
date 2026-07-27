"use client";

/**
 * Section FACTURES & AVOIRS de l'espace artisan : facturation directe,
 * factures liées à un devis signé (acompte, situation, solde), paiements,
 * avoirs — consultables par statut, sans entrer dans l'éditeur.
 */
import { DocumentsListe } from "@/components/artisan/documents-liste";

export default function FacturesListePage() {
  return <DocumentsListe section="factures" />;
}
