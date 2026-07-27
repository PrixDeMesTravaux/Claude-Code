import type { Metadata } from "next";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { SEO_PAGES } from "@/seo/config";

export const metadata: Metadata = {
  title: "Conseils travaux : guides et prix",
  description:
    "Guides pratiques, prix des travaux et conseils pour préparer votre projet de rénovation. Rédigé et actualisé par l'équipe PrixDeMesTravaux.fr.",
  alternates: { canonical: "/blog" },
};

/**
 * Blog SEO — Phase 1 : liste les guides prix existants.
 * Phase 3 : articles gérés en base (table blog_posts) + agents IA SEO/Blog
 * pour proposer le calendrier éditorial et les contenus.
 */
export default function BlogPage() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
      <h1 className="text-3xl font-extrabold text-slate-900">Conseils & prix des travaux</h1>
      <p className="mt-3 max-w-2xl text-slate-600">
        Nos guides pour comprendre les prix, préparer votre projet et choisir les bons artisans.
      </p>
      <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {SEO_PAGES.map((p) => (
          <Link key={p.slug} href={`/${p.slug}`}>
            <Card className="h-full transition hover:border-brand-600 hover:shadow-md">
              <CardHeader>
                <CardTitle>{p.h1}</CardTitle>
                <CardDescription className="line-clamp-3">{p.intro}</CardDescription>
              </CardHeader>
              <CardContent className="text-sm font-medium text-brand-700">Lire le guide →</CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </section>
  );
}
