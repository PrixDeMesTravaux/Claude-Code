"use client";

/**
 * Espace partenaire — hub.
 * Le partenaire (architecte, agence immobilière, maître d'œuvre…) crée des
 * estimations pour ses clients, suit qui consulte ses demandes de devis et les
 * propositions reçues des artisans. RG-PART-01 : tout projet est rattaché au
 * partenaire (traçabilité de l'apport).
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Briefcase, Eye, FileStack, LayoutDashboard, PlusCircle, Send, UserRound,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ClientsManager } from "@/components/artisan/clients-manager";
import { estimationsDuPartenaire, statsPartenaire } from "@/services/partenaire";
import { useAuth } from "@/components/auth/auth-provider";
import { formatEur } from "@/lib/utils";
import type { StatsPartenaire } from "@/types/partenaire";

export default function EspacePartenairePage() {
  const { compte } = useAuth();
  const [stats, setStats] = useState<StatsPartenaire | null>(null);
  const [count, setCount] = useState(0);

  useEffect(() => {
    const list = compte ? estimationsDuPartenaire(compte.email) : [];
    setStats(statsPartenaire(list));
    setCount(list.length);
  }, [compte]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Espace partenaire</h1>
          <p className="text-sm text-slate-600">
            Réalisez des estimations pour vos clients et suivez vos demandes de devis.
          </p>
        </div>
        <Link href="/estimation">
          <Button><PlusCircle className="h-4 w-4" /> Nouvelle estimation</Button>
        </Link>
      </div>

      {/* Synthèse rapide */}
      {stats && (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MiniKpi label="Estimations réalisées" value={String(stats.total)} tone="text-brand-700 bg-brand-50" icon={FileStack} />
          <MiniKpi label="Valeur totale estimée" value={formatEur(stats.valeurTotaleTtc)} sub="TTC" tone="text-emerald-600 bg-emerald-50" icon={Briefcase} />
          <MiniKpi label="Vues artisans" value={String(stats.vuesCumulees)} sub={`${stats.diffusees} demande(s) diffusée(s)`} tone="text-amber-600 bg-amber-50" icon={Eye} />
          <MiniKpi label="Propositions reçues" value={String(stats.propositionsRecues)} sub={`taux de réponse ${stats.tauxReponse} %`} tone="text-brand-700 bg-brand-50" icon={Send} />
        </div>
      )}

      {/* Modules */}
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[
          { icon: LayoutDashboard, title: "Tableau de bord", desc: "Récapitulatif de votre activité", href: "/espace-partenaire/tableau-de-bord" },
          { icon: FileStack, title: "Mes estimations", desc: `${count} projet(s) · vues & propositions`, href: "/espace-partenaire/estimations" },
          { icon: PlusCircle, title: "Nouvelle estimation", desc: "Chiffrage instantané pour un client", href: "/estimation" },
        ].map((m) => (
          <Link key={m.title} href={m.href}>
            <Card className="h-full transition hover:border-brand-600 hover:shadow-md">
              <CardContent className="flex items-center gap-3 p-4">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                  <m.icon className="h-5 w-5" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-slate-900">{m.title}</span>
                  <span className="block text-xs text-slate-500">{m.desc}</span>
                </span>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      {/* Fichier clients — section obligatoire pour les partenaires */}
      <Card className="mt-4">
        <CardContent className="p-5">
          <p className="flex items-center gap-2 font-semibold text-slate-900">
            <UserRound className="h-5 w-5 text-brand-700" /> Mes clients
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Enregistrez les coordonnées de vos clients : elles sont reprises sur les projets et
            estimations créés pour leur compte.
          </p>
          <div className="mt-4">
            <ClientsManager role="partenaire" />
          </div>
        </CardContent>
      </Card>

      <Card className="mt-4">
        <CardContent className="p-5 text-sm text-slate-600">
          <p className="flex items-center gap-2 font-semibold text-slate-900">
            <Briefcase className="h-5 w-5 text-brand-700" /> Vos droits de partenaire
          </p>
          <ul className="mt-3 space-y-1.5">
            <li>• Estimations pour vos clients <Badge variant="success">actif</Badge></li>
            <li>• Diffusion aux artisans <Badge variant="success">actif</Badge></li>
            <li>• Suivi des consultations et propositions <Badge variant="success">actif</Badge></li>
            <li>• Commission d'apport <Badge variant="neutral">paramétrable</Badge></li>
          </ul>
          <p className="mt-3 text-xs text-slate-400">
            Les droits sont configurés par profil de partenaire dans le back-office (RG-PART-01).
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function MiniKpi({
  label, value, sub, tone, icon: Icon,
}: { label: string; value: string; sub?: string; tone: string; icon: typeof Eye }) {
  return (
    <Card>
      <CardContent className="p-4">
        <span className={`mb-2 inline-flex h-9 w-9 items-center justify-center rounded-lg ${tone}`}>
          <Icon className="h-5 w-5" />
        </span>
        <p className="text-xs text-slate-500">{label}</p>
        <p className="text-xl font-bold text-slate-900">{value}</p>
        <p className="text-xs text-slate-400">{sub ?? " "}</p>
      </CardContent>
    </Card>
  );
}
