"use client";

/**
 * Gestion des pièces du devis (v1 PiecesManagerDialog) : nom, type,
 * dimensions ; surfaces, périmètre et volume recalculés en direct. Les
 * changements de dimensions déclenchent le recalcul des lignes concernées.
 */
import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Select } from "@/components/ui/input";
import { computePieceMetrics, makePiece } from "@/calculateur/artisan";
import { roomTypes } from "@/services/catalogue";
import { formatQty } from "@/lib/utils";
import type { PieceDevis } from "@/types/artisan";

export function PiecesManagerDialog({
  open,
  onClose,
  pieces,
  onChange,
}: {
  open: boolean;
  onClose: () => void;
  pieces: PieceDevis[];
  onChange: (pieces: PieceDevis[]) => void;
}) {
  const [local, setLocal] = useState<PieceDevis[]>(pieces);

  useEffect(() => {
    if (open) setLocal(pieces.map((p) => ({ ...p, ...computePieceMetrics(p) })));
  }, [open, pieces]);

  const update = (id: string, field: keyof PieceDevis, value: string | number) => {
    setLocal((list) =>
      list.map((p) => {
        if (p.id !== id) return p;
        const updated = { ...p, [field]: value };
        if (field === "longueur" || field === "largeur" || field === "hauteur") {
          Object.assign(updated, computePieceMetrics(updated));
        }
        return updated;
      })
    );
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Gestion des pièces du devis"
      className="max-w-4xl"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Annuler</Button>
          <Button onClick={() => { onChange(local); onClose(); }}>Enregistrer</Button>
        </div>
      }
    >
      <div className="space-y-4">
        {local.map((piece) => (
          <div key={piece.id} className="rounded-lg border border-slate-200 bg-slate-50/50 p-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
              <div className="col-span-2">
                <Label className="text-xs">Nom de la pièce</Label>
                <Input
                  className="h-9"
                  value={piece.nom}
                  onChange={(e) => update(piece.id, "nom", e.target.value)}
                />
              </div>
              <div>
                <Label className="text-xs">Type</Label>
                <Select
                  className="h-9"
                  value={piece.type}
                  onChange={(e) => update(piece.id, "type", e.target.value)}
                >
                  {roomTypes.map((rt) => (
                    <option key={rt.id} value={rt.id}>{rt.label}</option>
                  ))}
                  <option value="autre">Autre</option>
                </Select>
              </div>
              {(["longueur", "largeur", "hauteur"] as const).map((f) => (
                <div key={f}>
                  <Label className="text-xs capitalize">{f} (m)</Label>
                  <Input
                    className="h-9"
                    type="number"
                    step={0.1}
                    min={0}
                    value={piece[f] || ""}
                    onChange={(e) => update(piece.id, f, parseFloat(e.target.value) || 0)}
                  />
                </div>
              ))}
            </div>
            <div className="mt-3 flex items-center justify-between">
              <div className="grid flex-1 grid-cols-2 gap-2 rounded bg-white p-2 text-xs text-slate-500 sm:grid-cols-5">
                <span><strong>Sol :</strong> {formatQty(piece.surface)} m²</span>
                <span><strong>Murs :</strong> {formatQty(piece.surfaceMurs)} m²</span>
                <span><strong>Plafond :</strong> {formatQty(piece.surfacePlafond)} m²</span>
                <span><strong>Périm. :</strong> {formatQty(piece.perimetre)} ml</span>
                <span><strong>Volume :</strong> {formatQty(piece.volume)} m³</span>
              </div>
              <button
                className="ml-3 rounded p-2 text-slate-400 hover:text-red-600"
                onClick={() => setLocal((l) => l.filter((p) => p.id !== piece.id))}
                aria-label="Supprimer la pièce"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}

        <Button
          variant="secondary"
          className="w-full"
          onClick={() => setLocal((l) => [...l, makePiece({ nom: `Pièce ${l.length + 1}` })])}
        >
          <Plus className="h-4 w-4" /> Ajouter une pièce
        </Button>
      </div>
    </Dialog>
  );
}
