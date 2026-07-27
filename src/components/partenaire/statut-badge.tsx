import { Badge } from "@/components/ui/badge";
import { STATUT_LABEL, SUIVI_LABEL } from "@/services/partenaire";
import type { StatutEstimation, StatutProposition, StatutSuivi } from "@/types/partenaire";

const TONE: Record<StatutEstimation, "neutral" | "accent" | "default" | "success"> = {
  brouillon: "neutral",
  diffusee: "accent",
  propositions: "default",
  cloturee: "success",
};

export function StatutBadge({ statut }: { statut: StatutEstimation }) {
  return <Badge variant={TONE[statut]}>{STATUT_LABEL[statut]}</Badge>;
}

const PROP_TONE: Record<StatutProposition, "neutral" | "success" | "warning"> = {
  recue: "neutral",
  retenue: "success",
  ecartee: "warning",
};
const PROP_LABEL: Record<StatutProposition, string> = {
  recue: "Reçue",
  retenue: "Retenue",
  ecartee: "Écartée",
};

export function PropositionBadge({ statut }: { statut: StatutProposition }) {
  return <Badge variant={PROP_TONE[statut]}>{PROP_LABEL[statut]}</Badge>;
}

const SUIVI_TONE: Record<StatutSuivi, "neutral" | "accent" | "default" | "success" | "warning"> = {
  propose: "neutral",
  devis_envoye: "accent",
  accepte: "default",
  en_cours: "accent",
  termine: "success",
  annule: "warning",
};

export function SuiviBadge({ statut }: { statut: StatutSuivi }) {
  return <Badge variant={SUIVI_TONE[statut]}>{SUIVI_LABEL[statut]}</Badge>;
}
