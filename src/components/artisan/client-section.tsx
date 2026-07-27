"use client";

/**
 * Section client de l'éditeur (obligatoire) : sélection dans le fichier
 * clients, création rapide, et adresse du chantier si différente.
 */
import { useEffect, useState } from "react";
import { UserPlus, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { ClientFormDialog } from "@/components/artisan/client-form-dialog";
import { adresseComplete, chargerClients, nomComplet, sauvegarderClient } from "@/services/clients-artisan";
import type { AdresseChantier, ClientContact } from "@/types/artisan";

export function ClientSection({
  client,
  adresseChantier,
  chantierIdentique,
  onChange,
}: {
  client: ClientContact | null | undefined;
  adresseChantier: AdresseChantier | null | undefined;
  chantierIdentique: boolean;
  onChange: (patch: {
    client?: ClientContact | null;
    adresse_chantier?: AdresseChantier | null;
    chantier_identique?: boolean;
  }) => void;
}) {
  const [clients, setClients] = useState<ClientContact[]>([]);
  const [formOpen, setFormOpen] = useState(false);

  useEffect(() => {
    setClients(chargerClients("artisan"));
  }, []);

  const chantier = adresseChantier ?? {};

  return (
    <Card className={client ? "" : "border-amber-300 bg-amber-50/30"}>
      <CardContent className="p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-56 flex-1">
            <Label className="flex items-center gap-1.5">
              <UserRound className="h-4 w-4 text-brand-700" /> Client *
              {!client && <Badge variant="warning">obligatoire sur le document</Badge>}
            </Label>
            <Select
              value={client?.id ?? ""}
              onChange={(e) => {
                const c = clients.find((x) => x.id === e.target.value) ?? null;
                onChange({ client: c });
              }}
            >
              <option value="">— Sélectionner un client —</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>{nomComplet(c)}</option>
              ))}
            </Select>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setFormOpen(true)}>
            <UserPlus className="h-4 w-4" /> Nouveau client
          </Button>
        </div>

        {client && (
          <p className="mt-2 text-xs text-slate-500">
            {adresseComplete(client) || "Adresse non renseignée"}
            {client.telephone && ` · ${client.telephone}`}
            {client.email && ` · ${client.email}`}
          </p>
        )}

        <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            className="h-4 w-4 accent-brand-700"
            checked={!chantierIdentique}
            onChange={(e) =>
              onChange({
                chantier_identique: !e.target.checked,
                adresse_chantier: e.target.checked ? chantier : null,
              })
            }
          />
          Adresse du chantier différente de celle du client
        </label>

        {!chantierIdentique && (
          <div className="mt-3 grid gap-3 sm:grid-cols-[2fr_1fr_1fr]">
            <div>
              <Label className="text-xs">Adresse du chantier</Label>
              <Input
                className="h-9"
                value={chantier.adresse ?? ""}
                onChange={(e) => onChange({ adresse_chantier: { ...chantier, adresse: e.target.value } })}
              />
            </div>
            <div>
              <Label className="text-xs">Code postal</Label>
              <Input
                className="h-9"
                value={chantier.codePostal ?? ""}
                onChange={(e) => onChange({ adresse_chantier: { ...chantier, codePostal: e.target.value } })}
              />
            </div>
            <div>
              <Label className="text-xs">Ville</Label>
              <Input
                className="h-9"
                value={chantier.ville ?? ""}
                onChange={(e) => onChange({ adresse_chantier: { ...chantier, ville: e.target.value } })}
              />
            </div>
          </div>
        )}

        <ClientFormDialog
          open={formOpen}
          onClose={() => setFormOpen(false)}
          onSave={(c) => {
            const { clients: next, client: complet } = sauvegarderClient(c, "artisan");
            setClients(next);
            onChange({ client: complet });
          }}
        />
      </CardContent>
    </Card>
  );
}
