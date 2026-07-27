"use client";

/**
 * Tableau de bord artisan : pilotage de l'activité.
 *  - CA du mois / de l'année (factures émises − avoirs)
 *  - encaissements du mois, reste à encaisser, dépenses du mois
 *  - devis en cours / signés / taux de signature
 *  - mouvements bancaires (justificatifs) et dépenses récentes
 */
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Banknote,
  FileText,
  Paperclip,
  Receipt,
  ScanLine,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  chargerDepenses,
  chiffreAffaires,
  depensesPeriode,
  encaissements,
  resteAEncaisser,
  statsDevis,
  totalAvoirs,
  type Depense,
} from "@/services/comptabilite";
import { listerDocuments } from "@/services/documents-artisan";
import { justificatifsManquants, loadTransactions, type Transaction } from "@/services/artisan-settings";
import { formatEur } from "@/lib/utils";
import type { DevisArtisan } from "@/types/artisan";

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

export default function TableauDeBordPage() {
  const [docs, setDocs] = useState<DevisArtisan[]>([]);
  const [depenses, setDepenses] = useState<Depense[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);

  useEffect(() => {
    setDocs(listerDocuments());
    setDepenses(chargerDepenses());
    setTransactions(loadTransactions());
  }, []);

  const now = new Date();
  const annee = now.getFullYear();
  const mois = now.getMonth();

  const kpis = useMemo(() => {
    const caMois = chiffreAffaires(docs, annee, mois);
    const caAnnee = chiffreAffaires(docs, annee);
    const enc = encaissements(docs, annee, mois);
    const reste = resteAEncaisser(docs);
    const avoirsMois = totalAvoirs(docs, annee, mois);
    const depMois = depensesPeriode(depenses, annee, mois);
    return { caMois, caAnnee, enc, reste, avoirsMois, depMois, devis: statsDevis(docs) };
  }, [docs, depenses, annee, mois]);

  const manquants = justificatifsManquants(transactions);
  const facturesImpayees = docs.filter(
    (d) => d.kind === "facture" && ["envoye", "signe", "enregistre"].includes(d.statut)
  ).length;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Link href="/espace-artisan" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-700">
        <ArrowLeft className="h-4 w-4" /> Espace artisan
      </Link>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Tableau de bord</h1>
          <p className="text-sm text-slate-600">
            Activité de {MOIS[mois]} {annee} — avoirs déduits du chiffre d'affaires.
          </p>
        </div>
        <Link href="/espace-artisan/scanner">
          <Button variant="accent"><ScanLine className="h-4 w-4" /> Scanner une facturette</Button>
        </Link>
      </div>

      {/* KPI principaux */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            icon: TrendingUp,
            label: `CA de ${MOIS[mois]}`,
            value: formatEur(kpis.caMois),
            sub: kpis.avoirsMois > 0 ? `dont ${formatEur(kpis.avoirsMois)} d'avoirs déduits` : "factures − avoirs, TTC",
            tone: "text-emerald-600 bg-emerald-50",
          },
          {
            icon: Wallet,
            label: `CA ${annee}`,
            value: formatEur(kpis.caAnnee),
            sub: "cumul annuel TTC",
            tone: "text-brand-700 bg-brand-50",
          },
          {
            icon: Banknote,
            label: `Encaissements de ${MOIS[mois]}`,
            value: formatEur(kpis.enc),
            sub: "paiements clients reçus",
            tone: "text-emerald-600 bg-emerald-50",
          },
          {
            icon: TrendingDown,
            label: "Reste à encaisser",
            value: formatEur(kpis.reste),
            sub: `${facturesImpayees} facture(s) en attente`,
            tone: "text-amber-600 bg-amber-50",
          },
        ].map((k) => (
          <Card key={k.label}>
            <CardContent className="p-4">
              <span className={`mb-2 inline-flex h-9 w-9 items-center justify-center rounded-lg ${k.tone}`}>
                <k.icon className="h-5 w-5" />
              </span>
              <p className="text-xs text-slate-500">{k.label}</p>
              <p className="text-xl font-bold text-slate-900">{k.value}</p>
              <p className="text-xs text-slate-400">{k.sub}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Devis + dépenses */}
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
              <FileText className="h-5 w-5" />
            </span>
            <div>
              <p className="text-lg font-bold text-slate-900">{kpis.devis.enCours}</p>
              <p className="text-xs text-slate-500">devis en cours (envoyés / acceptés)</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <Receipt className="h-5 w-5" />
            </span>
            <div>
              <p className="text-lg font-bold text-slate-900">
                {kpis.devis.signes} <span className="text-sm font-medium text-slate-500">({kpis.devis.tauxSignature} %)</span>
              </p>
              <p className="text-xs text-slate-500">devis signés · taux de signature</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-red-50 text-red-500">
              <TrendingDown className="h-5 w-5" />
            </span>
            <div>
              <p className="text-lg font-bold text-slate-900">{formatEur(kpis.depMois)}</p>
              <p className="text-xs text-slate-500">dépenses de {MOIS[mois]} ({depenses.length} pièce(s))</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Rappels */}
      {(manquants.length > 0 || facturesImpayees > 0) && (
        <Card className="mt-4 border-amber-200 bg-amber-50/50">
          <CardContent className="flex flex-wrap items-center gap-3 p-4 text-sm text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {manquants.length > 0 && (
              <span>
                <strong>{manquants.length} mouvement(s) bancaire(s) sans justificatif</strong> — scannez
                les facturettes correspondantes.
              </span>
            )}
            {facturesImpayees > 0 && <span>{facturesImpayees} facture(s) à suivre pour encaissement.</span>}
            <Link href="/espace-artisan/scanner" className="ml-auto">
              <Button size="sm" variant="secondary"><ScanLine className="h-4 w-4" /> Scanner</Button>
            </Link>
          </CardContent>
        </Card>
      )}

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {/* Mouvements bancaires */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Banknote className="h-4 w-4 text-brand-700" /> Mouvements bancaires
            </CardTitle>
          </CardHeader>
          <CardContent>
            <table className="w-full text-sm">
              <tbody>
                {transactions.map((t) => (
                  <tr key={t.id} className="border-b border-slate-100 last:border-0">
                    <td className="py-2 text-xs text-slate-400">{new Date(t.date).toLocaleDateString("fr-FR")}</td>
                    <td className="max-w-44 truncate py-2 pl-2 text-slate-700">{t.libelle}</td>
                    <td className={`py-2 text-right font-medium ${t.montant < 0 ? "text-red-600" : "text-emerald-600"}`}>
                      {formatEur(t.montant)}
                    </td>
                    <td className="py-2 pl-3 text-right">
                      {t.justificatif ? (
                        <Badge variant="success"><Paperclip className="mr-1 h-3 w-3" />justifié</Badge>
                      ) : (
                        <Badge variant="warning">à justifier</Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Link href="/espace-artisan/parametres" className="mt-3 block text-xs text-brand-700 underline">
              Gérer la connexion bancaire et les justificatifs
            </Link>
          </CardContent>
        </Card>

        {/* Dépenses récentes */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Receipt className="h-4 w-4 text-brand-700" /> Dépenses récentes
            </CardTitle>
          </CardHeader>
          <CardContent>
            {depenses.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">
                Aucune dépense enregistrée — scannez vos facturettes pour alimenter la comptabilité.
              </p>
            ) : (
              <table className="w-full text-sm">
                <tbody>
                  {depenses.slice(0, 8).map((d) => (
                    <tr key={d.id} className="border-b border-slate-100 last:border-0">
                      <td className="py-2 text-xs text-slate-400">{new Date(d.date).toLocaleDateString("fr-FR")}</td>
                      <td className="py-2 pl-2">
                        <span className="text-slate-700">{d.fournisseur || d.libelle}</span>
                        <span className="block text-xs text-slate-400">{d.categorie}{d.source === "ocr" ? " · OCR" : ""}</span>
                      </td>
                      <td className="py-2 text-right font-medium text-red-600">−{formatEur(d.montant_ttc)}</td>
                      <td className="py-2 pl-3 text-right">
                        {d.transaction_id ? (
                          <Badge variant="success">rapprochée</Badge>
                        ) : (
                          <Badge variant="neutral">non rapprochée</Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
