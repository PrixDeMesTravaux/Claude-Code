import type { Metadata } from "next";
import Link from "next/link";
import { Briefcase, Building2, FolderKanban, Landmark } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Partenaires : estimez les travaux pour vos clients",
  description:
    "Agences immobilières, architectes, syndics, maîtres d'œuvre : créez des projets pour vos clients, générez des estimations fiables et suivez votre portefeuille.",
  alternates: { canonical: "/partenaires" },
};

export default function PartenairesPage() {
  return (
    <>
      <section className="bg-gradient-to-b from-brand-900 to-brand-700 py-16 text-white">
        <div className="mx-auto max-w-4xl px-4 text-center sm:px-6">
          <h1 className="text-4xl font-extrabold">Partenaires & prescripteurs</h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-blue-100">
            Un outil d'estimation à valeur ajoutée pour vos clients, un portefeuille de projets
            suivi, et une commission d'apport selon votre profil.
          </p>
          <Link href="/inscription?role=partenaire" className="mt-8 inline-block">
            <Button variant="accent" size="lg">Devenir partenaire</Button>
          </Link>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="grid gap-6 md:grid-cols-2">
          {[
            {
              icon: Building2,
              title: "Agences immobilières",
              text: "Chiffrez les travaux d'un bien avant la vente. Donnez à vos acquéreurs une vision claire du budget global, pièce par pièce — un argument décisif pour conclure.",
            },
            {
              icon: Briefcase,
              title: "Architectes & maîtres d'œuvre",
              text: "Estimez vos projets en phase esquisse à partir des dimensions, sans attendre les consultations d'entreprises. Affinez ensuite avec les artisans du réseau.",
            },
            {
              icon: Landmark,
              title: "Syndics de copropriété",
              text: "Estimations rapides et traçables pour les travaux de parties communes. Présentez en assemblée générale des budgets argumentés.",
            },
            {
              icon: FolderKanban,
              title: "Courtiers en travaux",
              text: "Créez et suivez les projets de vos clients dans un portefeuille dédié, transmettez aux artisans selon vos droits, suivez l'avancement.",
            },
          ].map((p) => (
            <Card key={p.title}>
              <CardHeader>
                <span className="mb-2 flex h-11 w-11 items-center justify-center rounded-lg bg-brand-700 text-white">
                  <p.icon className="h-6 w-6" />
                </span>
                <CardTitle>{p.title}</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-slate-600">{p.text}</CardContent>
            </Card>
          ))}
        </div>

        <Card className="mt-12">
          <CardContent className="p-8">
            <h2 className="text-xl font-bold text-slate-900">Votre espace partenaire</h2>
            <ul className="mt-4 grid gap-3 text-sm text-slate-700 md:grid-cols-2">
              <li>• Création de projets pour le compte de vos clients</li>
              <li>• Saisie des pièces, dimensions et travaux souhaités</li>
              <li>• Estimation instantanée et devis PDF</li>
              <li>• Portefeuille multi-projets avec suivi d'avancement</li>
              <li>• Transmission aux artisans selon votre profil de droits</li>
              <li>• Traçabilité de l'apport et commission paramétrable</li>
            </ul>
          </CardContent>
        </Card>
      </section>
    </>
  );
}
