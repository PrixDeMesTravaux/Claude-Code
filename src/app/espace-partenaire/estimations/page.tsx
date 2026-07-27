"use client";

/**
 * Mes estimations — portefeuille du partenaire.
 * Liste toutes les estimations réalisées avec le nom du projet, le client, le
 * montant, le statut, le nombre de consultations (vues) et de propositions.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft, Eye, FileStack, MessageSquareQuote, PlusCircle, Search, Send, Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { StatutBadge, SuiviBadge } from "@/components/partenaire/statut-badge";
import { diffuserEstimation, estimationsDuPartenaire, supprimerEstimation } from "@/services/partenaire";
import { useAuth } from "@/components/auth/auth-provider";
import { formatEur } from "@/lib/utils";
import type { EstimationPartenaire, StatutEstimation } from "@/types/partenaire";

export default function EstimationsPage() {
  const { compte } = useAuth();
  const [list, setList] = useState<EstimationPartenaire[]>([]);
  const [q, setQ] = useState("");
  const [filtre, setFiltre] = useState<"tous" | StatutEstimation>("tous");

  const recharger = useCallback(() => {
    setList(compte ? estimationsDuPartenaire(compte.email) : []);
  }, [compte]);
  useEffect(() => { recharger(); }, [recharger]);

  const filtrees = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return list.filter((e) => {
      if (filtre !== "tous" && e.statut !== filtre) return false;
      if (!needle) return true;
      return `${e.nomProjet} ${e.clientNom} ${e.ville} ${e.numero} ${e.metiers.join(" ")}`.toLowerCase().includes(needle);
    });
  }, [list, q, filtre]);

  const diffuser = (id: string) => {
    diffuserEstimation(id);
    recharger();
  };
  const supprimer = (id: string) => {
    if (!confirm("Supprimer cette estimation du portefeuille ?")) return;
    setList(supprimerEstimation(id));
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Link href="/espace-partenaire" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-700">
        <ArrowLeft className="h-4 w-4" /> Espace partenaire
      </Link>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Mes estimations</h1>
          <p className="text-sm text-slate-600">{list.length} projet(s) dans votre portefeuille.</p>
        </div>
        <Link href="/estimation">
          <Button><PlusCircle className="h-4 w-4" /> Nouvelle estimation</Button>
        </Link>
      </div>

      {/* Recherche + filtre */}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <div className="relative min-w-64 flex-1">
          <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <Input className="pl-9" placeholder="Rechercher un projet, client, ville, métier…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Select value={filtre} onChange={(e) => setFiltre(e.target.value as typeof filtre)} className="max-w-52">
          <option value="tous">Tous les statuts</option>
          <option value="brouillon">Brouillon</option>
          <option value="diffusee">Diffusée</option>
          <option value="propositions">Propositions reçues</option>
          <option value="cloturee">Clôturée</option>
        </Select>
      </div>

      {/* Liste */}
      {filtrees.length === 0 ? (
        <Card className="mt-6">
          <CardContent className="p-10 text-center text-sm text-slate-500">
            <FileStack className="mx-auto mb-3 h-8 w-8 text-slate-300" />
            {list.length === 0
              ? "Aucune estimation pour le moment. Créez une estimation pour un client."
              : "Aucune estimation ne correspond à votre recherche."}
          </CardContent>
        </Card>
      ) : (
        <div className="mt-6 space-y-3">
          {filtrees.map((e) => (
            <Card key={e.id} className="transition hover:border-brand-300">
              <CardContent className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/espace-partenaire/estimations/${e.id}`} className="font-semibold text-slate-900 hover:text-brand-700">
                        {e.nomProjet}
                      </Link>
                      <StatutBadge statut={e.statut} />
                      {e.suivi && <SuiviBadge statut={e.suivi.statut} />}
                      {e.demo && <Badge variant="neutral">démo</Badge>}
                    </div>
                    <p className="mt-1 text-sm text-slate-500">
                      {e.clientNom || "Client non renseigné"}{e.ville ? ` · ${e.ville}` : ""} · {e.numero} ·{" "}
                      {new Date(e.creeLe).toLocaleDateString("fr-FR")}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {e.metiers.map((m) => <Badge key={m} variant="neutral">{m}</Badge>)}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1"><Eye className="h-3.5 w-3.5" /> {e.vues.length} vue(s)</span>
                      <span className="inline-flex items-center gap-1"><MessageSquareQuote className="h-3.5 w-3.5" /> {e.propositions.length} proposition(s)</span>
                      <span>{e.nbLignes} ligne(s) · {e.joursEstimes} j estimés</span>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <span className="text-xl font-extrabold text-brand-800">{formatEur(e.totalTtc)}</span>
                    <span className="-mt-1 text-xs text-slate-400">TTC · HT {formatEur(e.totalHt)}</span>
                    <div className="mt-1 flex gap-2">
                      {e.statut === "brouillon" && (
                        <Button size="sm" variant="accent" onClick={() => diffuser(e.id)}>
                          <Send className="h-3.5 w-3.5" /> Diffuser
                        </Button>
                      )}
                      <Link href={`/espace-partenaire/estimations/${e.id}`}>
                        <Button size="sm" variant="outline">Détail</Button>
                      </Link>
                      <button className="text-slate-300 hover:text-red-600" onClick={() => supprimer(e.id)} aria-label="Supprimer">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
