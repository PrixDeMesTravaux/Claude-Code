"use client";

/**
 * Tableau de bord partenaire : récapitulatif de l'activité.
 *  - estimations réalisées, valeur totale estimée, demandes diffusées ;
 *  - consultations (vues) et propositions reçues, taux de réponse ;
 *  - dernières estimations et propositions récentes.
 */
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft, Briefcase, CheckCircle2, Eye, FileStack, Hammer, Mail, MessageSquareQuote,
  PlusCircle, Send, TrendingUp,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PropositionBadge, StatutBadge, SuiviBadge } from "@/components/partenaire/statut-badge";
import { estimationsDuPartenaire, METIER_LABEL, statsPartenaire } from "@/services/partenaire";
import { useAuth } from "@/components/auth/auth-provider";
import { formatEur } from "@/lib/utils";
import type { EstimationPartenaire } from "@/types/partenaire";

export default function TableauDeBordPartenairePage() {
  const { compte } = useAuth();
  const [list, setList] = useState<EstimationPartenaire[]>([]);

  useEffect(() => {
    setList(compte ? estimationsDuPartenaire(compte.email) : []);
  }, [compte]);

  const stats = useMemo(() => statsPartenaire(list), [list]);
  const dernieres = list.slice(0, 5);
  const propositions = useMemo(
    () =>
      list
        .flatMap((e) => e.propositions.map((p) => ({ p, e })))
        .sort((a, b) => b.p.recuLe.localeCompare(a.p.recuLe))
        .slice(0, 5),
    [list]
  );
  const suivis = useMemo(() => list.filter((e) => e.suivi), [list]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Link href="/espace-partenaire" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-700">
        <ArrowLeft className="h-4 w-4" /> Espace partenaire
      </Link>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Tableau de bord</h1>
          <p className="text-sm text-slate-600">Suivi de vos estimations et de la mise en relation.</p>
        </div>
        <Link href="/estimation">
          <Button variant="accent"><PlusCircle className="h-4 w-4" /> Nouvelle estimation</Button>
        </Link>
      </div>

      {/* KPI principaux */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi icon={FileStack} tone="text-brand-700 bg-brand-50" label="Estimations réalisées" value={String(stats.total)} sub={`${stats.diffusees} diffusée(s)`} />
        <Kpi icon={Briefcase} tone="text-emerald-600 bg-emerald-50" label="Valeur totale estimée" value={formatEur(stats.valeurTotaleTtc)} sub="TTC, cumulé" />
        <Kpi icon={Eye} tone="text-amber-600 bg-amber-50" label="Consultations artisans" value={String(stats.vuesCumulees)} sub="vues cumulées" />
        <Kpi icon={Send} tone="text-brand-700 bg-brand-50" label="Propositions reçues" value={String(stats.propositionsRecues)} sub={`taux de réponse ${stats.tauxReponse} %`} />
      </div>

      {/* Suivi des devis engagés */}
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Mini icon={Hammer} tone="bg-amber-50 text-amber-600" value={String(stats.devisEnCours)} label="devis en cours (accepté / travaux)" />
        <Mini icon={CheckCircle2} tone="bg-emerald-50 text-emerald-600" value={String(stats.chantiersTermines)} label="chantier(s) terminé(s)" />
        <Mini icon={Mail} tone="bg-brand-50 text-brand-700" value={String(stats.messagesNonLus)} label="message(s) non lu(s)" />
        <Mini icon={TrendingUp} tone="bg-emerald-50 text-emerald-600" value={stats.propositionMoyenneTtc > 0 ? formatEur(stats.propositionMoyenneTtc) : "—"} label="proposition moyenne (TTC)" />
      </div>

      {/* Suivi des chantiers engagés */}
      {suivis.length > 0 && (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Hammer className="h-4 w-4 text-brand-700" /> Suivi des chantiers engagés ({suivis.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {suivis.map((e) => {
                const nonLus = e.messages.filter((m) => m.auteur === "artisan" && !m.lu).length;
                return (
                  <Link key={e.id} href={`/espace-partenaire/estimations/${e.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 p-3 hover:border-brand-300">
                    <div className="min-w-0">
                      <span className="block truncate text-sm font-medium text-slate-800">{e.nomProjet}</span>
                      <span className="text-xs text-slate-500">{e.suivi!.artisanNom} · {METIER_LABEL(e.suivi!.metier)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {nonLus > 0 && <Badge variant="accent">{nonLus} nouveau(x)</Badge>}
                      <SuiviBadge statut={e.suivi!.statut} />
                      <span className="text-sm font-semibold text-brand-800">{formatEur(e.suivi!.montantTtc)}</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {/* Dernières estimations */}
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-sm">
              <FileStack className="h-4 w-4 text-brand-700" /> Dernières estimations
            </CardTitle>
            <Link href="/espace-partenaire/estimations" className="text-xs text-brand-700 underline">Tout voir</Link>
          </CardHeader>
          <CardContent>
            {dernieres.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">Aucune estimation.</p>
            ) : (
              <div className="space-y-2">
                {dernieres.map((e) => (
                  <Link key={e.id} href={`/espace-partenaire/estimations/${e.id}`} className="block rounded-lg border border-slate-100 p-3 hover:border-brand-300">
                    <div className="flex items-center justify-between gap-2">
                      <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-800">{e.nomProjet}</span>
                      <StatutBadge statut={e.statut} />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
                      <span>{e.clientNom || "—"} · {new Date(e.creeLe).toLocaleDateString("fr-FR")}</span>
                      <span className="font-semibold text-brand-800">{formatEur(e.totalTtc)}</span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Propositions récentes */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <MessageSquareQuote className="h-4 w-4 text-brand-700" /> Propositions récentes
            </CardTitle>
          </CardHeader>
          <CardContent>
            {propositions.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">Aucune proposition reçue.</p>
            ) : (
              <div className="space-y-2">
                {propositions.map(({ p, e }) => (
                  <Link key={p.id} href={`/espace-partenaire/estimations/${e.id}`} className="block rounded-lg border border-slate-100 p-3 hover:border-brand-300">
                    <div className="flex items-center justify-between gap-2">
                      <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-800">{p.artisanNom}</span>
                      <PropositionBadge statut={p.statut} />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
                      <span className="truncate">{METIER_LABEL(p.metier)} · {e.nomProjet}</span>
                      <span className="shrink-0 font-semibold text-brand-800">{formatEur(p.montantTtc)}</span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {list.length === 0 && (
        <Card className="mt-6 border-brand-200 bg-brand-50/40">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5 text-sm text-slate-700">
            <span>Commencez par réaliser une estimation pour un client — elle apparaîtra ici avec son suivi.</span>
            <Link href="/estimation"><Button size="sm"><PlusCircle className="h-4 w-4" /> Estimer</Button></Link>
          </CardContent>
        </Card>
      )}

      <p className="mt-6 flex items-center gap-1 text-xs text-slate-400">
        <Badge variant="neutral">démo</Badge>
        Données de démonstration incluses. En production : tables partner_estimates / estimate_views / artisan_proposals (RLS partenaire).
      </p>
    </div>
  );
}

function Kpi({
  icon: Icon, tone, label, value, sub,
}: { icon: typeof Eye; tone: string; label: string; value: string; sub: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <span className={`mb-2 inline-flex h-9 w-9 items-center justify-center rounded-lg ${tone}`}>
          <Icon className="h-5 w-5" />
        </span>
        <p className="text-xs text-slate-500">{label}</p>
        <p className="text-xl font-bold text-slate-900">{value}</p>
        <p className="text-xs text-slate-400">{sub}</p>
      </CardContent>
    </Card>
  );
}

function Mini({
  icon: Icon, tone, value, label,
}: { icon: typeof Eye; tone: string; value: string; label: string }) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <span className={`flex h-10 w-10 items-center justify-center rounded-lg ${tone}`}>
          <Icon className="h-5 w-5" />
        </span>
        <div>
          <p className="text-lg font-bold text-slate-900">{value}</p>
          <p className="text-xs text-slate-500">{label}</p>
        </div>
      </CardContent>
    </Card>
  );
}
