import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const formatEur = (n: number) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(n);

export const formatQty = (n: number) =>
  new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(n);

export const formatPercent = (rate: number) =>
  new Intl.NumberFormat("fr-FR", { style: "percent", maximumFractionDigits: 1 }).format(rate);

export const UNIT_LABELS: Record<string, string> = {
  u: "U",
  m2: "m²",
  m3: "m³",
  ml: "ml",
  fft: "fft",
  fft_j: "fft/j",
  ens: "ens",
  marche: "marche",
};
