/**
 * Ajustements manuels des prix d'un devis artisan — avec garantie mathématique.
 *
 * Trois niveaux d'ajustement :
 *  1. ligne par ligne (déjà géré par l'éditeur : quantité / PU)
 *  2. ajustement global : pourcentage, montant en €, ou montant HT cible
 *  3. répartition automatique de l'écart sur les lignes AUTORISÉES
 *     (chaque ligne peut être verrouillée pour être exclue de la répartition)
 *
 * Garantie mathématique :
 *  - les montants de référence sont les prix_total de ligne, arrondis au
 *    centime ; le total HT du document est la somme EXACTE de ces montants
 *  - la répartition d'un écart utilise la méthode des plus forts restes :
 *    après arrondi de chaque ligne, les centimes résiduels sont distribués
 *    un à un aux lignes au plus fort reste, si bien que
 *    somme(lignes affichées) === montant cible, au centime près, toujours
 *  - la TVA est calculée taux par taux sur ces montants arrondis, le TTC est
 *    HT + TVA : verifierCoherence() le prouve et l'éditeur l'affiche.
 */
import type { LigneDevisArtisan, TotauxDevis } from "@/types/artisan";
import { calculerTotaux } from "./artisan";

const round2 = (n: number) => Math.round(n * 100) / 100;
/** Conversion en centimes entiers — l'arithmétique de répartition est entière. */
const toCents = (n: number) => Math.round(n * 100);

export type ModeAjustement = "pourcentage" | "euros" | "cible_ht";

export interface ResultatAjustement {
  lignes: LigneDevisArtisan[];
  /** Total HT des lignes avant ajustement. */
  totalAvant: number;
  /** Total HT cible demandé. */
  cible: number;
  /** Écart réparti (cible − avant). */
  ecartReparti: number;
  /** Écart resté non réparti (≠ 0 uniquement si aucune ligne autorisée). */
  ecartResiduel: number;
  /** Nombre de lignes ayant absorbé l'écart. */
  lignesAjustees: number;
}

/** Une ligne participe à la répartition si c'est une ligne chiffrée non verrouillée. */
export function estAjustable(ligne: LigneDevisArtisan): boolean {
  return ligne.type === "ligne" && !ligne.verrouillee && (ligne.prix_total ?? 0) > 0;
}

/** Convertit le paramètre d'ajustement en montant HT cible. */
export function cibleDepuisMode(totalAvant: number, mode: ModeAjustement, valeur: number): number {
  switch (mode) {
    case "pourcentage":
      return round2(totalAvant * (1 + valeur / 100));
    case "euros":
      return round2(totalAvant + valeur);
    case "cible_ht":
      return round2(valeur);
  }
}

/**
 * Répartit l'écart entre le total actuel et le montant HT cible sur les
 * lignes autorisées, au prorata de leur montant, avec réconciliation des
 * arrondis (plus forts restes) : la somme des lignes vaut EXACTEMENT la cible.
 *
 * Le prix unitaire de chaque ligne ajustée est recalculé (prix_total /
 * quantité, 4 décimales) pour rester cohérent avec la quantité affichée.
 */
