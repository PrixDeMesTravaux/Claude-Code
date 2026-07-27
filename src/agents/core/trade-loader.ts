/**
 * Chargement PARESSEUX d'un fichier métier : un agent métier ne charge QUE
 * son fichier (≈20-42 ouvrages) au lieu des 194. Chaque entrée de `importers`
 * est un import dynamique → le bundler met chaque métier dans son propre chunk,
 * chargé à la demande. Ajouter un métier = 1 ligne ici + le fichier de données.
 */
import type { Metier, TradeFile } from "./types";

const importers: Record<string, () => Promise<{ default: TradeFile } | TradeFile>> = {
  peinture: () => import("@/data/trades/peinture.json"),
  platrerie_isolation: () => import("@/data/trades/platrerie_isolation.json"),
  electricite: () => import("@/data/trades/electricite.json"),
  plomberie: () => import("@/data/trades/plomberie.json"),
  revetement_sols_murs: () => import("@/data/trades/revetement_sols_murs.json"),
  chaufferie_aeration: () => import("@/data/trades/chaufferie_aeration.json"),
};

const cache = new Map<Metier, TradeFile>();

export async function loadTrade(metier: Metier): Promise<TradeFile> {
  const cached = cache.get(metier);
  if (cached) return cached;
  const importer = importers[metier];
  if (!importer) throw new Error(`Fichier métier inconnu : ${metier}`);
  const mod = await importer();
  const file = ("default" in mod ? mod.default : mod) as TradeFile;
  cache.set(metier, file);
  return file;
}

export function knownTrades(): Metier[] {
  return Object.keys(importers);
}
