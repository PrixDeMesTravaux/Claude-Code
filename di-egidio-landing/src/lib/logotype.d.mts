export interface Lettre {
  c: string;
  x: number;
  l: number;
  d: string;
  creux?: string;
}
export const GRAISSE: number;
export const APPROCHE: number;
export const ESPACE: number;
export const HAUTEUR: number;
export const GLYPHES: Record<string, { l: number; d: string; creux?: string }>;
export function composer(mot: string): { lettres: Lettre[]; largeur: number };
export function tracerMot(mot: string): string;
export const TRAIT: string;
