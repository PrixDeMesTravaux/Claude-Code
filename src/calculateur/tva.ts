/**
 * Moteur de TVA — RG-TVA-01 (CDC §7.5).
 *
 * Table de décision paramétrable (destinée à être éditée côté admin / Supabase
 * `vat_rules`). Le taux appliqué et la règle déclenchée sont historisés sur
 * chaque devis (traçabilité d'audit).
 *
 *   Particulier + rénovation + logement > 2 ans          → 10 %
 *   Particulier + rénovation + amélioration énergétique  → 5,5 % (option paramétrable)
 *   Particulier + rénovation + logement ≤ 2 ans          → 20 %
 *   Construction (neuf) / extension                      → 20 %
 *   Entreprise / collectivité (toute nature)             → 20 %
 */
import type { ClientProfile, VatResolution, VatRule, WorkNature } from "@/types";

export const DEFAULT_VAT_RULES: VatRule[] = [
  {
    id: "tva-055-energie",
    profile: "particulier",
    nature: "renovation",
    condition: "energy_improvement",
    rate: 0.055,
    label: "TVA 5,5 % — travaux d'amélioration énergétique éligibles (logement > 2 ans)",
    priority: 10,
  },
  {
    id: "tva-10-renovation",
    profile: "particulier",
    nature: "renovation",
    condition: "dwelling_over_2_years",
    rate: 0.1,
    label: "TVA 10 % — rénovation d'un logement achevé depuis plus de 2 ans (particulier)",
    priority: 20,
  },
  {
    id: "tva-20-renovation-recent",
    profile: "particulier",
    nature: "renovation",
    rate: 0.2,
    label: "TVA 20 % — rénovation d'un logement de moins de 2 ans",
    priority: 30,
  },
  {
    id: "tva-20-construction",
    profile: "*",
    nature: "construction",
    rate: 0.2,
    label: "TVA 20 % — construction neuve",
    priority: 40,
  },
  {
    id: "tva-20-extension",
    profile: "*",
    nature: "extension",
    rate: 0.2,
    label: "TVA 20 % — extension",
    priority: 40,
  },
  {
    id: "tva-20-defaut",
    profile: "*",
    nature: "*",
    rate: 0.2,
    label: "TVA 20 % — taux normal",
    priority: 100,
  },
];

export interface VatContext {
  profile: ClientProfile;
  nature: WorkNature;
  dwellingOver2Years?: boolean;
  energyImprovement?: boolean;
}

export function resolveVat(ctx: VatContext, rules: VatRule[] = DEFAULT_VAT_RULES): VatResolution {
  const sorted = [...rules].sort((a, b) => a.priority - b.priority);
  for (const rule of sorted) {
    if (rule.profile !== "*" && rule.profile !== ctx.profile) continue;
    if (rule.nature !== "*" && rule.nature !== ctx.nature) continue;
    if (rule.condition === "dwelling_over_2_years" && !ctx.dwellingOver2Years) continue;
    if (rule.condition === "energy_improvement" && !(ctx.energyImprovement && ctx.dwellingOver2Years)) continue;
    return { rate: rule.rate, ruleId: rule.id, label: rule.label };
  }
  // Filet de sécurité : taux normal.
  return { rate: 0.2, ruleId: "tva-20-fallback", label: "TVA 20 % — taux normal (défaut)" };
}

/** Agrégation de la TVA ligne par ligne puis par taux (RG-TVA-01). */
export function aggregateVat(lines: { totalHt: number; vatRate: number }[]) {
  const byRate = new Map<number, number>();
  for (const l of lines) {
    byRate.set(l.vatRate, (byRate.get(l.vatRate) ?? 0) + l.totalHt);
  }
  const vatByRate = [...byRate.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([rate, base]) => ({
      rate,
      base: Math.round(base * 100) / 100,
      amount: Math.round(base * rate * 100) / 100,
    }));
  const totalHt = Math.round(lines.reduce((a, l) => a + l.totalHt, 0) * 100) / 100;
  const totalVat = Math.round(vatByRate.reduce((a, v) => a + v.amount, 0) * 100) / 100;
  return {
    totalHt,
    vatByRate,
    totalVat,
    totalTtc: Math.round((totalHt + totalVat) * 100) / 100,
  };
}
