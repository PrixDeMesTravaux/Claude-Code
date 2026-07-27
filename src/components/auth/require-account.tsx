"use client";

/**
 * Garde d'accès aux espaces (mode démo, côté navigateur).
 * Un espace n'est accessible qu'au type de compte correspondant :
 *  - non connecté      → redirection vers /connexion?next=<espace> ;
 *  - mauvais type       → accès refusé + lien vers SON espace ;
 *  - bon type           → bandeau d'espace + contenu.
 *
 * En production, la protection est doublée côté serveur (src/proxy.ts) via
 * Supabase (session + rôle) : ce garde couvre le mode démo local.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowRight, LogOut, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  deconnecter, espacePourType, nomCompletCompte, sessionCourante, TYPE_LABEL,
  type CompteClient, type TypeCompte,
} from "@/services/auth-client";

export function RequireAccount({ type, children }: { type: TypeCompte; children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [etat, setEtat] = useState<"loading" | "ok" | "refuse">("loading");
  const [compte, setCompte] = useState<CompteClient | null>(null);

  useEffect(() => {
    const c = sessionCourante();
    if (!c) {
      router.replace(`/connexion?next=${encodeURIComponent(pathname)}`);
      return;
    }
    setCompte(c);
    setEtat(c.type === type ? "ok" : "refuse");
  }, [type, pathname, router]);

  if (etat === "loading" || !compte) {
    return <div className="mx-auto max-w-md px-4 py-24 text-center text-sm text-slate-400">Chargement de votre espace…</div>;
  }

  if (etat === "refuse") {
    return (
      <div className="mx-auto max-w-md px-4 py-20">
        <Card className="border-amber-200 bg-amber-50/50"><CardContent className="p-6 text-center">
          <ShieldAlert className="mx-auto h-8 w-8 text-amber-500" />
          <p className="mt-3 font-semibold text-slate-900">Accès réservé aux comptes {TYPE_LABEL[type]}</p>
          <p className="mt-1 text-sm text-slate-600">
            Vous êtes connecté en tant que <strong>{nomCompletCompte(compte)}</strong> (<Badge variant="neutral">{TYPE_LABEL[compte.type]}</Badge>).
            Cet espace ne vous est pas accessible.
          </p>
          <div className="mt-4 flex flex-col items-center gap-2">
            <Link href={espacePourType(compte.type)}>
              <Button>Aller à mon espace {TYPE_LABEL[compte.type]} <ArrowRight className="h-4 w-4" /></Button>
            </Link>
            <Button variant="ghost" size="sm" onClick={() => { deconnecter(); router.replace("/connexion"); }}>
              <LogOut className="h-4 w-4" /> Se déconnecter
            </Button>
          </div>
        </CardContent></Card>
      </div>
    );
  }

  return (
    <>
      <SpaceBanner type={type} compte={compte} onLogout={() => { deconnecter(); router.replace("/connexion"); }} />
      {children}
    </>
  );
}

/** Bandeau indiquant clairement l'espace courant et le compte connecté. */
function SpaceBanner({ type, compte, onLogout }: { type: TypeCompte; compte: CompteClient; onLogout: () => void }) {
  const couleur = { client: "bg-brand-700", artisan: "bg-emerald-700", partenaire: "bg-indigo-700" }[type];
  return (
    <div className={`no-print ${couleur} text-white`}>
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm sm:px-6">
        <span className="flex items-center gap-2 font-medium">
          Espace {TYPE_LABEL[type]}
          <span className="rounded-full bg-white/20 px-2 py-0.5 text-xs">
            {compte.entreprise || nomCompletCompte(compte)}
          </span>
        </span>
        <button onClick={onLogout} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-white/90 hover:bg-white/15">
          <LogOut className="h-3.5 w-3.5" /> Déconnexion
        </button>
      </div>
    </div>
  );
}
