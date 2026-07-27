"use client";

/**
 * GED artisan : tous les documents générés et importés, avec dépôt par
 * glisser-déposer, recherche plein champ et filtres client / chantier /
 * date / statut / type.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Map as MapIcon,
  Receipt,
  Search,
  Trash2,
  Upload,
  FileBox,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import {
  chargerDocuments,
  filtrerDocuments,
  importerFichiers,
  LIBELLES_STATUTS,
  LIBELLES_TYPES,
  supprimerDocument,
  type DocumentArchive,
  type FiltresDocuments,
  type StatutDocument,
  type TypeDocument,
} from "@/services/documents";
import { cn } from "@/lib/utils";

const ICONES: Record<TypeDocument, typeof FileText> = {
  devis: FileText,
  facture: Receipt,
  avoir: Receipt,
  plan: MapIcon,
  photo: ImageIcon,
  administratif: FileBox,
};

const BADGES_STATUT: Record<StatutDocument, "default" | "accent" | "success" | "warning" | "neutral"> = {
  brouillon: "neutral",
  genere: "default",
  diffuse: "accent",
  envoye: "success",
  signe: "success",
  archive: "neutral",
  importe: "neutral",
};

export default function DocumentsPage() {
  const [docs, setDocs] = useState<DocumentArchive[]>([]);
  const [filtres, setFiltres] = useState<FiltresDocuments>({});
  const [dragActive, setDragActive] = useState(false);

  useEffect(() => {
    setDocs(chargerDocuments());
  }, []);

  const visibles = useMemo(() => filtrerDocuments(docs, filtres), [docs, filtres]);
  const setF = (patch: Partial<FiltresDocuments>) => setFiltres((f) => ({ ...f, ...patch }));

  const onDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const files = Array.from(e.dataTransfer.files ?? []);
    if (files.length) setDocs(await importerFichiers(files));
  }, []);

  const onPick = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length) setDocs(await importerFichiers(files));
    e.target.value = "";
  }, []);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Link href="/espace-artisan" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-700">
        <ArrowLeft className="h-4 w-4" /> Espace artisan
      </Link>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Mes documents</h1>
          <p className="text-sm text-slate-600">
            {docs.length} document(s) — devis, factures, avoirs, plans, photos et pièces
            administratives, générés ou importés.
          </p>
        </div>
      </div>

      {/* Zone de dépôt drag & drop */}
      <label
        onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
        onDragLeave={() => setDragActive(false)}
        onDrop={onDrop}
        className={cn(
          "mt-6 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center text-sm transition",
          dragActive
            ? "border-brand-600 bg-brand-50 text-brand-800"
            : "border-slate-300 text-slate-500 hover:border-brand-400 hover:bg-slate-50"
        )}
      >
        <input type="file" multiple className="hidden" onChange={onPick} />
        <Upload className={cn("mb-2 h-8 w-8", dragActive ? "text-brand-700" : "text-slate-400")} />
        <span className="font-medium">
          {dragActive ? "Déposez vos fichiers ici" : "Glissez-déposez vos documents, ou cliquez pour parcourir"}
        </span>
        <span className="mt-1 text-xs text-slate-400">
          Devis, factures, avoirs, plans (PDF/DWG), photos, documents administratifs — classement automatique par type.
        </span>
      </label>

      {/* Recherche + filtres */}
      <Card className="mt-6">
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative sm:col-span-2">
            <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <Input
              className="pl-9"
              placeholder="Rechercher (nom, client, chantier, référence…)"
              value={filtres.recherche ?? ""}
              onChange={(e) => setF({ recherche: e.target.value })}
            />
          </div>
          <Select value={filtres.type ?? ""} onChange={(e) => setF({ type: e.target.value as TypeDocument | "" })}>
            <option value="">Tous types</option>
            {Object.entries(LIBELLES_TYPES).map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </Select>
          <Select value={filtres.statut ?? ""} onChange={(e) => setF({ statut: e.target.value as StatutDocument | "" })}>
            <option value="">Tous statuts</option>
            {Object.entries(LIBELLES_STATUTS).map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </Select>
          <Input
            placeholder="Client…"
            value={filtres.client ?? ""}
            onChange={(e) => setF({ client: e.target.value })}
          />
          <Input
            placeholder="Chantier…"
            value={filtres.chantier ?? ""}
            onChange={(e) => setF({ chantier: e.target.value })}
          />
          <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-3">
            <Label className="mb-0 shrink-0 text-xs">Du</Label>
            <Input type="date" value={filtres.dateDebut ?? ""} onChange={(e) => setF({ dateDebut: e.target.value })} />
            <Label className="mb-0 shrink-0 text-xs">au</Label>
            <Input type="date" value={filtres.dateFin ?? ""} onChange={(e) => setF({ dateFin: e.target.value })} />
            {(filtres.recherche || filtres.type || filtres.statut || filtres.client || filtres.chantier || filtres.dateDebut || filtres.dateFin) && (
              <Button variant="ghost" size="sm" onClick={() => setFiltres({})}>Réinitialiser</Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Liste */}
      <div className="mt-4 space-y-2">
        {visibles.length === 0 && (
          <Card>
            <CardContent className="p-8 text-center text-sm text-slate-500">
              <FolderOpen className="mx-auto mb-3 h-8 w-8 text-slate-300" />
              {docs.length === 0
                ? "Aucun document pour le moment. Les devis générés s'archivent automatiquement ici ; déposez vos autres documents ci-dessus."
                : "Aucun document ne correspond à ces filtres."}
            </CardContent>
          </Card>
        )}
        {visibles.map((d) => {
          const Icone = ICONES[d.type];
          return (
            <Card key={d.id}>
              <CardContent className="flex items-center gap-3 p-3">
                {d.apercu ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={d.apercu} alt={d.nom} className="h-11 w-11 rounded-lg border border-slate-200 object-cover" />
                ) : (
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                    <Icone className="h-5 w-5" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-800">{d.nom}</p>
                  <p className="truncate text-xs text-slate-500">
                    {[d.client && `Client : ${d.client}`, d.chantier && `Chantier : ${d.chantier}`, d.reference]
                      .filter(Boolean)
                      .join(" · ") || "—"}
                  </p>
                </div>
                <div className="hidden shrink-0 items-center gap-2 sm:flex">
                  <Badge variant="neutral">{LIBELLES_TYPES[d.type]}</Badge>
                  <Badge variant={BADGES_STATUT[d.statut]}>{LIBELLES_STATUTS[d.statut]}</Badge>
                  <span className="w-20 text-right text-xs text-slate-400">
                    {new Date(d.date).toLocaleDateString("fr-FR")}
                  </span>
                </div>
                <button
                  onClick={() => setDocs(supprimerDocument(d.id))}
                  className="rounded p-1.5 text-slate-400 hover:text-red-600"
                  aria-label="Supprimer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
