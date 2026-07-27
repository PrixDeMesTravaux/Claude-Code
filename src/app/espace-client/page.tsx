"use client";

/**
 * Espace client — compte complet.
 *  - connexion / création de compte (tous profils) ;
 *  - dashboard : estimations, travaux en cours, reste à payer, échéance ;
 *  - suivi de chantier (frise + historique) côté client ;
 *  - factures & avoirs, paiement en ligne (démo), suivi financier.
 *
 * Mode démo : localStorage. Production : Supabase Auth + tables projects /
 * estimates / invoices / payments (RLS par utilisateur).
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Banknote, CalendarClock, CheckCircle2, CreditCard, FileText, Hammer,
  ReceiptText, TrendingUp, Wallet,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SuiviBadge } from "@/components/partenaire/statut-badge";
import {
  estimationsDuClient, financierChantier, FACTURE_TYPE_LABEL, METIER_LABEL,
  payerFactureEnLigne, SUIVI_LABEL,
} from "@/services/partenaire";
import {
  nomCompletCompte, TYPE_LABEL, sessionCourante,
  type CompteClient,
} from "@/services/auth-client";
import { formatEur } from "@/lib/utils";
import type { EstimationPartenaire, FactureClient } from "@/types/partenaire";

export default function EspaceClientPage() {
  const [compte, setCompte] = useState<CompteClient | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [ests, setEsts] = useState<EstimationPartenaire[]>([]);

  const recharger = useCallback((c: CompteClient | null) => {
    setCompte(c);
    setEsts(c ? estimationsDuClient(c.email) : []);
  }, []);

  useEffect(() => {
    recharger(sessionCourante());
    setLoaded(true);
  }, [recharger]);

  // La garde de l'espace (layout) redirige si non connecté ou mauvais type.
  if (!loaded || !compte) return null;

  return <Dashboard compte={compte} ests={ests} refresh={() => recharger(compte)} />;
}

/* --------------------------------- Dashboard --------------------------------- */

