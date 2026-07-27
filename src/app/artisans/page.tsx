import type { Metadata } from "next";
import Link from "next/link";
import { Calculator, CalendarDays, FileText, Library, ShieldCheck, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Artisans : recevez des chantiers pré-chiffrés",
  description:
    "Rejoignez PrixDeMesTravaux.fr : des demandes qualifiées et déjà chiffrées, un éditeur de devis à votre nom, une bibliothèque d'articles et un agenda chantier.",
  alternates: { canonical: "/artisans" },
};

const FEATURES = [
  {
    icon: FileText,
    title: "Demandes pré-chiffrées",
    text: "Chaque projet arrive avec son métré et un devis structuré par pièce et par lot. Vous acceptez, vous ajustez, vous envoyez en votre nom.",
  },
  {
    icon: Calculator,
    title: "Éditeur de devis & factures",
    text: "Sections, lignes, quantités, TVA, remises, acomptes. Devis, factures d'acompte, de situation et avoirs, avec votre logo et vos couleurs.",
  },
  {
    icon: Library,
    title: "Bibliothèque d'articles",
    text: "Vos propres ouvrages avec la même logique de calcul que la base plateforme : données de calcul, type de forfait, temps de pose, marge.",
  },
  {
    icon: CalendarDays,
    title: "Agenda chantier",
    text: "Planifiez vos chantiers avec les durées estimées issues des temps de pose. Jalons, tâches, intervenants.",
  },
  {
    icon: Wallet,
    title: "Estimations privées illimitées",
    text: "Utilisez le calculateur pour vos propres clients : projets privés, sans commission, dans votre espace.",
  },
  {
    icon: ShieldCheck,
    title: "Document interne de rentabilité",
    text: "Temps de pose, coût main-d'œuvre, coût par salarié, points à valider : un document interne jamais montré au client.",
  },
];

export default function ArtisansPage() {
  return (
    <>
      <section className="bg-gradient-to-b from-brand-900 to-brand-700 py-16 text-white">
        <div className="mx-auto max-w-4xl px-4 text-center sm:px-6">
          <h1 className="text-4xl font-extrabold">Artisans, ne faites plus de devis gratuits</h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-blue-100">
            Recevez des projets déjà qualifiés et chiffrés sur vos métiers et votre zone.
            Supprimez la charge commerciale d'avant-vente et concentrez-vous sur vos chantiers.
          </p>
          <Link href="/inscription?role=artisan" className="mt-8 inline-block">
            <Button variant="accent" size="lg">Créer mon compte artisan</Button>
          </Link>
          <p className="mt-3 text-sm text-blue-200">Compte vérifié requis : SIRET, décennale, RC Pro.</p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <Card key={f.title}>
              <CardHeader>
                <span className="mb-2 flex h-11 w-11 items-center justify-center rounded-lg bg-brand-700 text-white">
                  <f.icon className="h-6 w-6" />
                </span>
                <CardTitle>{f.title}</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-slate-600">{f.text}</CardContent>
            </Card>
          ))}
        </div>

        <Card className="mt-12 border-brand-200 bg-brand-50/40">
          <CardContent className="p-8">
            <h2 className="text-xl font-bold text-slate-900">Comment ça marche pour vous ?</h2>
            <ol className="mt-4 grid gap-4 text-sm text-slate-700 md:grid-cols-4">
              <li><strong>1. Inscription.</strong> Entreprise, SIRET, métiers, zone d'intervention, assurances.</li>
              <li><strong>2. Vérification.</strong> Nos équipes valident votre dossier — gage de confiance pour les clients.</li>
              <li><strong>3. Demandes.</strong> Vous recevez les projets pré-chiffrés correspondant à vos métiers et votre zone.</li>
              <li><strong>4. Devis à votre nom.</strong> Le devis plateforme devient votre brouillon : ajustez et envoyez.</li>
            </ol>
          </CardContent>
        </Card>
      </section>
    </>
  );
}
