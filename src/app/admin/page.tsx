"use client";

/**
 * Back-office administrateur — Phase 1 : supervision de la base de prix,
 * règles TVA, simulateur. Phases 2/3 : gestion utilisateurs/artisans/partenaires,
 * matching, commissions, blog, agents IA (tables prêtes côté schéma).
 */
import { useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Calculator, Database, FileSpreadsheet, Search, Settings2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { DEFAULT_VAT_RULES } from "@/calculateur/tva";
import { metierLabel, PRICE_BASE_VERSION } from "@/calculateur/moteur";
import { ouvrages, roomTypes, scenarios, METIERS } from "@/services/catalogue";
import { formatEur, formatPercent, UNIT_LABELS } from "@/lib/utils";

export default function AdminPage() {
  const [search, setSearch] = useState("");
  const [metier, setMetier] = useState("");

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return ouvrages.filter(
      (o) =>
        (!metier || o.metier === metier) &&
        (!q ||
          o.designation?.toLowerCase().includes(q) ||
          o.categorie?.toLowerCase().includes(q))
    );
  }, [search, metier]);

  const manualCount = ouvrages.filter(
    (o) => o.donnees_calcul.manual || o.unite_calcul_fourniture.manual
  ).length;
  const warningCount = ouvrages.filter((o) => o.warnings.length > 0).length;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Administration</h1>
          <p className="text-sm text-slate-600">
            Base de prix <Badge variant="neutral">{PRICE_BASE_VERSION}</Badge>
          </p>
        </div>
        <Link href="/estimation">
          <Button variant="outline"><Calculator className="h-4 w-4" /> Simulateur de devis</Button>
        </Link>
      </div>

      {/* Statistiques */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Ouvrages", value: ouvrages.length, icon: Database },
          { label: "Scénarios travaux", value: scenarios.length, icon: FileSpreadsheet },
          { label: "Types de pièces", value: roomTypes.length, icon: Settings2 },
          { label: "Points « manuel »", value: manualCount, icon: AlertTriangle, warn: true },
        ].map((s) => (
          <Card key={s.label}>
            <CardContent className="flex items-center gap-3 p-4">
              <span className={`flex h-10 w-10 items-center justify-center rounded-lg ${s.warn ? "bg-amber-50 text-amber-600" : "bg-brand-50 text-brand-700"}`}>
                <s.icon className="h-5 w-5" />
              </span>
              <span>
                <span className="block text-2xl font-bold text-slate-900">{s.value}</span>
                <span className="block text-xs text-slate-500">{s.label}</span>
              </span>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Règles TVA */}
      <Card className="mt-8">
        <CardHeader>
          <CardTitle>Moteur de TVA — table de décision (RG-TVA-01)</CardTitle>
        </CardHeader>
        <CardContent>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-500">
                <th className="py-2 font-medium">Règle</th>
                <th className="py-2 font-medium">Profil</th>
                <th className="py-2 font-medium">Nature</th>
                <th className="py-2 font-medium">Condition</th>
                <th className="py-2 text-right font-medium">Taux</th>
              </tr>
            </thead>
            <tbody>
              {DEFAULT_VAT_RULES.map((r) => (
                <tr key={r.id} className="border-b border-slate-100">
                  <td className="py-2 font-mono text-xs">{r.id}</td>
                  <td className="py-2">{r.profile}</td>
                  <td className="py-2">{r.nature}</td>
                  <td className="py-2 text-slate-500">{r.condition ?? "—"}</td>
                  <td className="py-2 text-right font-semibold">{formatPercent(r.rate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-slate-400">
            Éditable en production via la table vat_rules (Supabase) sans redéploiement.
          </p>
        </CardContent>
      </Card>

      {/* Base de prix */}
      <Card className="mt-8">
        <CardHeader>
          <CardTitle>Base de prix — ouvrages ({warningCount} avec avertissement d'import)</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="mb-4 flex flex-wrap gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                className="pl-9"
                placeholder="Rechercher une désignation, une catégorie…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Select className="w-64" value={metier} onChange={(e) => setMetier(e.target.value)}>
              <option value="">Tous les métiers</option>
              {METIERS.map((m) => (
                <option key={m.slug} value={m.slug}>{m.label}</option>
              ))}
            </Select>
          </div>
          <div className="max-h-[480px] overflow-auto rounded-lg border border-slate-200">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-slate-50">
                <tr className="text-left text-xs uppercase text-slate-500">
                  <th className="px-3 py-2 font-medium">Désignation</th>
                  <th className="px-3 py-2 font-medium">Métier / phase</th>
                  <th className="px-3 py-2 font-medium">Base pose</th>
                  <th className="px-3 py-2 font-medium">Base fourniture</th>
                  <th className="px-3 py-2 font-medium">Forfait</th>
                  <th className="px-3 py-2 text-right font-medium">PU HT</th>
                  <th className="px-3 py-2 text-right font-medium">Fourn.</th>
                </tr>
              </thead>
              <tbody>
                {filtered.slice(0, 100).map((o) => (
                  <tr key={o.id} className="border-t border-slate-100 align-top">
                    <td className="px-3 py-2">
                      <p className="font-medium text-slate-800">{o.designation}</p>
                      <p className="text-xs text-slate-400">{o.categorie}</p>
                      {(o.donnees_calcul.manual || o.warnings.length > 0) && (
                        <Badge variant="warning" className="mt-1">validation requise</Badge>
                      )}
                    </td>
                    <td className="px-3 py-2 text-xs text-slate-500">
                      {metierLabel(o.metier)}
                      <span className="block">{o.phase}</span>
                    </td>
                    <td className="px-3 py-2 text-xs text-slate-500">{o.donnees_calcul.raw ?? o.donnees_calcul.base}</td>
                    <td className="px-3 py-2 text-xs text-slate-500">{o.unite_calcul_fourniture.raw ?? o.unite_calcul_fourniture.base}</td>
                    <td className="px-3 py-2 text-xs text-slate-500">{o.type_forfait_raw ?? o.type_forfait}</td>
                    <td className="px-3 py-2 text-right">
                      {o.prix_unitaire_ht != null ? formatEur(o.prix_unitaire_ht) : "—"}
                      <span className="block text-xs text-slate-400">/ {UNIT_LABELS[o.unite_calcul] ?? o.unite_calcul}</span>
                    </td>
                    <td className="px-3 py-2 text-right">
                      {o.prix_fourniture_unitaire != null ? formatEur(o.prix_fourniture_unitaire) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {filtered.length > 100 && (
            <p className="mt-2 text-xs text-slate-400">{filtered.length - 100} ouvrages supplémentaires — affinez la recherche.</p>
          )}
          <p className="mt-3 text-xs text-slate-400">
            Import : scripts/import-base-prix.ts (Excel → JSON → Supabase, versionné). Modules
            Phase 2/3 : utilisateurs, vérification artisans, matching, commissions, abonnements,
            blog, agents IA.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
