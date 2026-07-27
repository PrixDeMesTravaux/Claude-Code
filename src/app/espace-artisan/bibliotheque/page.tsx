"use client";

/**
 * Bibliothèque artisan (v1 BibliothequeView) : base plateforme + ouvrages
 * personnels, groupés par métier (sections repliables), recherche
 * multi-champs, CRUD des ouvrages personnels.
 */
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ChevronDown, ChevronRight, ExternalLink, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { OuvrageFormDialog } from "@/components/artisan/ouvrage-form-dialog";
import { metierLabel } from "@/calculateur/moteur";
import {
  deleteArticlePersonnel,
  filtrerOuvrages,
  getBibliotheque,
  grouperParMetier,
  isArticlePersonnel,
  saveArticlePersonnel,
} from "@/services/bibliotheque";
import { formatEur, UNIT_LABELS } from "@/lib/utils";
import type { Ouvrage } from "@/types";

export default function BibliothequePage() {
  const [ouvrages, setOuvrages] = useState<Ouvrage[]>([]);
  const [search, setSearch] = useState("");
  const [openMetiers, setOpenMetiers] = useState<Record<string, boolean>>({});
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Ouvrage | null>(null);

  useEffect(() => {
    setOuvrages(getBibliotheque());
  }, []);

  const filtered = useMemo(() => filtrerOuvrages(ouvrages, search), [ouvrages, search]);
  const groupes = useMemo(() => grouperParMetier(filtered), [filtered]);

  // En recherche, toutes les sections s'ouvrent (v1)
  const isOpen = (metier: string) => (search ? true : (openMetiers[metier] ?? false));

  const handleSave = (o: Ouvrage) => {
    saveArticlePersonnel(o);
    setOuvrages(getBibliotheque());
  };

  const handleDelete = (o: Ouvrage) => {
    deleteArticlePersonnel(o.id);
    setOuvrages(getBibliotheque());
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Link href="/espace-artisan" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-700">
        <ArrowLeft className="h-4 w-4" /> Espace artisan
      </Link>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Bibliothèque d'ouvrages</h1>
          <p className="text-sm text-slate-600">
            {ouvrages.length} ouvrages — base PrixDeMesTravaux + vos ouvrages personnels
          </p>
        </div>
        <Button onClick={() => { setEditing(null); setFormOpen(true); }}>
          <Plus className="h-4 w-4" /> Nouvel ouvrage
        </Button>
      </div>

      <div className="relative mt-6">
        <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
        <Input
          className="pl-9"
          placeholder="Rechercher par désignation, métier, catégorie, description…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="mt-6 space-y-3">
        {groupes.map(([metier, list]) => (
          <Card key={metier}>
            <button
              className="flex w-full items-center justify-between px-5 py-3 text-left"
              onClick={() => setOpenMetiers((s) => ({ ...s, [metier]: !isOpen(metier) }))}
            >
              <span className="flex items-center gap-2 font-semibold text-slate-900">
                {isOpen(metier) ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                {metierLabel(metier)}
              </span>
              <Badge variant="neutral">{list.length} ouvrages</Badge>
            </button>
            {isOpen(metier) && (
              <CardContent className="border-t border-slate-100 p-0">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                      <th className="px-4 py-2 font-medium">Désignation</th>
                      <th className="hidden px-3 py-2 font-medium lg:table-cell">Base de calcul</th>
                      <th className="hidden px-3 py-2 font-medium md:table-cell">Forfait</th>
                      <th className="px-3 py-2 text-right font-medium">MO €/h</th>
                      <th className="px-3 py-2 text-right font-medium">Temps</th>
                      <th className="px-3 py-2 text-right font-medium">Fourn.</th>
                      <th className="px-3 py-2 text-right font-medium">PV HT</th>
                      <th className="w-20 px-3 py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((o) => {
                      const perso = isArticlePersonnel(o);
                      return (
                        <tr key={o.id} className="border-t border-slate-100 align-top">
                          <td className="px-4 py-2">
                            <p className="font-medium text-slate-800">
                              {o.designation}
                              {perso && <Badge className="ml-2">perso</Badge>}
                              {(o.donnees_calcul?.manual || o.warnings.length > 0) && (
                                <Badge variant="warning" className="ml-2">manuel</Badge>
                              )}
                            </p>
                            <p className="text-xs text-slate-400">{o.categorie} · {o.phase}</p>
                          </td>
                          <td className="hidden px-3 py-2 text-xs text-slate-500 lg:table-cell">
                            {o.donnees_calcul?.raw ?? o.donnees_calcul?.base}
                          </td>
                          <td className="hidden px-3 py-2 text-xs text-slate-500 md:table-cell">
                            {o.type_forfait === "fourniture_et_pose" ? "F&P obligatoire" : "F et/ou P"}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {o.cout_main_oeuvre != null ? formatEur(o.cout_main_oeuvre) : "—"}
                          </td>
                          <td className="px-3 py-2 text-right text-slate-500">
                            {o.temps_pose != null ? `${o.temps_pose} h` : "—"}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {o.prix_fourniture_unitaire != null ? formatEur(o.prix_fourniture_unitaire) : "—"}
                            {o.fourniture_url && (
                              <a href={o.fourniture_url} target="_blank" rel="noreferrer" className="ml-1 inline-block align-middle text-brand-600">
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {o.prix_unitaire_ht != null ? formatEur(o.prix_unitaire_ht) : "—"}
                            <span className="block text-xs text-slate-400">/ {UNIT_LABELS[o.unite_calcul] ?? o.unite_calcul}</span>
                          </td>
                          <td className="px-3 py-2 text-right">
                            {perso && (
                              <span className="inline-flex gap-1">
                                <button
                                  className="rounded p-1 text-slate-400 hover:text-brand-700"
                                  onClick={() => { setEditing(o); setFormOpen(true); }}
                                  aria-label="Modifier"
                                >
                                  <Pencil className="h-4 w-4" />
                                </button>
                                <button
                                  className="rounded p-1 text-slate-400 hover:text-red-600"
                                  onClick={() => handleDelete(o)}
                                  aria-label="Supprimer"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </CardContent>
            )}
          </Card>
        ))}
        {groupes.length === 0 && (
          <Card>
            <CardContent className="p-8 text-center text-sm text-slate-500">
              Aucun ouvrage ne correspond à votre recherche.
            </CardContent>
          </Card>
        )}
      </div>

      <OuvrageFormDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSave={handleSave}
        initial={editing}
      />
    </div>
  );
}
