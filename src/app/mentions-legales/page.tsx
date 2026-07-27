import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Mentions légales",
  robots: { index: false },
};

export default function MentionsLegalesPage() {
  return (
    <section className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <h1 className="text-3xl font-bold text-slate-900">Mentions légales</h1>
      <div className="prose prose-slate mt-8 max-w-none text-sm leading-relaxed text-slate-700">
        <h2 className="mt-6 text-lg font-semibold">Éditeur du site</h2>
        <p>
          PrixDeMesTravaux.fr — [Raison sociale, forme juridique, capital] — [Adresse du siège] —
          SIRET : [à compléter] — RCS : [à compléter] — TVA intracommunautaire : [à compléter].
        </p>
        <h2 className="mt-6 text-lg font-semibold">Hébergement</h2>
        <p>[Hébergeur, adresse, téléphone — à compléter au déploiement.]</p>
        <h2 className="mt-6 text-lg font-semibold">Estimations et devis</h2>
        <p>
          Les estimations générées en ligne sont indicatives et établies à partir des informations
          déclarées par l'utilisateur. Les devis émis au nom de la plateforme sont soumis à
          validation ; les devis contractuels sont émis par les artisans partenaires en leur nom
          propre.
        </p>
        <h2 className="mt-6 text-lg font-semibold">Données personnelles</h2>
        <p>
          Les coordonnées des clients ne sont communiquées qu'aux artisans expressément
          sélectionnés par le client (3 maximum). Droits d'accès, de rectification et d'effacement :
          [email de contact].
        </p>
      </div>
    </section>
  );
}
