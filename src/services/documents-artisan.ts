"use client";

/**
 * Magasin des documents artisan : devis, factures, avoirs et bordereaux de
 * commande, dans des sections séparées, consultables par statut (brouillon,
 * enregistré, envoyé, accepté, signé), supprimables et consultables sans
 * entrer dans l'éditeur.
 *
 * Cycle : devis → accepté ⇒ bordereau de commande possible
 *               → signé   ⇒ facturation (acompte, situation, solde)
 *         facture → paiements enregistrés (mode, date, montant) → avoir
 *         facturation directe possible (sans devis).
 *
 * Mode démo : localStorage. Production : tables erp_quotes / erp_invoices
 * (schéma déjà en place), RLS privée artisan.
 */
import { calculerTotaux } from "@/calculateur/artisan";
import { genererNumero } from "@/services/artisan-settings";
import { archiverDocument } from "@/services/documents";
import { journaliser } from "@/services/historique";
import { nomComplet } from "@/services/clients-artisan";
import type { ValidationDoc } from "@/types";
import type { DevisArtisan, DocKind, DocStatut, Paiement } from "@/types/artisan";

const KEY = "pmt-docs-artisan";
const VALIDATION_KEY = "pmt-validation-docs";
const LEGACY_KEY = "pmt-artisan-devis-v2";

