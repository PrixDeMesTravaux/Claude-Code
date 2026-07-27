import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Calculator, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { faqJsonLd, getSeoPage, SEO_PAGES, serviceJsonLd, SITE } from "@/seo/config";

/**
 * Pages SEO statiques par métier / type de travaux :
 * /prix-renovation-salle-de-bain, /prix-peinture-m2, /devis-renovation, etc.
 * Contenu piloté par src/seo/config.ts (à terme : table seo_pages éditée en admin).
 */

export function generateStaticParams() {
  return SEO_PAGES.map((p) => ({ slug: p.slug }));
}

export const dynamicParams = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const page = getSeoPage(slug);
  if (!page) return {};
  return {
    title: page.metaTitle,
    description: page.metaDescription,
    alternates: { canonical: `/${page.slug}` },
    openGraph: {
      title: page.metaTitle,
      description: page.metaDescription,
      url: `${SITE.url}/${page.slug}`,
      type: "article",
    },
  };
}

export default async function SeoPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const page = getSeoPage(slug);
  if (!page) notFound();

  const related = SEO_PAGES.filter((p) => p.slug !== page.slug).slice(0, 6);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(serviceJsonLd(page)) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd(page.faq)) }}
      />

      <section className="bg-gradient-to-b from-brand-900 to-brand-700 py-14 text-white">
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          <h1 className="text-3xl font-extrabold sm:text-4xl">{page.h1}</h1>
          <p className="mt-4 max-w-3xl text-blue-100">{page.intro}</p>
          <Link href="/estimation" className="mt-6 inline-block">
            <Button variant="accent" size="lg">
              <Calculator className="h-5 w-5" />
              Estimer mes travaux en ligne
            </Button>
          </Link>
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <h2 className="text-2xl font-bold text-slate-900">Fourchettes de prix constatées</h2>
        <p className="mt-2 text-sm text-slate-500">
          Prix indicatifs HT, fourniture et pose sauf mention contraire. Votre devis personnalisé
          est calculé sur les dimensions réelles de vos pièces.
        </p>
        <div className="mt-6 overflow-hidden rounded-xl border border-slate-200">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-600">
              <tr>
                <th className="px-4 py-3 font-medium">Prestation</th>
                <th className="px-4 py-3 font-medium">Prix constaté</th>
                <th className="px-4 py-3 font-medium">Unité</th>
              </tr>
            </thead>
            <tbody>
              {page.priceRanges.map((r) => (
                <tr key={r.label} className="border-t border-slate-100">
                  <td className="px-4 py-3 text-slate-800">{r.label}</td>
                  <td className="px-4 py-3 font-semibold text-brand-800">{r.range}</td>
                  <td className="px-4 py-3 text-slate-500">{r.unit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <Card className="mt-8 border-brand-200 bg-brand-50/50">
          <CardContent className="flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-semibold text-brand-900">Obtenez votre prix exact en 5 minutes</p>
              <p className="mt-1 text-sm text-slate-600">
                Saisissez les dimensions de vos pièces : le devis est calculé immédiatement,
                gratuitement et sans engagement.
              </p>
            </div>
            <Link href="/estimation" className="shrink-0">
              <Button>Démarrer l'estimation</Button>
            </Link>
          </CardContent>
        </Card>

        <h2 className="mt-12 text-2xl font-bold text-slate-900">Questions fréquentes</h2>
        <div className="mt-6 space-y-4">
          {page.faq.map((f) => (
            <details key={f.question} className="rounded-xl border border-slate-200 bg-white p-5">
              <summary className="cursor-pointer list-none font-medium text-slate-900">
                {f.question}
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">{f.answer}</p>
            </details>
          ))}
        </div>

        <h2 className="mt-12 text-xl font-bold text-slate-900">Nos engagements</h2>
        <ul className="mt-4 grid gap-3 text-sm text-slate-600 sm:grid-cols-2">
          {[
            "Devis instantané calculé sur vos dimensions réelles",
            "TVA déterminée automatiquement (10 %, 20 % ou 5,5 %)",
            "Artisans vérifiés : SIRET, décennale, RC Pro",
            "Coordonnées protégées jusqu'à votre sélection",
          ].map((e) => (
            <li key={e} className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> {e}
            </li>
          ))}
        </ul>

        <h2 className="mt-12 text-xl font-bold text-slate-900">Voir aussi</h2>
        <div className="mt-4 flex flex-wrap gap-2">
          {related.map((p) => (
            <Link
              key={p.slug}
              href={`/${p.slug}`}
              className="rounded-full border border-slate-200 px-4 py-1.5 text-sm text-slate-600 hover:border-brand-600 hover:text-brand-700"
            >
              {p.title}
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
