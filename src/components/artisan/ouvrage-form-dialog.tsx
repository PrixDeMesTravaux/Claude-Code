"use client";

/**
 * Création / édition d'un ouvrage personnel de la bibliothèque artisan
 * (v1 CreateOuvrageDialog / EditOuvrageDialog). Respecte la même logique de
 * calcul que la base plateforme : données de calcul, unité de calcul
 * fourniture, type de forfait, temps de pose, coût main-d'œuvre.
 */
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { METIERS } from "@/services/catalogue";
import { SOURCE_ARTISAN } from "@/services/bibliotheque";
import type { Ouvrage, QuantityBase, QuantityRule, TypeForfait } from "@/types";

const BASES_CALCUL: { value: QuantityBase; label: string; manual?: boolean }[] = [
  { value: "surface_sol", label: "Surface sol" },
  { value: "surface_murs", label: "Surface murs" },
  { value: "surface_plafond", label: "Surface plafond" },
  { value: "surface_murs_plafond", label: "Surface murs + plafonds" },
  { value: "perimetre", label: "Périmètre" },
  { value: "par_piece", label: "1 par pièce" },
  { value: "par_projet", label: "1 par projet" },
  { value: "temps_estime", label: "Temps estimé des travaux", manual: true },
  { value: "manuel", label: "Manuel (quantité saisie)", manual: true },
];

const UNITES = ["u", "m2", "m3", "ml", "fft", "fft_j", "ens", "marche"];

function ruleFor(base: QuantityBase): QuantityRule {
  const def = BASES_CALCUL.find((b) => b.value === base);
  return { base, multiplier: 1, manual: def?.manual ?? false, raw: def?.label ?? base };
}

interface FormState {
  designation: string;
  description: string;
  metier: string;
  unite_calcul: string;
  prix_unitaire_ht: number;
  cout_main_oeuvre: number;
  temps_pose: number;
  prix_fourniture_unitaire: number;
  fourniture_label: string;
  base_calcul: QuantityBase;
  base_fourniture: QuantityBase;
  type_forfait: TypeForfait;
}

const emptyForm = (): FormState => ({
  designation: "",
  description: "",
  metier: "plomberie",
  unite_calcul: "u",
  prix_unitaire_ht: 0,
  cout_main_oeuvre: 0,
  temps_pose: 0,
  prix_fourniture_unitaire: 0,
  fourniture_label: "",
  base_calcul: "surface_sol",
  base_fourniture: "surface_sol",
  type_forfait: "fourniture_et_ou_pose",
});

