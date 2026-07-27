"use client";

/**
 * Gestion documentaire artisan (GED) : devis, factures, avoirs, plans, photos
 * et documents administratifs.
 *
 *  - tout document GÉNÉRÉ par la plateforme est archivé automatiquement
 *  - les fichiers déposés (drag & drop) sont classés par type
 *  - moteur de recherche + filtres : client, chantier, date, statut, type
 *
 * Mode démo : métadonnées en localStorage (aperçu data-URL pour les petites
 * images). Production : Supabase Storage (bucket privé) + table documents
 * indexée (tsvector pour la recherche plein texte), RLS par artisan.
 */

export type TypeDocument = "devis" | "facture" | "avoir" | "plan" | "photo" | "administratif";
export type StatutDocument =
  | "brouillon"
  | "genere"
  | "diffuse"
  | "envoye"
  | "signe"
  | "archive"
  | "importe";

export interface DocumentArchive {
  id: string;
  nom: string;
  type: TypeDocument;
  statut: StatutDocument;
  client: string;
  chantier: string;
  date: string;
  /** généré par la plateforme | importé par l'artisan */
  source: "genere" | "importe";
  tailleOctets?: number;
  /** Aperçu (data-URL) pour les petites images importées. */
  apercu?: string;
  /** Référence applicative (numéro de devis, id de demande…). */
  reference?: string;
}

const KEY = "pmt-documents-artisan";
const MAX_APERCU_OCTETS = 1_500_000;

export function chargerDocuments(): DocumentArchive[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}

function persister(docs: DocumentArchive[]) {
  localStorage.setItem(KEY, JSON.stringify(docs.slice(0, 400)));
}

/** Archive un document généré (déduplication par référence + statut). */
export function archiverDocument(
  doc: Omit<DocumentArchive, "id" | "date" | "source"> & { date?: string }
): DocumentArchive[] {
  const docs = chargerDocuments();
  const existant = docs.find(
    (d) => d.reference && d.reference === doc.reference && d.type === doc.type
  );
  if (existant) {
    // Le document existe déjà : on met à jour le statut et la date.
    existant.statut = doc.statut;
    existant.date = doc.date ?? new Date().toISOString();
    existant.nom = doc.nom;
    persister(docs);
    return docs;
  }
  const next: DocumentArchive[] = [
    {
      ...doc,
      id: `doc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      date: doc.date ?? new Date().toISOString(),
      source: "genere",
    },
    ...docs,
  ];
  persister(next);
  return next;
}

/** Détection du type d'après l'extension / le type MIME (dépôt drag & drop). */
export function detecterType(file: File): TypeDocument {
  const nom = file.name.toLowerCase();
  if (file.type.startsWith("image/")) return "photo";
  if (/facture|invoice/.test(nom)) return "facture";
  if (/avoir|credit/.test(nom)) return "avoir";
  if (/devis|quote/.test(nom)) return "devis";
  if (/plan|dwg|dxf/.test(nom) || nom.endsWith(".dwg") || nom.endsWith(".dxf")) return "plan";
  return "administratif";
}

/** Importe des fichiers déposés ; les petites images gardent un aperçu. */
export async function importerFichiers(
  files: File[],
  meta: { client?: string; chantier?: string } = {}
): Promise<DocumentArchive[]> {
  const docs = chargerDocuments();
  const nouveaux: DocumentArchive[] = [];
  for (const file of files) {
    let apercu: string | undefined;
    if (file.type.startsWith("image/") && file.size <= MAX_APERCU_OCTETS) {
      apercu = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => resolve("");
        reader.readAsDataURL(file);
      });
    }
    nouveaux.push({
      id: `doc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      nom: file.name,
      type: detecterType(file),
      statut: "importe",
      client: meta.client ?? "",
      chantier: meta.chantier ?? "",
      date: new Date().toISOString(),
      source: "importe",
      tailleOctets: file.size,
      apercu: apercu || undefined,
    });
  }
  const next = [...nouveaux, ...docs];
  persister(next);
  return next;
}

export function supprimerDocument(id: string): DocumentArchive[] {
  const next = chargerDocuments().filter((d) => d.id !== id);
  persister(next);
  return next;
}

export function mettreAJourDocument(id: string, patch: Partial<DocumentArchive>): DocumentArchive[] {
  const next = chargerDocuments().map((d) => (d.id === id ? { ...d, ...patch } : d));
  persister(next);
  return next;
}

/* ------------------------------ Recherche & filtres ------------------------------ */

export interface FiltresDocuments {
  recherche?: string;
  type?: TypeDocument | "";
  statut?: StatutDocument | "";
  client?: string;
  chantier?: string;
  dateDebut?: string;
  dateFin?: string;
}

export function filtrerDocuments(docs: DocumentArchive[], f: FiltresDocuments): DocumentArchive[] {
  const q = (f.recherche ?? "").trim().toLowerCase();
  return docs
    .filter((d) => {
      if (f.type && d.type !== f.type) return false;
      if (f.statut && d.statut !== f.statut) return false;
      if (f.client && !d.client.toLowerCase().includes(f.client.toLowerCase())) return false;
      if (f.chantier && !d.chantier.toLowerCase().includes(f.chantier.toLowerCase())) return false;
      if (f.dateDebut && d.date < f.dateDebut) return false;
      if (f.dateFin && d.date > `${f.dateFin}T23:59:59`) return false;
      if (q) {
        const corpus = `${d.nom} ${d.client} ${d.chantier} ${d.reference ?? ""} ${d.type} ${d.statut}`.toLowerCase();
        if (!q.split(/\s+/).every((mot) => corpus.includes(mot))) return false;
      }
      return true;
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

export const LIBELLES_TYPES: Record<TypeDocument, string> = {
  devis: "Devis",
  facture: "Facture",
  avoir: "Avoir",
  plan: "Plan",
  photo: "Photo",
  administratif: "Administratif",
};

export const LIBELLES_STATUTS: Record<StatutDocument, string> = {
  brouillon: "Brouillon",
  genere: "Généré",
  diffuse: "Diffusé",
  envoye: "Envoyé",
  signe: "Signé",
  archive: "Archivé",
  importe: "Importé",
};
