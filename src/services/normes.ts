/**
 * Normes de la Matrice Capibat exploitées par le moteur / les agents :
 *  - normes électriques par type de pièce (prises min, 16/20/32 A, RJ45, spots, circuit dédié)
 *  - normes chauffage (puissance = volume × coefficient) + niveau VMC
 *  - coefficient de complexité par type de pièce (Type de pièces)
 *
 * Résolution tolérante : les libellés des normes sont plus fins que les types
 * de pièces (salle-de-bain-principale ↔ salle-de-bain, chambre-enfant-1 ↔ chambre).
 */
import normesElecJson from "@/data/normes-electriques.json";
import normesChauffageJson from "@/data/normes-chauffage.json";
import { roomTypes } from "@/services/catalogue";

export interface NormeElec {
  roomTypeId: string;
  label: string;
  circuitDedie: boolean;
  prisesMin: number;
  circuitLumiereA: number | null;
  prisesClassiquesA: number | null;
  prise16: number;
  prise20: number;
  prise32: number;
  rj45: number;
  spotsParM2: number;
  luminaires: string | null;
  observations: string | null;
}

export interface NormeChauffage {
  roomTypeId: string;
  label: string;
  baseCalcul: string | null;
  surfaceRef: number | null;
  puissanceElecKwRef: number | null;
  coeffElec: number | null;
  puissanceGazKwRef: number | null;
  coeffGaz: number | null;
  vmc: "obligatoire" | "recommandee" | "aucune";
}

const normesElec = normesElecJson as unknown as NormeElec[];
const normesChauffage = normesChauffageJson as unknown as NormeChauffage[];

/** Résolution tolérante d'une norme pour un type de pièce. */
function resolve<T extends { roomTypeId: string }>(list: T[], roomTypeId: string): T | undefined {
  return (
    list.find((n) => n.roomTypeId === roomTypeId) ?? // exact
    list.find((n) => n.roomTypeId.startsWith(`${roomTypeId}-`)) ?? // salle-de-bain-principale
    list.find((n) => roomTypeId.startsWith(n.roomTypeId)) // repli préfixe inverse
  );
}

export function normeElec(roomTypeId: string): NormeElec | undefined {
  return resolve(normesElec, roomTypeId);
}
export function normeChauffage(roomTypeId: string): NormeChauffage | undefined {
  return resolve(normesChauffage, roomTypeId);
}

/** Coefficient de complexité de la pièce (Type de pièces), défaut 1. */
export function coefficientPiece(roomTypeId: string): number {
  return roomTypes.find((r) => r.id === roomTypeId)?.coefficient ?? 1;
}

/** Atmosphère (humide/sèche) — utile pour VMC/étanchéité. */
export function atmospherePiece(roomTypeId: string): "humide" | "seche" {
  return (roomTypes.find((r) => r.id === roomTypeId)?.atmosphere as "humide" | "seche") ?? "seche";
}

/* ------------------------------ Calculs normés ------------------------------ */

/** Nombre de prises requis (min norme, relevé à 8 au-delà de 28 m²). */
export function prisesRequises(roomTypeId: string, surfaceSol: number): number {
  const n = normeElec(roomTypeId);
  if (!n) return 0;
  const base = n.prisesMin;
  return surfaceSol > 28 ? Math.max(base, 8) : base;
}

/** Nombre de points lumineux (spots) selon « 1 spot / X m² ». */
export function spotsRequis(roomTypeId: string, surfaceSol: number): number {
  const n = normeElec(roomTypeId);
  if (!n || !n.spotsParM2) return 0;
  return Math.max(1, Math.ceil(surfaceSol / n.spotsParM2));
}

/** Puissance de chauffage (kW) = volume × coefficient (élec ou gaz). */
export function puissanceChauffageKw(roomTypeId: string, volume: number, energie: "elec" | "gaz" = "elec"): number | null {
  const n = normeChauffage(roomTypeId);
  if (!n) return null;
  const coeff = energie === "gaz" ? n.coeffGaz : n.coeffElec;
  if (!coeff) return null;
  return Math.round((volume * coeff) / 1000 * 100) / 100; // W → kW
}

export function vmcNiveau(roomTypeId: string): "obligatoire" | "recommandee" | "aucune" {
  return normeChauffage(roomTypeId)?.vmc ?? "aucune";
}
