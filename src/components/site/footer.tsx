import Link from "next/link";
import { SEO_PAGES } from "@/seo/config";

export function SiteFooter() {
  return (
    <footer className="no-print border-t border-slate-200 bg-brand-900 text-slate-300">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
        <div>
          <p className="text-lg font-bold text-white">
            PrixDeMesTravaux<span className="text-accent-400">.fr</span>
          </p>
          <p className="mt-3 text-sm leading-relaxed">
            Devis instantané, gratuit et détaillé, puis mise en relation avec des artisans
            qualifiés et assurés. Le chiffrage avant le contact.
          </p>
        </div>
        <div>
          <p className="mb-3 text-sm font-semibold uppercase tracking-wide text-white">Prix des travaux</p>
          <ul className="space-y-2 text-sm">
            {SEO_PAGES.filter((p) => p.slug.startsWith("prix-")).map((p) => (
              <li key={p.slug}>
                <Link href={`/${p.slug}`} className="hover:text-white">
                  {p.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="mb-3 text-sm font-semibold uppercase tracking-wide text-white">Devis & estimation</p>
          <ul className="space-y-2 text-sm">
            <li><Link href="/estimation" className="hover:text-white">Estimer mes travaux</Link></li>
            <li><Link href="/devis-renovation" className="hover:text-white">Devis rénovation</Link></li>
            <li><Link href="/devis-travaux" className="hover:text-white">Devis travaux</Link></li>
            <li><Link href="/estimation-travaux" className="hover:text-white">Estimation travaux</Link></li>
            <li><Link href="/blog" className="hover:text-white">Conseils travaux</Link></li>
          </ul>
        </div>
        <div>
          <p className="mb-3 text-sm font-semibold uppercase tracking-wide text-white">Professionnels</p>
          <ul className="space-y-2 text-sm">
            <li><Link href="/artisans" className="hover:text-white">Je suis artisan</Link></li>
            <li><Link href="/partenaires" className="hover:text-white">Partenaires & prescripteurs</Link></li>
            <li><Link href="/connexion" className="hover:text-white">Espace pro</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10 py-5 text-center text-xs text-slate-400">
        © {new Date().getFullYear()} PrixDeMesTravaux.fr — Tous droits réservés ·{" "}
        <Link href="/mentions-legales" className="hover:text-white">Mentions légales</Link>
      </div>
    </footer>
  );
}