function Dashboard({
  compte, ests, refresh,
}: { compte: CompteClient; ests: EstimationPartenaire[]; refresh: () => void }) {
  const fins = useMemo(() => ests.map((e) => ({ e, f: financierChantier(e) })), [ests]);
  const enCours = ests.filter((e) => e.suivi && !["termine", "annule"].includes(e.suivi.statut));
  const resteTotal = fins.reduce((s, x) => s + x.f.resteTtc, 0);
  const toutesFactures = fins.flatMap(({ e, f }) => f.montantChantierTtc ? e.facturation.factures.map((fac) => ({ e, fac })) : []);
  const prochaine = fins
    .map((x) => x.f.prochaineEcheance)
    .filter(Boolean)
    .sort((a, b) => a!.echeance.localeCompare(b!.echeance))[0] ?? null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Bonjour {compte.prenom || nomCompletCompte(compte)}</h1>
          <p className="flex items-center gap-2 text-sm text-slate-600">
            Votre espace client <Badge variant="neutral">{TYPE_LABEL[compte.type]}</Badge>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/estimation"><Button variant="accent">Nouvelle estimation</Button></Link>
        </div>
      </div>

      {/* KPIs */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi icon={FileText} tone="bg-brand-50 text-brand-700" value={String(ests.length)} label="estimation(s)" />
        <Kpi icon={Hammer} tone="bg-amber-50 text-amber-600" value={String(enCours.length)} label="chantier(s) en cours" />
        <Kpi icon={Wallet} tone="bg-red-50 text-red-500" value={formatEur(resteTotal)} label="reste à payer" />
        <Kpi icon={CalendarClock} tone="bg-emerald-50 text-emerald-600" value={prochaine ? new Date(prochaine.echeance).toLocaleDateString("fr-FR") : "—"} label="prochaine échéance" />
      </div>

      {ests.length === 0 ? (
        <Card className="mt-6"><CardContent className="p-10 text-center text-sm text-slate-500">
          <FileText className="mx-auto mb-3 h-8 w-8 text-slate-300" />
          Aucune estimation rattachée à votre compte. Lancez une estimation — elle apparaîtra ici.
          <Link href="/estimation" className="mt-4 block"><Button>Estimer mes travaux</Button></Link>
        </CardContent></Card>
      ) : (
        <>
          {/* Mes estimations & chantiers */}
          <h2 className="mt-8 text-lg font-bold text-slate-900">Mes estimations & chantiers</h2>
          <div className="mt-3 space-y-3">
            {fins.map(({ e, f }) => (
              <Card key={e.id}><CardContent className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900">{e.nomProjet}</span>
                      {e.suivi ? <SuiviBadge statut={e.suivi.statut} /> : <Badge variant="neutral">Estimation</Badge>}
                    </div>
                    <p className="mt-0.5 text-sm text-slate-500">
                      {e.numero} · {new Date(e.creeLe).toLocaleDateString("fr-FR")}
                      {e.suivi ? ` · Artisan : ${e.suivi.artisanNom}` : ""}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {e.metiers.map((m) => <Badge key={m} variant="neutral">{METIER_LABEL(m)}</Badge>)}
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-extrabold text-brand-800">{formatEur(f.montantChantierTtc)}</p>
                    <p className="text-xs text-slate-400">TTC{e.suivi ? " · montant chantier" : " · estimation"}</p>
                  </div>
                </div>

                {/* Frise de suivi de chantier */}
                {e.suivi && <SuiviFrise statuts={["propose", "devis_envoye", "accepte", "en_cours", "termine"]} courant={e.suivi.statut} />}

                {/* Suivi financier + factures du chantier */}
                {e.facturation.factures.length > 0 && (
                  <div className="mt-4 rounded-lg border border-slate-100 p-4">
                    <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                      <Fin label="Chantier TTC" value={formatEur(f.montantChantierTtc)} />
                      <Fin label="Facturé" value={formatEur(f.factureTtc)} />
                      <Fin label="Payé" value={formatEur(f.payeTtc)} tone="text-emerald-600" />
                      <Fin label="Reste à payer" value={formatEur(f.resteTtc)} tone={f.resteTtc > 0 ? "text-red-500" : "text-slate-900"} />
                    </div>
                    <div className="mt-3 space-y-2">
                      {e.facturation.factures.map((fac) => (
                        <FactureLigne key={fac.id} fac={fac} onPay={() => { payerFactureEnLigne(e.id, fac.id); refresh(); }} />
                      ))}
                      {e.facturation.avoirs.map((av) => (
                        <div key={av.id} className="flex items-center justify-between rounded-lg bg-emerald-50/60 px-3 py-2 text-sm">
                          <span className="flex items-center gap-2 text-emerald-800">
                            <ReceiptText className="h-3.5 w-3.5" /> Avoir {av.numero} — {av.libelle}
                          </span>
                          <span className="font-medium text-emerald-700">+{formatEur(av.montantTtc)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent></Card>
            ))}
          </div>

          {/* Récap factures global */}
          <div className="mt-8 grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle className="flex items-center gap-2 text-sm"><ReceiptText className="h-4 w-4 text-brand-700" /> Toutes mes factures</CardTitle></CardHeader>
              <CardContent>
                {toutesFactures.length === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-400">Aucune facture pour le moment.</p>
                ) : (
                  <table className="w-full text-sm">
                    <tbody>
                      {toutesFactures.map(({ e, fac }) => (
                        <tr key={fac.id} className="border-b border-slate-50 last:border-0">
                          <td className="py-2">
                            <span className="font-medium text-slate-800">{fac.numero}</span>
                            <span className="block text-xs text-slate-400">{e.nomProjet} · {FACTURE_TYPE_LABEL[fac.type]}</span>
                          </td>
                          <td className="py-2 text-right font-medium text-slate-700">{formatEur(fac.montantTtc)}</td>
                          <td className="py-2 pl-3 text-right">
                            {fac.statut === "payee"
                              ? <Badge variant="success">payée</Badge>
                              : <Badge variant="warning">à payer</Badge>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="flex items-center gap-2 text-sm"><TrendingUp className="h-4 w-4 text-brand-700" /> Suivi financier</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-sm">
                <LigneFin label="Montant total des chantiers" value={formatEur(fins.reduce((s, x) => s + x.f.montantChantierTtc, 0))} />
                <LigneFin label="Total facturé" value={formatEur(fins.reduce((s, x) => s + x.f.factureTtc, 0))} />
                <LigneFin label="Total payé" value={formatEur(fins.reduce((s, x) => s + x.f.payeTtc, 0))} tone="text-emerald-600" />
                <LigneFin label="Avoirs" value={formatEur(fins.reduce((s, x) => s + x.f.avoirsTtc, 0))} />
                <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2 font-semibold">
                  <span>Reste à payer</span>
                  <span className={resteTotal > 0 ? "text-red-500" : "text-slate-900"}>{formatEur(resteTotal)}</span>
                </div>
                <p className="pt-2 text-xs text-slate-400">
                  Paiement en ligne sécurisé (démo). En production : Stripe / carte bancaire, virement SEPA.
                </p>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

/* --------------------------------- Sous-composants --------------------------------- */

function FactureLigne({ fac, onPay }: { fac: FactureClient; onPay: () => void }) {
  const payee = fac.statut === "payee";
  const enRetard = !payee && new Date(fac.echeance).getTime() < Date.now();
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm">
      <div className="min-w-0">
        <span className="font-medium text-slate-800">{fac.numero} — {FACTURE_TYPE_LABEL[fac.type]}</span>
        <span className="block text-xs text-slate-500">{fac.libelle}</span>
        <span className="block text-[11px] text-slate-400">
          Émise le {new Date(fac.emiseLe).toLocaleDateString("fr-FR")} · échéance {new Date(fac.echeance).toLocaleDateString("fr-FR")}
          {payee && fac.paiement ? ` · payée le ${new Date(fac.paiement.le).toLocaleDateString("fr-FR")} (${fac.paiement.mode.toUpperCase()})` : ""}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <span className="font-semibold text-slate-800">{formatEur(fac.montantTtc)}</span>
        {payee ? (
          <Badge variant="success"><CheckCircle2 className="mr-1 h-3 w-3" /> payée</Badge>
        ) : (
          <>
            {enRetard && <Badge variant="warning">en retard</Badge>}
            <Button size="sm" onClick={onPay}><CreditCard className="h-3.5 w-3.5" /> Payer en ligne</Button>
          </>
        )}
      </div>
    </div>
  );
}

function SuiviFrise({ statuts, courant }: { statuts: string[]; courant: string }) {
  if (courant === "annule") {
    return <p className="mt-4 rounded-lg bg-orange-50 p-2 text-sm text-orange-800">Chantier annulé.</p>;
  }
  const idx = statuts.indexOf(courant);
  return (
    <ol className="mt-4 flex flex-wrap items-center gap-1">
      {statuts.map((s, i) => {
        const done = idx >= i;
        return (
          <li key={s} className="flex items-center gap-1">
            <span className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${done ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-500"}`}>
              {done && <CheckCircle2 className="h-3 w-3" />} {SUIVI_LABEL[s as keyof typeof SUIVI_LABEL]}
            </span>
            {i < statuts.length - 1 && <span className={`h-px w-3 ${idx > i ? "bg-brand-500" : "bg-slate-200"}`} />}
          </li>
        );
      })}
    </ol>
  );
}

function Kpi({ icon: Icon, tone, value, label }: { icon: typeof Banknote; tone: string; value: string; label: string }) {
  return (
    <Card><CardContent className="p-4">
      <span className={`mb-2 inline-flex h-9 w-9 items-center justify-center rounded-lg ${tone}`}><Icon className="h-5 w-5" /></span>
      <p className="text-xl font-bold text-slate-900">{value}</p>
      <p className="text-xs text-slate-500">{label}</p>
    </CardContent></Card>
  );
}

function Fin({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div>
      <p className="text-xs text-slate-400">{label}</p>
      <p className={`font-bold ${tone ?? "text-slate-900"}`}>{value}</p>
    </div>
  );
}

function LigneFin({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-slate-600">{label}</span>
      <span className={`font-medium ${tone ?? "text-slate-900"}`}>{value}</span>
    </div>
  );
}
