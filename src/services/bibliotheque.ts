"use client";

/**
 * Bibliothèque artisan = base de prix plateforme (194 ouvrages, lecture seule)
 * + ouvrages personnels de l'artisan (CRUD).
 *
 * Mode démo : ouvrages personnels en localStorage. Production : table
 * erp_items (même structure de calcul, RLS privée artisan).
 */
import { ouvrages as baseOuvrages, scenarios } from "@/services/catalogue";
import type { Ouvrage } from "@/types";

const STORAGE_KEY = "pmt-bibliotheque-artisan";

export const SOURCE_ARTISAN = "bibliotheque_artisan";

export function getArticlesPersonnels(): Ouvrage[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
  } catch {
    return [];
  }
}

export function getBibliotheque(): Ouvrage[] {
  return [...getArticlesPersonnels(), ...baseOuvrages];
}

export function saveArticlePersonnel(article: Ouvrage): Ouvrage[] {
  const list = getArticlesPersonnels();
  const idx = list.findIndex((a) => a.id === article.id);
  const next = idx >= 0 ? list.map((a) => (a.id === article.id ? article : a)) : [article, ...list];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}

export function deleteArticlePersonnel(id: string): Ouvrage[] {
  const next = getArticlesPersonnels().filter((a) => a.id !== id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}

export function isArticlePersonnel(o: Ouvrage): boolean {
  return o.source === SOURCE_ARTISAN;
}

/**
 * Retrouve un ouvrage par id dans la base consolidée, les articles personnels
 * ou les items de scénarios (les lignes du devis plateforme référencent l'un
 * des trois selon leur origine).
 */
export function findOuvrageById(id: string): Ouvrage | undefined {
  const perso = getArticlesPersonnels().find((o) => o.id === id);
  if (perso) return perso;
  const base = baseOuvrages.find((o) => o.id === id);
  if (base) return base;
  for (const s of scenarios) {
    const item = s.items.find((i) => i.id === id || i.ouvrage_ref === id);
    if (item) return item;
  }
  return undefined;
}

/** Recherche multi-champs (v1 BibliothequeView). */
export function filtrerOuvrages(list: Ouvrage[], term: string): Ouvrage[] {
  const q = term.trim().toLowerCase();
  if (!q) return list;
  return list.filter(
    (o) =>
      o.designation?.toLowerCase().includes(q) ||
      o.metier?.toLowerCase().includes(q) ||
      o.categorie?.toLowerCase().includes(q) ||
      o.description?.toLowerCase().includes(q) ||
      o.phase?.toLowerCase().includes(q)
  );
}

/** Groupe par métier (v1) — articles personnels en tête de leur métier. */
export function grouperParMetier(list: Ouvrage[]): [string, Ouvrage[]][] {
  const map = new Map<string, Ouvrage[]>();
  for (const o of list) {
    const key = o.metier || "autre";
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(o);
  }
  return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}
