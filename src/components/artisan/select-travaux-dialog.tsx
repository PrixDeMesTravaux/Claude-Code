"use client";

/**
 * « Définir vos travaux » (v1 SelectTravauxDialog) : sélection d'ouvrages par
 * scénario, avec choix des pièces concernées par travail. Toutes les pièces
 * sont cochées par défaut ; chaque travail doit garder au moins une pièce.
 */
import { useMemo, useState } from "react";
import { Briefcase, ChevronDown, ChevronRight, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { scenarios } from "@/services/catalogue";
import { formatEur } from "@/lib/utils";
import type { ScenarioItem } from "@/types";
import type { PieceDevis } from "@/types/artisan";

export interface TravailSelectionne {
  item: ScenarioItem;
  scenarioName: string;
  pieces_concernees: string[];
}

export function SelectTravauxDialog({
  open,
  onClose,
  pieces,
  onValidate,
}: {
  open: boolean;
  onClose: () => void;
  pieces: PieceDevis[];
  onValidate: (travaux: TravailSelectionne[]) => void;
}) {
  const [search, setSearch] = useState("");
  const [openScenarios, setOpenScenarios] = useState<Record<string, boolean>>({});
  const [selection, setSelection] = useState<Map<string, TravailSelectionne>>(new Map());

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scenarios
      .map((s) => ({
        scenario: s,
        items: q
          ? s.items.filter(
              (i) =>
                i.designation?.toLowerCase().includes(q) ||
                i.description?.toLowerCase().includes(q) ||
                i.metier?.toLowerCase().includes(q) ||
                i.categorie?.toLowerCase().includes(q) ||
                s.name.toLowerCase().includes(q)
            )
          : s.items,
      }))
      .filter((s) => s.items.length > 0);
  }, [search]);

  const isOpen = (name: string) => (search ? true : (openScenarios[name] ?? false));

  const toggleTravail = (item: ScenarioItem, scenarioName: string) => {
    const key = `${scenarioName}-${item.id}`;
    const next = new Map(selection);
    if (next.has(key)) next.delete(key);
    else next.set(key, { item, scenarioName, pieces_concernees: pieces.map((p) => p.id) });
    setSelection(next);
  };

  const togglePiece = (key: string, pieceId: string) => {
    const next = new Map(selection);
    const t = next.get(key);
    if (!t) return;
    const pcs = t.pieces_concernees.includes(pieceId)
      ? t.pieces_concernees.filter((id) => id !== pieceId)
      : [...t.pieces_concernees, pieceId];
    next.set(key, { ...t, pieces_concernees: pcs });
    setSelection(next);
  };

  const sansPiece = [...selection.values()].some((t) => t.pieces_concernees.length === 0);

  const handleValidate = () => {
    if (sansPiece) return;
    onValidate([...selection.values()]);
    setSelection(new Map());
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={
        <span className="flex items-center gap-2">
          <Briefcase className="h-5 w-5 text-brand-700" /> Définir vos travaux
        </span>
      }
      className="max-w-4xl"
      footer={
        <div className="flex items-center justify-between">
          <p className="text-sm text-slate-500">
            {selection.size} travail{selection.size > 1 ? "x" : ""} sélectionné{selection.size > 1 ? "s" : ""}
            {sansPiece && <span className="ml-2 text-red-600">— chaque travail doit avoir au moins une pièce</span>}
          </p>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>Annuler</Button>
            <Button onClick={handleValidate} disabled={selection.size === 0 || sansPiece}>Valider</Button>
          </div>
        </div>
      }
    >
      <div className="relative mb-4">
        <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
        <Input
          className="pl-9"
          placeholder="Rechercher par mot-clé…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="space-y-2">
        {filtered.map(({ scenario, items }) => (
          <div key={scenario.id} className="rounded-lg border border-slate-200">
            <button
              className="flex w-full items-center justify-between px-4 py-2.5 text-left"
              onClick={() => setOpenScenarios((s) => ({ ...s, [scenario.name]: !isOpen(scenario.name) }))}
            >
              <span className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                {isOpen(scenario.name) ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                {scenario.name}
              </span>
              <Badge variant="neutral">{items.length} travaux</Badge>
            </button>
            {isOpen(scenario.name) && (
              <div className="space-y-2 border-t border-slate-100 p-3">
                {items.map((item) => {
                  const key = `${scenario.name}-${item.id}`;
                  const sel = selection.get(key);
                  return (
                    <div
                      key={key}
                      className={`rounded-lg border p-3 ${sel ? "border-brand-600 bg-brand-50/40" : "border-slate-200"}`}
                    >
                      <label className="flex cursor-pointer items-start gap-3">
                        <input
                          type="checkbox"
                          className="mt-1 h-4 w-4 accent-brand-700"
                          checked={!!sel}
                          onChange={() => toggleTravail(item, scenario.name)}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium text-slate-800">{item.designation}</span>
                          {item.description && (
                            <span className="mt-0.5 block text-xs text-slate-500">{item.description}</span>
                          )}
                          <span className="mt-1.5 flex flex-wrap gap-1.5">
                            <Badge variant="neutral">{item.metier}</Badge>
                            {item.categorie && <Badge variant="neutral">{item.categorie}</Badge>}
                            {item.prix_unitaire_ht != null && (
                              <Badge>{formatEur(item.prix_unitaire_ht)} / {item.unite_calcul}</Badge>
                            )}
                          </span>
                        </span>
                      </label>

                      {sel && pieces.length > 0 && (
                        <div className="mt-3 border-t border-slate-100 pt-3">
                          <p className="mb-2 text-xs font-medium text-slate-600">Pièces concernées :</p>
                          <div className="flex flex-wrap gap-2">
                            {pieces.map((p) => (
                              <label
                                key={p.id}
                                className="flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs"
                              >
                                <input
                                  type="checkbox"
                                  className="h-3.5 w-3.5 accent-brand-700"
                                  checked={sel.pieces_concernees.includes(p.id)}
                                  onChange={() => togglePiece(key, p.id)}
                                />
                                {p.nom}
                              </label>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </div>
    </Dialog>
  );
}
