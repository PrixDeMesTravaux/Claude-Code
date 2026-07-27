import type { Metadata } from "next";
import { AgentEstimationWizard } from "@/components/estimation/agent-wizard";

export const metadata: Metadata = {
  title: "Estimer mes travaux en ligne — devis instantané",
  description:
    "Décrivez vos pièces, leurs dimensions et vos travaux : obtenez un devis instantané, détaillé et gratuit, au nom de PrixDeMesTravaux.fr.",
  alternates: { canonical: "/estimation" },
  robots: { index: true, follow: true },
};

export default function EstimationPage() {
  return (
    <>
      <div className="border-b border-slate-200 bg-slate-50 py-6">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <h1 className="text-2xl font-bold text-slate-900">Estimez vos travaux avec l'assistant</h1>
          <p className="mt-1 text-sm text-slate-600">
            Décrivez votre projet : l'assistant comprend, pose les bonnes questions et construit l'estimation. Gratuit, sans engagement.
          </p>
        </div>
      </div>
      <AgentEstimationWizard />
    </>
  );
}
