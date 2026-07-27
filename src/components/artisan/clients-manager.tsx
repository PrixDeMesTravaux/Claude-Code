"use client";

/**
 * Gestion du fichier clients — section obligatoire pour artisans et
 * partenaires : coordonnées complètes, reprises sur les documents générés.
 */
import { useEffect, useState } from "react";
import { Mail, MapPin, Pencil, Phone, Plus, Search, Trash2, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ClientFormDialog } from "@/components/artisan/client-form-dialog";
import {
  adresseComplete,
  chargerClients,
  nomComplet,
  sauvegarderClient,
  supprimerClient,
} from "@/services/clients-artisan";
import type { ClientContact } from "@/types/artisan";

export function ClientsManager({ role }: { role: "artisan" | "partenaire" }) {
  const [clients, setClients] = useState<ClientContact[]>([]);
  const [recherche, setRecherche] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ClientContact | null>(null);

  useEffect(() => {
    setClients(chargerClients(role));
  }, [role]);

  const visibles = clients.filter((c) => {
    const q = recherche.toLowerCase();
    return !q || `${nomComplet(c)} ${c.email} ${c.ville}`.toLowerCase().includes(q);
  });

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <Input
            className="max-w-md pl-9"
            placeholder="Rechercher un client…"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
          />
        </div>
        <Button onClick={() => { setEditing(null); setFormOpen(true); }}>
          <Plus className="h-4 w-4" /> Nouveau client
        </Button>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {visibles.length === 0 && (
          <Card className="sm:col-span-2 lg:col-span-3">
            <CardContent className="p-8 text-center text-sm text-slate-500">
              <UserRound className="mx-auto mb-3 h-8 w-8 text-slate-300" />
              {clients.length === 0
                ? "Aucun client enregistré. Les coordonnées clients sont obligatoires sur les documents : créez vos fiches ici."
                : "Aucun client ne correspond à la recherche."}
            </CardContent>
          </Card>
        )}
        {visibles.map((c) => (
          <Card key={c.id}>
            <CardContent className="p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold text-slate-900">{nomComplet(c)}</p>
                <span className="flex gap-1">
                  <button
                    className="rounded p-1 text-slate-400 hover:text-brand-700"
                    onClick={() => { setEditing(c); setFormOpen(true); }}
                    aria-label="Modifier"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    className="rounded p-1 text-slate-400 hover:text-red-600"
                    onClick={() => setClients(supprimerClient(c.id, role))}
                    aria-label="Supprimer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </span>
              </div>
              <div className="mt-2 space-y-1 text-xs text-slate-500">
                {adresseComplete(c) && (
                  <p className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" /> {adresseComplete(c)}</p>
                )}
                {c.telephone && <p className="flex items-center gap-1.5"><Phone className="h-3.5 w-3.5" /> {c.telephone}</p>}
                {c.email && <p className="flex items-center gap-1.5"><Mail className="h-3.5 w-3.5" /> {c.email}</p>}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <ClientFormDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        initial={editing}
        onSave={(c) => setClients(sauvegarderClient(c, role).clients)}
      />
    </div>
  );
}