const round2 = (n: number) => Math.round(n * 100) / 100;
const newId = () => `doc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

/* --------------------------------- Magasin --------------------------------- */

function migrerLegacy(): void {
  try {
    const legacy = localStorage.getItem(LEGACY_KEY);
    if (!legacy) return;
    const parsed = JSON.parse(legacy);
    if (parsed?.devis) {
      const doc: DevisArtisan = { kind: "devis", paiements: [], ...parsed.devis };
      const docs = listerLocal();
      if (!docs.some((d) => d.id === doc.id)) {
        persister([doc, ...docs]);
        if (parsed.validationDoc) sauvegarderValidationDoc(doc.id, parsed.validationDoc);
      }
    }
    localStorage.removeItem(LEGACY_KEY);
  } catch {
    // migration silencieuse
  }
}

function listerLocal(): DevisArtisan[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}

function persister(docs: DevisArtisan[]) {
  localStorage.setItem(KEY, JSON.stringify(docs));
}

export function listerDocuments(kind?: DocKind): DevisArtisan[] {
  migrerLegacy();
  const docs = listerLocal();
  return (kind ? docs.filter((d) => (d.kind ?? "devis") === kind) : docs).sort((a, b) =>
    (b.date_emission + b.id).localeCompare(a.date_emission + a.id)
  );
}

export function getDocument(id: string): DevisArtisan | null {
  migrerLegacy();
  return listerLocal().find((d) => d.id === id) ?? null;
}

export function sauvegarderDocument(doc: DevisArtisan): DevisArtisan {
  const docs = listerLocal();
  const idx = docs.findIndex((d) => d.id === doc.id);
  const next = idx >= 0 ? docs.map((d) => (d.id === doc.id ? doc : d)) : [doc, ...docs];
  persister(next);
  return doc;
}

export function supprimerDocumentArtisan(id: string): DevisArtisan[] {
  persister(listerLocal().filter((d) => d.id !== id));
  localStorage.removeItem(`pmt-historique-${id}`);
  return listerDocuments();
}

export function changerStatut(id: string, statut: DocStatut): DevisArtisan | null {
  const doc = getDocument(id);
  if (!doc) return null;
  const next = { ...doc, statut };
  sauvegarderDocument(next);
  journaliser(id, { action: "statut", detail: `Statut : ${doc.statut} → ${statut}` });
  archiverGed(next);
  return next;
}

/** Archivage GED automatique (statuts notables). */
function archiverGed(doc: DevisArtisan) {
  const typeGed = doc.kind === "bordereau" ? "administratif" : doc.kind;
  archiverDocument({
    nom: `${libelleKind(doc.kind)} ${doc.numero} — ${doc.titre_projet}`,
    type: typeGed as "devis" | "facture" | "avoir" | "administratif",
    statut: doc.statut === "signe" ? "signe" : doc.statut === "envoye" ? "envoye" : "genere",
    client: nomComplet(doc.client) || doc.client_nom || "",
    chantier: doc.titre_projet,
    reference: doc.numero,
  });
}

export function libelleKind(kind: DocKind): string {
  return { devis: "Devis", facture: "Facture", avoir: "Avoir", bordereau: "Bordereau de commande" }[kind];
}

/* ------------------------- Documents de validation ------------------------- */

export function sauvegarderValidationDoc(docId: string, vd: ValidationDoc) {
  try {
    const all = JSON.parse(localStorage.getItem(VALIDATION_KEY) ?? "{}");
    all[docId] = vd;
    localStorage.setItem(VALIDATION_KEY, JSON.stringify(all));
  } catch {
    // non bloquant
  }
}

export function getValidationDoc(docId: string): ValidationDoc | null {
  try {
    return JSON.parse(localStorage.getItem(VALIDATION_KEY) ?? "{}")[docId] ?? null;
  } catch {
    return null;
  }
}

/* --------------------------------- Création --------------------------------- */

export function creerDocumentVierge(kind: DocKind, options: { prive?: boolean } = {}): DevisArtisan {
  const now = new Date();
  const doc: DevisArtisan = {
    id: newId(),
    kind,
    numero: genererNumero(kind),
    titre_projet: kind === "facture" ? "Nouvelle facture" : "Nouveau devis",
    client: null,
    adresse_chantier: null,
    chantier_identique: true,
    date_emission: now.toISOString().split("T")[0],
    statut: "brouillon",
    pieces: [],
    lignes: [],
    remise: 0,
    type_remise: "euros",
    tva_rate_defaut: 20,
    prive: options.prive ?? true,
    paiements: [],
    facture_type: kind === "facture" ? "directe" : null,
  };
  sauvegarderDocument(doc);
  journaliser(doc.id, {
    action: "creation",
    detail: `Création ${libelleKind(kind).toLowerCase()} ${doc.numero}${doc.prive ? " (privé — non distribué)" : ""}`,
  });
  return doc;
}

/** Duplication d'un devis (ex : même prestation pour un autre client). */
export function dupliquerDocument(id: string): DevisArtisan | null {
  const source = getDocument(id);
  if (!source) return null;
  const copie: DevisArtisan = {
    ...source,
    id: newId(),
    numero: genererNumero(source.kind ?? "devis"),
    statut: "brouillon",
    client: null, // à resélectionner pour le nouveau client
    date_emission: new Date().toISOString().split("T")[0],
    paiements: [],
    source_document_id: null,
    lignes: source.lignes.map((l) => ({ ...l, id: `${l.id}-c${Math.random().toString(36).slice(2, 5)}` })),
  };
  sauvegarderDocument(copie);
  journaliser(copie.id, {
    action: "creation",
    detail: `Dupliqué depuis ${source.numero} « ${source.titre_projet} » — sélectionnez le client`,
  });
  return copie;
}

/* ------------------------- Facturation depuis un devis ------------------------- */

export type TypeFacturation = "acompte" | "situation" | "solde";

/**
 * Devis signé → facture. Acompte/situation : un pourcentage du devis, ventilé
 * par taux de TVA (une ligne par taux pour préserver l'exactitude). Solde :
 * reprend les lignes du devis moins les acomptes/situations déjà facturés.
 */
export function creerFactureDepuisDevis(
  devisId: string,
  type: TypeFacturation,
  pourcentage = 100
): DevisArtisan | null {
  const devis = getDocument(devisId);
  if (!devis) return null;
  const totaux = calculerTotaux(devis.lignes, devis.remise, devis.type_remise);

  const facture: DevisArtisan = {
    ...creerDocumentVierge("facture", { prive: devis.prive }),
    titre_projet: devis.titre_projet,
    client: devis.client ?? null,
    adresse_chantier: devis.adresse_chantier ?? null,
    chantier_identique: devis.chantier_identique,
    pieces: devis.pieces,
    tva_rate_defaut: devis.tva_rate_defaut,
    source_document_id: devis.id,
    facture_type: type,
  };

  if (type === "solde") {
    // Solde : lignes du devis + déduction des factures intermédiaires.
    const dejaFacture = listerDocuments("facture")
      .filter((f) => f.source_document_id === devis.id && f.id !== facture.id && f.facture_type !== "solde")
      .flatMap((f) => f.lignes.filter((l) => l.type === "ligne"));
    facture.lignes = [
      ...devis.lignes.map((l) => ({ ...l, id: `${l.id}-f${Math.random().toString(36).slice(2, 5)}` })),
      ...dejaFacture.map((l, i) => ({
        ...l,
        id: `deduction-${i}-${Math.random().toString(36).slice(2, 5)}`,
        designation: `Déduction : ${l.designation}`,
        prix_total: -l.prix_total,
        prix_unitaire: -l.prix_unitaire,
        verrouillee: true,
      })),
    ];
    facture.remise = devis.remise;
    facture.type_remise = devis.type_remise;
  } else {
    // Acompte / situation : une ligne par taux de TVA, % de la base.
    const pct = pourcentage / 100;
    facture.lignes = totaux.tvaParTaux.map((t, i) => {
      const base = round2(
        devis.lignes
          .filter((l) => l.type === "ligne" && (l.tva_rate ?? 20) === t.taux)
          .reduce((s, l) => s + l.prix_total, 0) * pct
      );
      return {
        id: `fact-${i}-${Math.random().toString(36).slice(2, 5)}`,
        type: "ligne" as const,
        designation: `${type === "acompte" ? "Acompte" : "Situation"} de ${pourcentage} % sur devis ${devis.numero} (part TVA ${t.taux} %)`,
        quantite: 1,
        unite: "fft",
        prix_unitaire: base,
        prix_total: base,
        tva_rate: t.taux,
        pieces_concernees: [],
        types_surface: [],
        inclure_fourniture: false,
      };
    });
  }

  sauvegarderDocument(facture);
  journaliser(facture.id, {
    action: "creation",
    detail: `Facture ${type} (${pourcentage} %) créée depuis le devis ${devis.numero}`,
  });
  archiverGed(facture);
  return facture;
}

/** Avoir : clone d'une facture en négatif. */
export function creerAvoirDepuisFacture(factureId: string): DevisArtisan | null {
  const facture = getDocument(factureId);
  if (!facture) return null;
  const avoir: DevisArtisan = {
    ...creerDocumentVierge("avoir", { prive: facture.prive }),
    titre_projet: `Avoir sur ${facture.numero} — ${facture.titre_projet}`,
    client: facture.client ?? null,
    source_document_id: facture.id,
    tva_rate_defaut: facture.tva_rate_defaut,
    lignes: facture.lignes.map((l, i) => ({
      ...l,
      id: `avoir-${i}-${Math.random().toString(36).slice(2, 5)}`,
      prix_unitaire: -l.prix_unitaire,
      prix_total: -l.prix_total,
    })),
  };
  sauvegarderDocument(avoir);
  journaliser(avoir.id, { action: "creation", detail: `Avoir créé depuis la facture ${facture.numero}` });
  archiverGed(avoir);
  return avoir;
}

/* ------------------------- Bordereau de commande ------------------------- */

/**
 * Devis accepté → bordereau de commande fournisseur : reprend les fournitures
 * des lignes (libellé, quantité fourniture, prix d'achat unitaire).
 */
export function creerBordereauDepuisDevis(devisId: string): DevisArtisan | null {
  const devis = getDocument(devisId);
  if (!devis) return null;
  const fournitures = devis.lignes.filter(
    (l) => l.type === "ligne" && l.inclure_fourniture && (l.prix_fourniture ?? 0) > 0
  );
  const bordereau: DevisArtisan = {
    ...creerDocumentVierge("bordereau", { prive: true }),
    titre_projet: `Commande fournitures — ${devis.titre_projet}`,
    client: devis.client ?? null,
    adresse_chantier: devis.adresse_chantier ?? null,
    source_document_id: devis.id,
    pieces: devis.pieces,
    lignes: fournitures.map((l, i) => ({
      ...l,
      id: `bc-${i}-${Math.random().toString(36).slice(2, 5)}`,
      designation: l.fourniture_label || `Fourniture — ${l.designation}`,
      description: l.designation,
      prix_unitaire: l.prix_fourniture ?? 0,
      prix_total: round2((l.prix_fourniture ?? 0) * l.quantite),
      tva_rate: 20,
      inclure_fourniture: false,
    })),
  };
  sauvegarderDocument(bordereau);
  journaliser(bordereau.id, {
    action: "creation",
    detail: `Bordereau de commande créé depuis le devis accepté ${devis.numero} (${fournitures.length} fourniture(s))`,
  });
  archiverGed(bordereau);
  return bordereau;
}

/* --------------------------------- Paiements --------------------------------- */

export function ajouterPaiement(factureId: string, paiement: Omit<Paiement, "id">): DevisArtisan | null {
  const facture = getDocument(factureId);
  if (!facture) return null;
  const complet: Paiement = { ...paiement, id: `pay-${Date.now().toString(36)}` };
  const next = { ...facture, paiements: [...(facture.paiements ?? []), complet] };
  sauvegarderDocument(next);
  journaliser(factureId, {
    action: "paiement",
    detail: `Paiement enregistré : ${paiement.montant.toFixed(2)} € (${paiement.mode})${paiement.note ? ` — ${paiement.note}` : ""}`,
  });
  return next;
}

export function supprimerPaiement(factureId: string, paiementId: string): DevisArtisan | null {
  const facture = getDocument(factureId);
  if (!facture) return null;
  const next = { ...facture, paiements: (facture.paiements ?? []).filter((p) => p.id !== paiementId) };
  sauvegarderDocument(next);
  return next;
}

export function totalPaye(doc: DevisArtisan): number {
  return round2((doc.paiements ?? []).reduce((s, p) => s + p.montant, 0));
}
