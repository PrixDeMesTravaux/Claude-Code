"use client";

/**
 * Sélecteur d'ouvrage depuis la bibliothèque, utilisé dans l'éditeur de devis
 * (v1 : panneau bibliothèque + OuvrageAutocomplete). L'ajout pré-remplit la
 * ligne avec présélection des pièces, surfaces et fourniture.
 */
import { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Plus, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/input";
import { metierLabel } from "@/calculateur/moteur";
import { filtrerOuvrages, getBibliotheque, grouperParMetier, isArticlePersonnel } from "@/services/bibliotheque";
import { METIERS } from "@/services/catalogue";
import { formatEur, UNIT_LABELS } from "@/lib/utils";
import type { Ouvrage } from "@/types";

export function BibliothequePicker({
  open,
  onClose,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (ouvrage: Ouvrage) => void;
}) {
  const [ouvrages, setOuvrages] = useState<Ouvrage[]>([]);
  const [search, setSearch] = useState("");
  const [metier, setMetier] = useState("tous");
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (open) setOuvrages(getBibliotheque());
  }, [open]);

  const filtered = useMemo(() => {
    let list = ouvrages;
    if (metier !== "tous") list = list.filter((o) => o.metier === metier);
    return filtrerOuvrages(list, search);
  }, [ouvrages, search, metier]);

  const groupes = useMemo(() => grouperParMetier(filtered), [filtered]);
  const isOpen = (m: string) => (search || metier !== "tous" ? true : (openGroups[m] ?? false));

  return (
    <Dialog open={open} onClose={onClose} title="Ajouter depuis la bibliothèque" className="max-w-4xl">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <Input
            className="pl-9"
            placeholder="Rechercher un ouvrage…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            autoFocus
          />
        </div>
        <Select className="sm:w-64" value={metier} onChange={(e) => setMetier(e.target.value)}>
          <option value="tous">Tous les métiers</option>
          {METIERS.map((m) => (
            <option key={m.slug} value={m.slug}>{m.label}</option>
          ))}
        </Select>
      </div>

      <div className="space-y-2">
        {groupes.map(([m, list]) => (
          <div key={m} className="rounded-lg border border-slate-200">
            <button
              className="flex w-full items-center justify-between px-4 py-2.5 text-left"
              onClick={() => setOpenGroups((s) => ({ ...s, [m]: !isOpen(m) }))}
            >
              <span className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                {isOpen(m) ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                {metierLabel(m)}
              </span>
              <Badge variant="neutral">{list.length}</Badge>
            </button>
            {isOpen(m) && (
              <ul className="border-t border-slate-100">
                {list.map((o) => (
                  <li
                    key={o.id}
                    className="flex items-start justify-between gap-3 border-b border-slate-50 px-4 py-2.5 last:border-0 hover:bg-brand-50/40"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800">
                        {o.designation}
                        {isArticlePersonnel(o) && <Badge className="ml-2">perso</Badge>}
                      </p>
                      <p className="text-xs text-slate-400">
                        {o.categorie} · {o.donnees_calcul?.raw ?? o.donnees_calcul?.base} ·{" "}
                        {o.type_forfait === "fourniture_et_pose" ? "F&P obligatoire" : "F et/ou P"}
                      </p>
                      <p className="text-xs text-slate-500">
                        {(o.cout_main_oeuvre ?? 0) > 0 && (o.temps_pose ?? 0) > 0
                          ? `MO ${formatEur((o.cout_main_oeuvre ?? 0) * (o.temps_pose ?? 0))}/${UNIT_LABELS[o.unite_calcul] ?? o.unite_calcul}`
                          : o.prix_unitaire_ht
                            ? `${formatEur(o.prix_unitaire_ht)}/${UNIT_LABELS[o.unite_calcul] ?? o.unite_calcul}`
                            : ""}
                        {o.prix_fourniture_unitaire ? ` + fourniture ${formatEur(o.prix_fourniture_unitaire)}` : ""}
                      </p>
                    </div>
                    <Button size="sm" variant="secondary" onClick={() => onPick(o)}>
                      <Plus className="h-3.5 w-3.5" /> Ajouter
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
        {groupes.length === 0 && (
          <p className="py-8 text-center text-sm text-slate-500">Aucun ouvrage trouvé.</p>
        )}
      </div>
    </Dialog>
  );
}
