"use client";

/**
 * Section DEVIS de l'espace artisan : liste consultable par statut
 * (brouillon, enregistré, envoyé, accepté, signé), actions sans entrer dans
 * l'éditeur (consulter, dupliquer, supprimer, bordereau, facturation).
 * L'éditeur est sur /espace-artisan/editeur?doc=…
 */
import { DocumentsListe } from "@/components/artisan/documents-liste";

export default function DevisListePage() {
  return <DocumentsListe section="devis" />;
}