export function OuvrageFormDialog({
  open,
  onClose,
  onSave,
  initial,
}: {
  open: boolean;
  onClose: () => void;
  onSave: (ouvrage: Ouvrage) => void;
  /** Ouvrage à éditer, ou pré-remplissage depuis une ligne du devis. */
  initial?: Partial<Ouvrage> | null;
}) {
  const [form, setForm] = useState<FormState>(emptyForm());

  useEffect(() => {
    if (!open) return;
    if (initial) {
      setForm({
        designation: initial.designation ?? "",
        description: initial.description ?? "",
        metier: initial.metier ?? "plomberie",
        unite_calcul: initial.unite_calcul ?? "u",
        prix_unitaire_ht: initial.prix_unitaire_ht ?? 0,
        cout_main_oeuvre: initial.cout_main_oeuvre ?? 0,
        temps_pose: initial.temps_pose ?? 0,
        prix_fourniture_unitaire: initial.prix_fourniture_unitaire ?? 0,
        fourniture_label: initial.fourniture_label ?? "",
        base_calcul: initial.donnees_calcul?.base ?? "surface_sol",
        base_fourniture: initial.unite_calcul_fourniture?.base ?? "surface_sol",
        type_forfait: initial.type_forfait ?? "fourniture_et_ou_pose",
      });
    } else {
      setForm(emptyForm());
    }
  }, [open, initial]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const handleSave = () => {
    if (!form.designation.trim()) return;
    const ouvrage: Ouvrage = {
      id: initial?.id?.startsWith("perso-")
        ? initial.id
        : `perso-${Date.now().toString(36)}`,
      source: SOURCE_ARTISAN,
      phase: initial?.phase ?? "Ouvrages",
      metier: form.metier,
      metier_label: METIERS.find((m) => m.slug === form.metier)?.label ?? form.metier,
      categorie: initial?.categorie ?? "Mes ouvrages",
      designation: form.designation.trim(),
      description: form.description.trim() || null,
      unite_calcul: form.unite_calcul as Ouvrage["unite_calcul"],
      unite_calcul_raw: form.unite_calcul,
      prix_unitaire_ht: form.prix_unitaire_ht || null,
      donnees_calcul: ruleFor(form.base_calcul),
      temps_pose: form.temps_pose || null,
      cout_main_oeuvre: form.cout_main_oeuvre || null,
      fourniture_label: form.fourniture_label.trim() || null,
      fourniture_url: initial?.fourniture_url ?? null,
      prix_fourniture_unitaire: form.prix_fourniture_unitaire || null,
      unite_calcul_fourniture: ruleFor(form.base_fourniture),
      type_forfait: form.type_forfait,
      type_forfait_raw:
        form.type_forfait === "fourniture_et_pose" ? "fourniture et pose" : "fourniture et/ou pose",
      visibilite_fourniture: false,
      photo_produit: null,
      warnings: [],
    };
    onSave(ouvrage);
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={initial?.id ? "Modifier l'ouvrage" : "Nouvel ouvrage"}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Annuler</Button>
          <Button onClick={handleSave} disabled={!form.designation.trim()}>Enregistrer</Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label>Désignation *</Label>
            <Input value={form.designation} onChange={(e) => set("designation", e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <Label>Description</Label>
            <Textarea
              className="min-h-16"
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
            />
          </div>
          <div>
            <Label>Métier</Label>
            <Select value={form.metier} onChange={(e) => set("metier", e.target.value)}>
              {METIERS.map((m) => (
                <option key={m.slug} value={m.slug}>{m.label}</option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Unité de vente</Label>
            <Select value={form.unite_calcul} onChange={(e) => set("unite_calcul", e.target.value)}>
              {UNITES.map((u) => (
                <option key={u} value={u}>{u}</option>
              ))}
            </Select>
          </div>
        </div>

        <div className="rounded-lg bg-slate-50 p-4">
          <p className="mb-3 text-sm font-semibold text-slate-700">Main-d'œuvre (pose)</p>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <Label>Coût MO (€/h)</Label>
              <Input
                type="number" step={0.5} min={0}
                value={form.cout_main_oeuvre || ""}
                onChange={(e) => set("cout_main_oeuvre", parseFloat(e.target.value) || 0)}
              />
            </div>
            <div>
              <Label>Temps de pose (h/unité)</Label>
              <Input
                type="number" step={0.05} min={0}
                value={form.temps_pose || ""}
                onChange={(e) => set("temps_pose", parseFloat(e.target.value) || 0)}
              />
            </div>
            <div>
              <Label>Prix de vente HT (repli)</Label>
              <Input
                type="number" step={0.5} min={0}
                value={form.prix_unitaire_ht || ""}
                onChange={(e) => set("prix_unitaire_ht", parseFloat(e.target.value) || 0)}
              />
            </div>
            <div className="sm:col-span-3">
              <Label>Données de calcul (quantité de pose)</Label>
              <Select value={form.base_calcul} onChange={(e) => set("base_calcul", e.target.value as FormState["base_calcul"])}>
                {BASES_CALCUL.map((b) => (
                  <option key={b.value} value={b.value}>{b.label}</option>
                ))}
              </Select>
            </div>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Prix unitaire dans le devis = temps de pose × coût MO (+ fourniture si incluse).
            Le prix de vente HT sert de repli si MO/temps absents.
          </p>
        </div>

        <div className="rounded-lg bg-slate-50 p-4">
          <p className="mb-3 text-sm font-semibold text-slate-700">Fourniture</p>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <Label>Libellé fourniture</Label>
              <Input value={form.fourniture_label} onChange={(e) => set("fourniture_label", e.target.value)} />
            </div>
            <div>
              <Label>Prix fourniture (€/unité)</Label>
              <Input
                type="number" step={0.1} min={0}
                value={form.prix_fourniture_unitaire || ""}
                onChange={(e) => set("prix_fourniture_unitaire", parseFloat(e.target.value) || 0)}
              />
            </div>
            <div>
              <Label>Unité de calcul fourniture</Label>
              <Select value={form.base_fourniture} onChange={(e) => set("base_fourniture", e.target.value as FormState["base_fourniture"])}>
                {BASES_CALCUL.map((b) => (
                  <option key={b.value} value={b.value}>{b.label}</option>
                ))}
              </Select>
            </div>
            <div className="sm:col-span-3">
              <Label>Type de forfait</Label>
              <Select value={form.type_forfait} onChange={(e) => set("type_forfait", e.target.value as TypeForfait)}>
                <option value="fourniture_et_ou_pose">Fourniture et/ou pose (fourniture décochable)</option>
                <option value="fourniture_et_pose">Fourniture et pose (fourniture obligatoire)</option>
              </Select>
            </div>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
