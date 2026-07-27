"use client";

/**
 * Création / édition d'une fiche client — coordonnées complètes, reprises
 * obligatoirement sur les documents générés.
 */
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Select } from "@/components/ui/input";
import type { ClientContact } from "@/types/artisan";

const vide = (): Omit<ClientContact, "id"> => ({
  civilite: "M.",
  nom: "",
  prenom: "",
  entreprise: "",
  email: "",
  telephone: "",
  adresse: "",
  codePostal: "",
  ville: "",
});

export function ClientFormDialog({
  open,
  onClose,
  onSave,
  initial,
}: {
  open: boolean;
  onClose: () => void;
  onSave: (client: Omit<ClientContact, "id"> & { id?: string }) => void;
  initial?: ClientContact | null;
}) {
  const [form, setForm] = useState(vide());

  useEffect(() => {
    if (open) setForm(initial ? { ...initial } : vide());
  }, [open, initial]);

  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={initial ? "Modifier le client" : "Nouveau client"}
      className="max-w-lg"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Annuler</Button>
          <Button
            onClick={() => {
              onSave({ ...form, id: initial?.id });
              onClose();
            }}
            disabled={!form.nom.trim() && !form.entreprise?.trim()}
          >
            Enregistrer
          </Button>
        </div>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label>Civilité</Label>
          <Select value={form.civilite} onChange={(e) => set({ civilite: e.target.value })}>
            <option value="M.">M.</option>
            <option value="Mme">Mme</option>
            <option value="">—</option>
          </Select>
        </div>
        <div>
          <Label>Entreprise (optionnel)</Label>
          <Input value={form.entreprise ?? ""} onChange={(e) => set({ entreprise: e.target.value })} />
        </div>
        <div>
          <Label>Nom *</Label>
          <Input value={form.nom} onChange={(e) => set({ nom: e.target.value })} />
        </div>
        <div>
          <Label>Prénom</Label>
          <Input value={form.prenom ?? ""} onChange={(e) => set({ prenom: e.target.value })} />
        </div>
        <div>
          <Label>E-mail</Label>
          <Input type="email" value={form.email ?? ""} onChange={(e) => set({ email: e.target.value })} />
        </div>
        <div>
          <Label>Téléphone</Label>
          <Input type="tel" value={form.telephone ?? ""} onChange={(e) => set({ telephone: e.target.value })} />
        </div>
        <div className="sm:col-span-2">
          <Label>Adresse</Label>
          <Input value={form.adresse ?? ""} onChange={(e) => set({ adresse: e.target.value })} />
        </div>
        <div>
          <Label>Code postal</Label>
          <Input value={form.codePostal ?? ""} onChange={(e) => set({ codePostal: e.target.value })} />
        </div>
        <div>
          <Label>Ville</Label>
          <Input value={form.ville ?? ""} onChange={(e) => set({ ville: e.target.value })} />
        </div>
      </div>
    </Dialog>
  );
}
