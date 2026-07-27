"use client";

/**
 * Liste des documents d'une section (Devis ou Factures/Avoirs) :
 * consultables par statut, et pour chaque document — sans entrer dans
 * l'éditeur : consulter, modifier, dupliquer, supprimer, changer le statut ;
 * devis accepté → bordereau de commande ; devis signé → facturation
 * (acompte, situation, solde) ; facture → avoir.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, Eye, FileText, Pencil, Plus, Receipt, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Select } from "@/components/ui/input";
import { calculerTotaux } from "@/calculateur/artisan";
import { nomComplet } from "@/services/clients-artisan";
import {
  changerStatut,
  creerAvoirDepuisFacture,
  creerBordereauDepuisDevis,
  creerDocumentVierge,
  creerFactureDepuisDevis,
  dupliquerDocument,
  libelleKind,
  listerDocuments,
  supprimerDocumentArtisan,
  totalPaye,
  type TypeFacturation,
} from "@/services/documents-artisan";
import { formatEur } from "@/lib/utils";
import type { DevisArtisan, DocStatut } from "@/types/artisan";

const BADGE_STATUT: Record<string, "default" | "accent" | "success" | "warning" | "neutral"> = {
  brouillon: "neutral",
  enregistre: "default",
  envoye: "accent",
  accepte: "success",
  signe: "success",
  refuse: "warning",
  expire: "warning",
};

const LIBELLE_STATUT: Record<string, string> = {
  brouillon: "Brouillon",
  enregistre: "Enregistré",
  envoye: "Envoyé",
  accepte: "Accepté",
  signe: "Signé",
  refuse: "Refusé",
  expire: "Expiré",
};

export function DocumentsListe({ section }: { section: "devis" | "factures" }) {
  const router = useRouter();
  const [docs, setDocs] = useState<DevisArtisan[]>([]);
  const [filtreStatut, setFiltreStatut] = useState<string>("");
  const [facturationDe, setFacturationDe] = useState<DevisArtisan | null>(null);
  const [typeFact, setTypeFact] = useState<TypeFacturation>("acompte");
  const [pctFact, setPctFact] = useState(30);

  const recharger = () => {
    const tous = listerDocuments();
    setDocs(
      tous.filter((d) =>
        section === "devis"
          ? (d.kind ?? "devis") === "devis" || d.kind === "bordereau"
          : d.kind === "facture" || d.kind === "avoir"
      )
    );
  };

  useEffect(recharger, [section]);

  const visibles = filtreStatut ? docs.filter((d) => d.statut === filtreStatut) : docs;

  const creer = () => {
    const doc = creerDocumentVierge(section === "devis" ? "devis" : "facture", { prive: true });
    router.push(`/espace-artisan/editeur?doc=${doc.id}`);
  };

  const facturer = () => {
    if (!facturationDe) return;
    const f = creerFactureDepuisDevis(facturationDe.id, typeFact, typeFact === "solde" ? 100 : pctFact);
    setFacturationDe(null);
    if (f) router.push(`/espace-artisan/editeur?doc=${f.id}`);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Link href="/espace-artisan" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-700">
        ← Espace artisan
      </Link>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {section === "devis" ? "Mes devis" : "Mes factures & avoirs"}
          </h1>
          <p className="text-sm text-slate-600">
            {docs.length} document(s) — consultables, modifiables, duplicables et supprimables à tout moment.
          </p>
        </div>
        <div className="flex gap-2">
          <Select className="w-40" value={filtreStatut} onChange={(e) => setFiltreStatut(e.target.value)}>
            <option value="">Tous statuts</option>
            {Object.entries(LIBELLE_STATUT).map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </Select>
          <Button onClick={creer}>
            <Plus className="h-4 w-4" /> {section === "devis" ? "Nouveau devis" : "Facturer directement"}
          </Button>
        </div>
      </div>

      <div className="mt-6 space-y-2">
        {visibles.length === 0 && (
          <Card>
            <CardContent className="p-8 text-center text-sm text-slate-500">
              {section === "devis" ? (
                <>
                  <FileText className="mx-auto mb-3 h-8 w-8 text-slate-300" />
                  Aucun devis. Créez-en un, ou acceptez une demande de la plateforme.
                </>
              ) : (
                <>
                  <Receipt className="mx-auto mb-3 h-8 w-8 text-slate-300" />
                  Aucune facture. Facturez directement ou depuis un devis signé.
                </>
              )}
            </CardContent>
          </Card>
        )}
        {visibles.map((d) => {
          const totaux = calculerTotaux(d.lignes, d.remise, d.type_remise);
          const kind = d.kind ?? "devis";
          const paye = totalPaye(d);
          return (
            <Card key={d.id}>
              <CardContent className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
                    {kind !== "devis" && <Badge variant="neutral">{libelleKind(kind)}</Badge>}
                    {d.numero} — {d.titre_projet}
                    <Badge variant={BADGE_STATUT[d.statut] ?? "neutral"}>{LIBELLE_STATUT[d.statut] ?? d.statut}</Badge>
                    {d.prive && <Badge variant="neutral">privé</Badge>}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {nomComplet(d.client) || "Client non renseigné"} ·{" "}
                    {new Date(d.date_emission).toLocaleDateString("fr-FR")} ·{" "}
                    <strong>{formatEur(totaux.totalTTC)} TTC</strong>
                    {kind === "facture" && paye > 0 && ` · payé ${formatEur(paye)}`}
                    {d.source_document_id && " · lié"}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {/* Statuts rapides + actions liées */}
                  {kind === "devis" && d.statut === "envoye" && (
                    <>
                      <Button size="sm" variant="outline" onClick={() => { changerStatut(d.id, "accepte"); recharger(); }}>
                        Marquer accepté
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => { changerStatut(d.id, "signe"); recharger(); }}>
                        Marquer signé
                      </Button>
                    </>
                  )}
                  {kind === "devis" && d.statut === "accepte" && (
                    <>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          const b = creerBordereauDepuisDevis(d.id);
                          if (b) router.push(`/espace-artisan/consulter?doc=${b.id}`);
                        }}
                      >
                        Bordereau de commande
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => { changerStatut(d.id, "signe"); recharger(); }}>
                        Marquer signé
                      </Button>
                    </>
                  )}
                  {kind === "devis" && d.statut === "signe" && (
                    <Button size="sm" variant="accent" onClick={() => { setFacturationDe(d); setTypeFact("acompte"); }}>
                      <Receipt className="h-4 w-4" /> Facturer
                    </Button>
                  )}
                  {kind === "facture" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const a = creerAvoirDepuisFacture(d.id);
                        if (a) router.push(`/espace-artisan/editeur?doc=${a.id}`);
                      }}
                    >
                      Créer un avoir
                    </Button>
                  )}

                  <Link href={`/espace-artisan/consulter?doc=${d.id}`}>
                    <Button size="sm" variant="outline" title="Consulter sans ouvrir l'éditeur">
                      <Eye className="h-4 w-4" />
                    </Button>
                  </Link>
                  <Link href={`/espace-artisan/editeur?doc=${d.id}`}>
                    <Button size="sm" variant="outline" title="Modifier dans l'éditeur">
                      <Pencil className="h-4 w-4" />
                    </Button>
                  </Link>
                  <Button
                    size="sm"
                    variant="outline"
                    title="Dupliquer (ex : pour un autre client)"
                    onClick={() => {
                      const c = dupliquerDocument(d.id);
                      if (c) router.push(`/espace-artisan/editeur?doc=${c.id}`);
                    }}
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    title="Supprimer"
                    onClick={() => {
                      if (window.confirm(`Supprimer ${d.numero} « ${d.titre_projet} » ?`)) {
                        supprimerDocumentArtisan(d.id);
                        recharger();
                      }
                    }}
                  >
                    <Trash2 className="h-4 w-4 text-red-500" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Dialog facturation depuis devis signé */}
      <Dialog
        open={facturationDe !== null}
        onClose={() => setFacturationDe(null)}
        title={`Facturer le devis ${facturationDe?.numero ?? ""}`}
        className="max-w-md"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setFacturationDe(null)}>Annuler</Button>
            <Button onClick={facturer}>Créer la facture</Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div>
            <Label>Type de facture</Label>
            <Select value={typeFact} onChange={(e) => setTypeFact(e.target.value as TypeFacturation)}>
              <option value="acompte">Facture d'acompte (%)</option>
              <option value="situation">Facture de situation (%)</option>
              <option value="solde">Facture de solde (déduit les acomptes/situations)</option>
            </Select>
          </div>
          {typeFact !== "solde" && (
            <div>
              <Label>Pourcentage du devis</Label>
              <Input
                type="number"
                min={1}
                max={100}
                value={pctFact}
                onChange={(e) => setPctFact(parseFloat(e.target.value) || 0)}
              />
            </div>
          )}
          <p className="text-xs text-slate-500">
            La facture reprend le client, le chantier et la TVA du devis ; les montants sont
            ventilés par taux de TVA pour rester exacts au centime.
          </p>
        </div>
      </Dialog>
    </div>
  );
}
