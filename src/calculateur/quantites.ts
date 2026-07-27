/**
 * Résolution des quantités — RG-CALC-01.
 *
 * La quantité de POSE est dérivée de `donnees_calcul`, la quantité de
 * FOURNITURE de `unite_calcul_fourniture`. Les deux peuvent avoir des bases
 * différentes pour un même ouvrage.
 *
 *  - "surface murs / surface sol / périmètre…" : somme de la grandeur sur les pièces concernées
 *  - "n par pièce" : n × nombre de pièces concernées
 *  - "1 par projet" : 1, quel que soit le nombre de pièces
 *  - "manuel" : hypothèse proposée + validation manuelle obligatoire (RG-CALC-00)
 */
import type { QuantityRule, RoomMetrics } from "@/types";

export interface QuantityResolution {
  quantity: number;
  /** true si la quantité est une hypothèse à valider manuellement. */
  manual: boolean;
  reasons: string[];
  /** Libellé lisible de la base utilisée (traçabilité devis / doc interne). */
  basisLabel: string;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

const sum = (metrics: RoomMetrics[], pick: (m: RoomMetrics) => number) =>
  metrics.reduce((acc, m) => acc + pick(m), 0);

/**
 * Hypothèses par défaut pour les bases "manuel" — l'agent propose, l'humain valide.
 * Volontairement prudentes : jamais 0 pour ne pas masquer la ligne, jamais
 * surévaluées pour ne pas gonfler le devis.
 */
const MANUAL_DEFAULT_QTY = 1;
const STEPS_PER_FLIGHT = 13; // hypothèse : volée d'escalier standard
const HOURS_PER_DAY = 7;

/**
 * Désambiguïsation des bases « et/ou » (RG-CALC-01b).
 *
 * Les fichiers métiers portent des bases composées (`surface_sol_murs`,
 * `surface_murs_plafond`) pour des ouvrages dont la DÉSIGNATION précise le
 * support : « Pose de carrelage au sol » ne doit compter que la surface sol
 * (18 m², pas 18 + murs = 75 m²), « Pose de lambris / boiseries murales »
 * que les murs, « vernis de sol » que le sol.
 *  - un seul support cité dans la désignation → base de ce support ;
 *  - réellement ambigu (ex : « Arrachage du revêtement existant »,
 *    « Ponçage général des supports ») → somme par défaut, avec précision
 *    demandée par le métreur.
 */
export function disambiguateSolMurs(rule: QuantityRule, designation: string | null | undefined): QuantityRule {
  if (rule.base !== "surface_sol_murs" && rule.base !== "surface_murs_plafond") return rule;
  const d = (designation ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const sol = /\bsols?\b/.test(d);
  const murs = /mural|murale|murs?\b|faience|lambris/.test(d);
  const plafond = /plafond/.test(d);
  const to = (base: QuantityRule["base"], label: string): QuantityRule =>
    ({ ...rule, base, raw: `${label} (support déduit de la désignation)` });

  if (rule.base === "surface_sol_murs") {
    if (sol && !murs) return to("surface_sol", "surface sol");
    if (murs && !sol) return to("surface_murs", "surface murs");
    return rule;
  }
  // surface_murs_plafond
  if (murs && !plafond && !sol) return to("surface_murs", "surface murs");
  if (plafond && !murs && !sol) return to("surface_plafond", "surface plafond");
  if (sol && !murs && !plafond) return to("surface_sol", "surface sol"); // ex : vernis de sol mal classé
  return rule;
}

export function resolveQuantity(
  rule: QuantityRule,
  roomMetrics: RoomMetrics[],
  opts: { estimatedDays?: number } = {}
): QuantityResolution {
  const reasons: string[] = [];
  const n = roomMetrics.length;
  let quantity: number;
  let manual = rule.manual;
  let basisLabel = rule.raw ?? rule.base;

  switch (rule.base) {
    case "par_piece":
      // « n par pièce » : n unités MINIMUM par pièce sélectionnée.
      quantity = rule.multiplier * n;
      basisLabel =
        rule.multiplier > 1
          ? `${rule.multiplier} par pièce (minimum) × ${n} pièce(s)`
          : `1 par pièce × ${n} pièce(s)`;
      break;
    case "par_projet":
      quantity = rule.multiplier;
      basisLabel = "1 par projet";
      break;
    case "surface_murs":
      quantity = sum(roomMetrics, (m) => m.surface_walls) * rule.multiplier;
      basisLabel = "surface murs nette des pièces concernées";
      break;
    case "surface_sol":
      quantity = sum(roomMetrics, (m) => m.surface_floor) * rule.multiplier;
      basisLabel =
        rule.multiplier === 1
          ? "surface sol des pièces concernées"
          : `surface sol × ${rule.multiplier}`;
      break;
    case "surface_plafond":
      quantity = sum(roomMetrics, (m) => m.surface_ceiling) * rule.multiplier;
      basisLabel = "surface plafond des pièces concernées";
      break;
    case "surface_murs_plafond":
      quantity =
        sum(roomMetrics, (m) => m.surface_walls + m.surface_ceiling) * rule.multiplier;
      basisLabel = "surface murs + plafonds des pièces concernées";
      break;
    case "surface_sol_murs":
      // « et/ou » : les deux surfaces par défaut ; le choix reste ajustable
      // dans l'éditeur via les types de surface (sol / murs).
      quantity =
        sum(roomMetrics, (m) => m.surface_floor + m.surface_walls) * rule.multiplier;
      basisLabel = "surface sol + murs (par défaut — ajustable)";
      break;
    case "perimetre":
      quantity = sum(roomMetrics, (m) => m.perimeter) * rule.multiplier;
      basisLabel = "périmètre des pièces concernées";
      break;
    case "hauteur":
      quantity = sum(roomMetrics, (m) => m.height) * rule.multiplier;
      basisLabel = "hauteur des pièces concernées";
      break;
    case "marche":
      quantity = STEPS_PER_FLIGHT * rule.multiplier;
      manual = true;
      reasons.push(
        `Nombre de marches non renseigné : hypothèse de ${STEPS_PER_FLIGHT} marches (volée standard) — à valider.`
      );
      basisLabel = "nombre de marches (hypothèse)";
      break;
    case "temps_estime":
      // Quantité = durée estimée du chantier (jours). Le montant de pose est
      // calculé par le moteur : temps_pose × durée × prix_ht_unitaire.
      quantity = (opts.estimatedDays ?? 1) * rule.multiplier;
      manual = true;
      reasons.push(
        "Base « temps estimé des travaux » : durée déduite des temps de pose — contrôle artisan recommandé."
      );
      basisLabel = "durée estimée du chantier (jours)";
      break;
    case "manuel":
    default:
      quantity = MANUAL_DEFAULT_QTY * rule.multiplier;
      manual = true;
      reasons.push(
        "Donnée de calcul « manuel » : hypothèse de quantité 1 — validation manuelle obligatoire (RG-CALC-00)."
      );
      basisLabel = "manuel (hypothèse : 1)";
      break;
  }

  return { quantity: round2(quantity), manual, reasons, basisLabel };
}

/** Conversion heures → jours ouvrés (pour les bases fft/j et la durée chantier). */
export function hoursToDays(hours: number): number {
  return Math.ceil((hours / HOURS_PER_DAY) * 10) / 10;
}

export const QUANTITY_CONSTANTS = { MANUAL_DEFAULT_QTY, STEPS_PER_FLIGHT, HOURS_PER_DAY };
