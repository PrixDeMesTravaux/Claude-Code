import type { Metadata } from "next";
import Link from "next/link";
import {
  Calculator,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  Handshake,
  HardHat,
  Home as HomeIcon,
  Lock,
  Paintbrush,
  Plug,
  Ruler,
  ShieldCheck,
  ShowerHead,
  Thermometer,
  Users,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { faqJsonLd, SEO_PAGES } from "@/seo/config";

export const metadata: Metadata = {
  title: "PrixDeMesTravaux.fr — Estimez vos travaux en quelques minutes",
  alternates: { canonical: "/" },
};

const HOME_FAQ = [
  {
    question: "Comment l'estimation est-elle calculée ?",
    answer:
      "Notre moteur de chiffrage paramétrique calcule les surfaces réelles de chaque pièce (sols, murs nets des ouvertures, plafonds, périmètres) à partir de vos dimensions, puis applique une base de prix structurée par corps d'état : plomberie, électricité, peinture, plâtrerie/isolation, revêtements, chaufferie/aération.",
  },
  {
    question: "L'estimation est-elle gratuite et sans engagement ?",
    answer:
      "Oui, le devis instantané est 100 % gratuit. Vous choisissez ensuite librement de diffuser ou non votre projet aux artisans de votre zone.",
  },
  {
    question: "Quelle TVA est appliquée à mon devis ?",
    answer:
      "La TVA est déterminée automatiquement : 10 % pour la rénovation d'un logement de plus de 2 ans (particulier), 20 % pour le neuf, l'extension, les entreprises et collectivités, 5,5 % en option pour les travaux d'amélioration énergétique éligibles.",
  },
  {
    question: "Comment les artisans sont-ils sélectionnés ?",
    answer:
      "Les artisans sont vérifiés (SIRET, assurance décennale, RC Pro) et reçoivent uniquement les projets correspondant à leurs métiers et leur zone d'intervention. Vous comparez leurs réponses et sélectionnez jusqu'à 3 artisans.",
  },
  {
    question: "Mes coordonnées sont-elles protégées ?",
    answer:
      "Vos coordonnées ne sont visibles par un artisan qu'après que vous l'avez sélectionné. Avant cela, les artisans ne voient que votre projet chiffré, jamais vos informations personnelles.",
  },
];

const METIERS_CARDS = [
  { icon: Wrench, label: "Plomberie", href: "/prix-plomberie" },
  { icon: Plug, label: "Électricité", href: "/prix-electricite-maison" },
  { icon: Paintbrush, label: "Peinture", href: "/prix-peinture-m2" },
  { icon: HomeIcon, label: "Sols & murs", href: "/prix-carrelage-m2" },
  { icon: ShowerHead, label: "Salle de bain", href: "/prix-renovation-salle-de-bain" },
  { icon: Thermometer, label: "Chauffage & VMC", href: "/devis-travaux" },
];

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd(HOME_FAQ)) }}
      />

      {/* ------------------------------- HERO ------------------------------- */}
      <section className="bg-gradient-to-b from-brand-900 via-brand-800 to-brand-700 text-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-24">
          <div className="grid items-center gap-12 lg:grid-cols-2">
            <div>
              <Badge variant="accent" className="mb-4 bg-accent-400/20 text-accent-400">
                Nouveau : le devis avant le contact
              </Badge>
              <h1 className="text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
                Estimez vos travaux <span className="text-accent-400">en quelques minutes</span>
              </h1>
              <p className="mt-5 max-w-xl text-lg text-blue-100">
                Décrivez vos pièces, leurs dimensions et vos travaux : recevez immédiatement un
                devis détaillé et gratuit, puis comparez des artisans qualifiés près de chez vous.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link href="/estimation">
                  <Button variant="accent" size="lg" className="w-full sm:w-auto">
                    <Calculator className="h-5 w-5" />
                    Estimer mes travaux
                  </Button>
                </Link>
                <Link href="/artisans">
                  <Button
                    variant="outline"
                    size="lg"
                    className="w-full border-white/30 bg-white/10 text-white hover:bg-white/20 sm:w-auto"
                  >
                    <HardHat className="h-5 w-5" />
                    Je suis artisan
                  </Button>
                </Link>
              </div>
              <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-blue-100">
                <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-accent-400" /> Gratuit et sans engagement</li>
                <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-accent-400" /> Devis instantané</li>
                <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-accent-400" /> Artisans vérifiés et assurés</li>
              </ul>
            </div>

            {/* Aperçu devis */}
            <div className="rounded-2xl bg-white p-6 text-slate-800 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <p className="font-semibold text-brand-900">Devis n° PMT-2026-0001</p>
                <Badge variant="success">Instantané</Badge>
              </div>
              <div className="space-y-3 py-4 text-sm">
                <div className="flex justify-between"><span>Salle de bain — Rénovation complète</span><span className="font-medium">6 480 €</span></div>
                <div className="flex justify-between text-slate-500"><span className="pl-4">Plomberie · dépose + réseaux</span><span>2 150 €</span></div>
                <div className="flex justify-between text-slate-500"><span className="pl-4">Carrelage sol & faïence murale</span><span>2 890 €</span></div>
                <div className="flex justify-between text-slate-500"><span className="pl-4">Électricité · normes pièce humide</span><span>1 440 €</span></div>
                <div className="flex justify-between border-t border-slate-100 pt-3"><span>TVA 10 % (rénovation)</span><span>648 €</span></div>
                <div className="flex justify-between text-base font-bold text-brand-900"><span>Total TTC</span><span>7 128 €</span></div>
              </div>
              <p className="rounded-lg bg-brand-50 p-3 text-xs text-brand-800">
                <Ruler className="mr-1 inline h-3.5 w-3.5" />
                Calculé sur vos dimensions réelles : 5,2 m² au sol, 28,4 m² de murs, TVA automatique.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ----------------------------- 3 ÉTAPES ----------------------------- */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <h2 className="text-center text-3xl font-bold text-slate-900">Comment ça marche ?</h2>
        <p className="mx-auto mt-3 max-w-2xl text-center text-slate-600">
          Trois étapes, et le premier devis est déjà dans votre boîte mail — avant même le premier
          appel.
        </p>
        <div className="mt-12 grid gap-8 md:grid-cols-3">
          {[
            {
              icon: ClipboardList,
              step: "1",
              title: "Je décris mon projet",
              text: "Pièce par pièce : type, dimensions, ouvertures, état actuel et travaux souhaités. Photos et plans bienvenus.",
            },
            {
              icon: FileText,
              step: "2",
              title: "J'obtiens un devis instantané",
              text: "Notre moteur calcule surfaces et quantités, applique la base de prix de chaque métier et la bonne TVA. Devis PDF détaillé, gratuit.",
            },
            {
              icon: Handshake,
              step: "3",
              title: "Je choisis mes artisans",
              text: "Votre projet pré-chiffré est diffusé aux artisans qualifiés de votre zone. Comparez les réponses, sélectionnez jusqu'à 3 artisans.",
            },
          ].map((s) => (
            <Card key={s.step} className="relative overflow-hidden">
              <span className="absolute -right-3 -top-6 text-8xl font-black text-brand-50">{s.step}</span>
              <CardHeader>
                <span className="mb-2 flex h-11 w-11 items-center justify-center rounded-lg bg-brand-700 text-white">
                  <s.icon className="h-6 w-6" />
                </span>
                <CardTitle className="text-lg">{s.title}</CardTitle>
              </CardHeader>
              <CardContent className="relative text-sm text-slate-600">{s.text}</CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* --------------------------- DIFFÉRENCIATION ------------------------- */}
      <section className="bg-slate-50 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <h2 className="text-center text-3xl font-bold text-slate-900">
            Pourquoi pas une plateforme de mise en relation classique ?
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-center text-slate-600">
            Sur les plateformes type travaux.com, vous déposez une demande… puis vous attendez les
            devis. Ici, le chiffrage vient en premier.
          </p>
          <div className="mt-12 grid gap-6 lg:grid-cols-2">
            <Card className="border-slate-200">
              <CardHeader>
                <CardTitle className="text-slate-500">Plateformes classiques</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-3 text-sm text-slate-600">
                  <li className="flex gap-2"><Clock className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" /> Aucune idée du prix avant les visites et les devis artisans</li>
                  <li className="flex gap-2"><Users className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" /> Vos coordonnées vendues comme « lead » à plusieurs artisans</li>
                  <li className="flex gap-2"><FileText className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" /> Chaque artisan refait son métré et son devis de zéro</li>
                </ul>
              </CardContent>
            </Card>
            <Card className="border-brand-200 bg-brand-50/50 ring-1 ring-brand-200">
              <CardHeader>
                <CardTitle className="text-brand-800">PrixDeMesTravaux.fr</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-3 text-sm text-slate-700">
                  <li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> <span><strong>Estimation immédiate</strong> calculée sur vos dimensions, avant tout contact</span></li>
                  <li className="flex gap-2"><Lock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> <span>Coordonnées <strong>débloquées uniquement</strong> pour les artisans que vous sélectionnez (3 max)</span></li>
                  <li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> <span>L'artisan reçoit un <strong>projet déjà qualifié et pré-chiffré</strong> : réponses plus rapides, plus fiables</span></li>
                </ul>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* ------------------------------ MÉTIERS ------------------------------ */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <h2 className="text-center text-3xl font-bold text-slate-900">Tous les corps d'état couverts</h2>
        <p className="mx-auto mt-3 max-w-2xl text-center text-slate-600">
          Une base de prix structurée par métier, nourrie par des ouvrages réels : travaux
          préparatoires, ouvrages et finitions.
        </p>
        <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {METIERS_CARDS.map((m) => (
            <Link
              key={m.label}
              href={m.href}
              className="group flex flex-col items-center gap-3 rounded-xl border border-slate-200 bg-white p-6 text-center transition hover:border-brand-600 hover:shadow-md"
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-700 group-hover:bg-brand-700 group-hover:text-white">
                <m.icon className="h-6 w-6" />
              </span>
              <span className="text-sm font-medium text-slate-700">{m.label}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* ------------------------------ ARTISANS ----------------------------- */}
      <section className="bg-brand-900 py-16 text-white" id="artisans">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-2">
          <div>
            <Badge variant="accent" className="mb-4 bg-accent-400/20 text-accent-400">Artisans</Badge>
            <h2 className="text-3xl font-bold">Recevez des chantiers déjà chiffrés. Concentrez-vous sur l'exécution.</h2>
            <ul className="mt-6 space-y-4 text-blue-100">
              <li className="flex gap-3"><FileText className="mt-1 h-5 w-5 shrink-0 text-accent-400" /> Des projets pré-chiffrés et qualifiés : métré fait, devis prêt à ajuster, plus de déplacements pour rien.</li>
              <li className="flex gap-3"><Calculator className="mt-1 h-5 w-5 shrink-0 text-accent-400" /> Un éditeur de devis à votre nom : reprenez le devis plateforme en brouillon, ajustez prix et quantités, envoyez.</li>
              <li className="flex gap-3"><ClipboardList className="mt-1 h-5 w-5 shrink-0 text-accent-400" /> Un véritable outil de gestion : devis, factures, bibliothèque d'articles, agenda chantier.</li>
              <li className="flex gap-3"><ShieldCheck className="mt-1 h-5 w-5 shrink-0 text-accent-400" /> Document interne de validation : temps de pose, coût main-d'œuvre, rentabilité — visibles par vous seul.</li>
            </ul>
            <Link href="/artisans" className="mt-8 inline-block">
              <Button variant="accent" size="lg">Devenir artisan partenaire</Button>
            </Link>
          </div>
          <Card className="bg-white text-slate-800">
            <CardHeader>
              <CardTitle>Nouvelle demande reçue</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="rounded-lg border border-slate-200 p-3">
                <div className="flex items-center justify-between">
                  <p className="font-semibold">Rénovation salle de bain — Lyon 7e</p>
                  <Badge variant="success">Pré-chiffré</Badge>
                </div>
                <p className="mt-1 text-slate-500">Devis plateforme : 7 128 € TTC · Durée estimée : 9 jours</p>
                <p className="text-slate-500">Plomberie + carrelage + électricité · Fourniture & pose</p>
                <div className="mt-3 flex gap-2">
                  <Button size="sm">Accepter et consulter</Button>
                  <Button size="sm" variant="outline">Refuser</Button>
                </div>
              </div>
              <p className="text-xs text-slate-500">
                En acceptant, le devis devient un brouillon modifiable dans votre espace — vous
                l'envoyez en votre nom.
              </p>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* ----------------------------- PARTENAIRES --------------------------- */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6" id="partenaires">
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <div className="order-2 lg:order-1">
            <div className="grid gap-4 sm:grid-cols-2">
              {[
                { title: "Agences immobilières", text: "Chiffrez les travaux d'un bien avant la vente : argument décisif pour vos acquéreurs." },
                { title: "Architectes & MOE", text: "Estimez un projet en phase amont, pièce par pièce, sans attendre les consultations." },
                { title: "Syndics", text: "Estimations rapides pour les travaux de copropriété, traçables et comparables." },
                { title: "Courtiers en travaux", text: "Un portefeuille de projets suivis, des devis structurés à transmettre aux artisans." },
              ].map((p) => (
                <Card key={p.title}>
                  <CardHeader><CardTitle className="text-sm">{p.title}</CardTitle></CardHeader>
                  <CardContent className="text-sm text-slate-600">{p.text}</CardContent>
                </Card>
              ))}
            </div>
          </div>
          <div className="order-1 lg:order-2">
            <Badge className="mb-4">Partenaires</Badge>
            <h2 className="text-3xl font-bold text-slate-900">
              Prescripteurs : estimez pour vos clients
            </h2>
            <p className="mt-4 text-slate-600">
              Agences, architectes, syndics, maîtres d'œuvre : créez des projets pour le compte de
              vos clients, générez des estimations fiables en quelques minutes et suivez votre
              portefeuille de projets. Commission d'apport selon votre profil.
            </p>
            <Link href="/partenaires" className="mt-6 inline-block">
              <Button size="lg">Devenir partenaire</Button>
            </Link>
          </div>
        </div>
      </section>

      {/* ----------------------------- RÉASSURANCE ---------------------------- */}
      <section className="border-y border-slate-200 bg-slate-50 py-12">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 text-center sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
          {[
            { icon: ShieldCheck, title: "Artisans vérifiés", text: "SIRET, décennale et RC Pro contrôlés avant tout accès aux demandes." },
            { icon: Lock, title: "Coordonnées protégées", text: "Visibles uniquement après votre sélection — jamais revendues." },
            { icon: Calculator, title: "Chiffrage transparent", text: "Chaque ligne référence l'ouvrage, la base de calcul et la TVA appliquée." },
            { icon: FileText, title: "Devis PDF gratuit", text: "Un devis structuré par pièce et par métier, téléchargeable immédiatement." },
          ].map((r) => (
            <div key={r.title} className="flex flex-col items-center">
              <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-700 text-white">
                <r.icon className="h-6 w-6" />
              </span>
              <p className="font-semibold text-slate-900">{r.title}</p>
              <p className="mt-1 text-sm text-slate-600">{r.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* -------------------------------- FAQ -------------------------------- */}
      <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <h2 className="text-center text-3xl font-bold text-slate-900">Questions fréquentes</h2>
        <div className="mt-10 space-y-4">
          {HOME_FAQ.map((f) => (
            <details key={f.question} className="group rounded-xl border border-slate-200 bg-white p-5">
              <summary className="cursor-pointer list-none font-medium text-slate-900">
                {f.question}
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">{f.answer}</p>
            </details>
          ))}
        </div>
      </section>

      {/* ------------------------------ CTA FINAL ----------------------------- */}
      <section className="bg-gradient-to-r from-brand-800 to-brand-700 py-16 text-center text-white">
        <div className="mx-auto max-w-2xl px-4">
          <h2 className="text-3xl font-bold">Votre devis est à 5 minutes</h2>
          <p className="mt-3 text-blue-100">
            Gratuit, détaillé, sans engagement — et calculé sur vos dimensions réelles.
          </p>
          <Link href="/estimation" className="mt-8 inline-block">
            <Button variant="accent" size="lg">
              <Calculator className="h-5 w-5" />
              Estimer mes travaux en ligne
            </Button>
          </Link>
          <p className="mt-6 text-sm text-blue-200">
            Ou explorez les prix :{" "}
            {SEO_PAGES.slice(0, 4).map((p, i) => (
              <span key={p.slug}>
                {i > 0 && " · "}
                <Link href={`/${p.slug}`} className="underline hover:text-white">{p.title}</Link>
              </span>
            ))}
          </p>
        </div>
      </section>
    </>
  );
}