export function repartirAjustement(
  lignes: LigneDevisArtisan[],
  cibleHT: number,
  options: { marquerAjuste?: boolean } = {}
): ResultatAjustement {
  const chiffrees = lignes.filter((l) => l.type === "ligne");
  const totalAvant = round2(chiffrees.reduce((s, l) => s + (l.prix_total || 0), 0));
  const cible = round2(cibleHT);
  const ecart = round2(cible - totalAvant);

  const ajustables = lignes.filter(estAjustable);
  if (ecart === 0 || ajustables.length === 0) {
    return {
      lignes,
      totalAvant,
      cible,
      ecartReparti: 0,
      ecartResiduel: ecart,
      lignesAjustees: 0,
    };
  }

  const baseAjustable = ajustables.reduce((s, l) => s + l.prix_total, 0);
  const baseVerrouillee = totalAvant - round2(baseAjustable);
  // Les lignes verrouillées sont intouchées : la cible des lignes ajustables
  // est la cible globale moins la part verrouillée.
  const cibleAjustableCents = toCents(cible) - toCents(baseVerrouillee);

  // 1. Quote-part exacte de chaque ligne (en centimes, fractionnaires)
  const parts = ajustables.map((l) => ({
    id: l.id,
    exact: (l.prix_total / baseAjustable) * cibleAjustableCents,
  }));
  // 2. Arrondi à l'entier inférieur + distribution des restes (plus forts restes)
  const floors = parts.map((p) => ({ ...p, cents: Math.floor(p.exact), reste: p.exact - Math.floor(p.exact) }));
  let resteADistribuer = cibleAjustableCents - floors.reduce((s, p) => s + p.cents, 0);
  const ordreRestes = [...floors].sort((a, b) => b.reste - a.reste);
  for (const p of ordreRestes) {
    if (resteADistribuer <= 0) break;
    p.cents += 1;
    resteADistribuer -= 1;
  }
  const centsById = new Map(floors.map((p) => [p.id, p.cents]));

  const nouvelles = lignes.map((l) => {
    if (!estAjustable(l)) return l;
    const cents = centsById.get(l.id)!;
    const prix_total = cents / 100;
    const quantite = l.quantite || 1;
    // PU à 4 décimales : l'affichage reste cohérent (PU × qté ≈ total) et le
    // total de ligne — autoritaire pour le document — est exact au centime.
    const prix_unitaire = Math.round((prix_total / quantite) * 10000) / 10000;
    return {
      ...l,
      prix_total,
      prix_unitaire,
      ...(options.marquerAjuste !== false ? { ajustee: true } : {}),
    };
  });

  const totalApres = round2(
    nouvelles.filter((l) => l.type === "ligne").reduce((s, l) => s + (l.prix_total || 0), 0)
  );

  return {
    lignes: nouvelles,
    totalAvant,
    cible,
    ecartReparti: round2(totalApres - totalAvant),
    ecartResiduel: round2(cible - totalApres), // garanti 0 par construction
    lignesAjustees: ajustables.length,
  };
}

/**
 * Vérification de cohérence (garantie affichée) :
 *  - total HT === somme exacte des prix_total de ligne arrondis
 *  - TVA === somme des TVA par taux calculées sur ces montants
 *  - TTC === HT + TVA
 */
export interface VerificationCoherence {
  ok: boolean;
  totalLignes: number;
  totaux: TotauxDevis;
  ecarts: string[];
}

export function verifierCoherence(
  lignes: LigneDevisArtisan[],
  remise: number,
  typeRemise: "euros" | "pourcentage"
): VerificationCoherence {
  const totaux = calculerTotaux(lignes, remise, typeRemise);
  const totalLignes = round2(
    lignes.filter((l) => l.type === "ligne").reduce((s, l) => s + (l.prix_total || 0), 0)
  );
  const ecarts: string[] = [];

  const htAttendu = round2(totalLignes - totaux.montantRemise);
  if (Math.abs(htAttendu - totaux.totalHT) > 0.005) {
    ecarts.push(`HT : somme des lignes − remise = ${htAttendu} ≠ total ${totaux.totalHT}`);
  }
  const tvaSomme = round2(totaux.tvaParTaux.reduce((s, t) => s + t.montant, 0));
  if (Math.abs(tvaSomme - totaux.montantTVA) > 0.005) {
    ecarts.push(`TVA : somme par taux ${tvaSomme} ≠ total ${totaux.montantTVA}`);
  }
  if (Math.abs(round2(totaux.totalHT + totaux.montantTVA) - totaux.totalTTC) > 0.005) {
    ecarts.push(`TTC ≠ HT + TVA`);
  }
  return { ok: ecarts.length === 0, totalLignes, totaux, ecarts };
}
