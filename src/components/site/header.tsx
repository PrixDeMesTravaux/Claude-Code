"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Menu, X, HardHat, LogOut, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  deconnecter, espacePourType, nomCompletCompte, sessionCourante, TYPE_LABEL,
  type CompteClient,
} from "@/services/auth-client";

const NAV = [
  { href: "/devis-travaux", label: "Devis travaux" },
  { href: "/estimation-travaux", label: "Estimation" },
  { href: "/artisans", label: "Artisans" },
  { href: "/partenaires", label: "Partenaires" },
  { href: "/blog", label: "Conseils travaux" },
];

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const [compte, setCompte] = useState<CompteClient | null>(null);

  // Lecture de session côté client uniquement (évite un décalage d'hydratation).
  useEffect(() => {
    setCompte(sessionCourante());
    const sync = () => setCompte(sessionCourante());
    window.addEventListener("storage", sync);
    window.addEventListener("focus", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("focus", sync);
    };
  }, []);

  const logout = () => { deconnecter(); setCompte(null); window.location.href = "/"; };
  return (
    <header className="no-print sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-700 text-white">
            <HardHat className="h-5 w-5" />
          </span>
          <span className="text-lg font-bold tracking-tight text-brand-900">
            PrixDeMesTravaux<span className="text-accent-500">.fr</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-6 lg:flex">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="text-sm font-medium text-slate-600 hover:text-brand-700"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          {compte ? (
            <>
              <Link href={espacePourType(compte.type)} className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-brand-700">
                <UserRound className="h-4 w-4" /> Espace {TYPE_LABEL[compte.type]}
              </Link>
              <button onClick={logout} className="text-sm font-medium text-slate-400 hover:text-red-600" title="Se déconnecter">
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <Link href="/connexion" className="text-sm font-medium text-slate-600 hover:text-brand-700">
              Connexion
            </Link>
          )}
          <Link href="/estimation">
            <Button variant="accent">Estimer mes travaux</Button>
          </Link>
        </div>

        <button
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
          onClick={() => setOpen(!open)}
          aria-label="Menu"
        >
          {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {open && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 lg:hidden">
          <nav className="flex flex-col gap-3">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="py-1 text-sm font-medium text-slate-700"
                onClick={() => setOpen(false)}
              >
                {item.label}
              </Link>
            ))}
            {compte ? (
              <>
                <Link href={espacePourType(compte.type)} className="py-1 text-sm font-medium text-slate-700" onClick={() => setOpen(false)}>
                  Espace {TYPE_LABEL[compte.type]}
                </Link>
                <button onClick={() => { setOpen(false); logout(); }} className="py-1 text-left text-sm font-medium text-red-600">
                  Se déconnecter
                </button>
              </>
            ) : (
              <Link href="/connexion" className="py-1 text-sm font-medium text-slate-700" onClick={() => setOpen(false)}>
                Connexion
              </Link>
            )}
            <Link href="/estimation" onClick={() => setOpen(false)}>
              <Button variant="accent" className="w-full">
                Estimer mes travaux
              </Button>
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
