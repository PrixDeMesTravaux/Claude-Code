/**
 * Bibliothèque PUBLIQUE des ouvrages (tous métiers) — sert UNIQUEMENT à
 * l'estimation publique : le client peut rechercher et ajouter manuellement un
 * ouvrage à l'étape 4. Vue épurée : ni coût MO, ni temps de pose, ni coefficients.
 *
 * Équivaut à la table trade_works_library (dénormalisée pour la recherche).
 */
import { ouvrages } from "@/services/catalogue";
import { UNIT_LABELS } from "@/lib/utils";

export interface PublicOuvrage {
  id: string;
  metier: string;
  metierLabel: string;
  phase: string | null;
  /** Ordre d'exécution dans la phase. */
  ordre: number;
  categorie: string | null;
  designation: string;
  descriptionSimple: string;
  unite: string;
  /** Prix indicatif HT (affiché en estimation publique). */
  prixIndicatifHt: number | null;
}

const METIER_LABELS: Record<string, string> = {
  peinture: "Peinture",
  platrerie_isolation: "Plâtrerie / Isolation",
  electricite: "Électricité",
  plomberie: "Plomberie",
  revetement_sols_murs: "Revêtement des sols et murs",
  chaufferie_aeration: "Chaufferie / Aération",
};

const norm = (s: string) => (s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

export const bibliothequePublique: PublicOuvrage[] = ouvrages.map((o) => ({
  id: o.id,
  metier: o.metier,
  metierLabel: METIER_LABELS[o.metier] ?? o.metier,
  phase: o.phase,
  ordre: o.ordre ?? 0,
  categorie: o.categorie,
  designation: o.designation ?? "Ouvrage",
  descriptionSimple: (o.description ?? o.designation ?? "").slice(0, 140),
  unite: UNIT_LABELS[o.unite_calcul] ?? o.unite_calcul,
  prixIndicatifHt: o.prix_unitaire_ht,
}));

/** Recherche multi-champs, filtrable par métier. Renvoie au plus `limit` items. */
export function rechercherOuvrages(term: string, metier?: string, limit = 40): PublicOuvrage[] {
  const q = norm(term);
  const mots = q.split(/\s+/).filter(Boolean);
  return bibliothequePublique
    .filter((o) => (!metier || o.metier === metier))
    .filter((o) => {
      if (mots.length === 0) return true;
      const corpus = norm(`${o.designation} ${o.categorie} ${o.metierLabel} ${o.phase}`);
      return mots.every((m) => corpus.includes(m));
    })
    .slice(0, limit);
}

export function getPublicOuvrage(id: string): PublicOuvrage | undefined {
  return bibliothequePublique.find((o) => o.id === id);
}
