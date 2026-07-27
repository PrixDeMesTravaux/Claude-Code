/**
 * Référence de marché pour les prix d'ouvrages.
 *
 * Hors-ligne, la référence = MÉDIANE du catalogue par (métier, unité) — proxy
 * de marché déterministe et sans token. L'analyse de marché en temps réel
 * (places de marché, séries de prix) se branchera ici via web/API (clé serveur)
 * sans changer l'interface : `marketStatus()` restera le point d'entrée.
 *
 * Sert à deux choses dans le métreur :
 *  - tri-break du dédoublonnage fonctionnel (garder l'ouvrage le plus proche du marché) ;
 *  - flag des lignes dont le prix s'écarte trop du marché (→ précision, pas d'invention).
 */
import { ouvrages } from "@/services/catalogue";

const LOW = 0.4; // < 40 % de la médiane = anormalement bas
const HIGH = 2.5; // > 250 % de la médiane = anormalement haut

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// Médiane des prix unitaires HT par (métier|unité).
const medians = new Map<string, number>();
{
  const buckets = new Map<string, number[]>();
  for (const o of ouvrages) {
    if (o.prix_unitaire_ht == null || o.prix_unitaire_ht <= 0) continue;
    const key = `${o.metier}|${o.unite_calcul}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key)!.push(o.prix_unitaire_ht);
  }
  for (const [key, vals] of buckets) medians.set(key, median(vals));
}

export function marketMedian(metier: string, unite: string): number | null {
  return medians.get(`${metier}|${unite}`) ?? null;
}

export type MarketStatus = "ok" | "haut" | "bas" | "inconnu";

/** Position d'un prix par rapport au marché de référence. */
export function marketStatus(metier: string, unite: string, prixHt: number): MarketStatus {
  const med = marketMedian(metier, unite);
  if (!med || prixHt <= 0) return "inconnu";
  const ratio = prixHt / med;
  if (ratio > HIGH) return "haut";
  if (ratio < LOW) return "bas";
  return "ok";
}

/** Distance au marché (pour choisir l'ouvrage le plus représentatif). */
export function marketDistance(metier: string, unite: string, prixHt: number): number {
  const med = marketMedian(metier, unite);
  if (!med) return Number.POSITIVE_INFINITY;
  return Math.abs(prixHt - med);
}
