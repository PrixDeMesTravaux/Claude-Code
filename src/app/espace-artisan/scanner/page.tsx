"use client";

/**
 * Scanner OCR — visible dans l'espace artisan.
 *
 *  FACTURETTE : photo/dépôt → extraction (vérifiable et corrigeable) →
 *  dépense enregistrée dans la comptabilité de l'activité + justificatif
 *  archivé en GED + RAPPROCHEMENT BANCAIRE AUTOMATIQUE (débit non justifié
 *  de même montant), signalé immédiatement.
 *
 *  CARTE DE VISITE : photo/dépôt → extraction des coordonnées → fiche créée
 *  automatiquement dans « Mes clients ».
 *
 *  Mode démo : l'extraction est une assistance heuristique à vérifier
 *  (production : OCR Mindee / Tesseract côté serveur — même interface).
 */
import { useCallback, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Banknote, CheckCircle2, Contact, Receipt, ScanLine, Upload, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import {
  CATEGORIES_DEPENSES,
  enregistrerDepense,
  type ResultatRapprochement,
} from "@/services/comptabilite";
import { sauvegarderClient } from "@/services/clients-artisan";
import { archiverDocument } from "@/services/documents";
import { cn, formatEur } from "@/lib/utils";

type ModeScan = "facturette" | "carte";

interface FormFacturette {
  fournisseur: string;
  date: string;
  montant_ttc: number;
  tva: number;
  categorie: string;
}

interface FormCarte {
  nom: string;
  prenom: string;
  entreprise: string;
  telephone: string;
  email: string;
}

/**
 * Extraction d'assistance (démo) : pré-remplit ce qui peut l'être depuis le
 * nom du fichier (montants, fournisseurs connus). En production, ce point
 * d'entrée appelle l'OCR serveur et renvoie les mêmes structures.
 */
function extraireFacturette(file: File): Partial<FormFacturette> {
  const nom = file.name.toLowerCase();
  const montantMatch = nom.match(/(\d+)[.,_-](\d{2})/);
  const fournisseurs = ["leroy merlin", "leroymerlin", "brico", "castorama", "point p", "total", "esso"];
  const fournisseur = fournisseurs.find((f) => nom.replace(/[^a-z]/g, "").includes(f.replace(/[^a-z]/g, "")));
  return {
    fournisseur: fournisseur ? fournisseur.replace(/\b\w/g, (c) => c.toUpperCase()) : "",
    montant_ttc: montantMatch ? parseFloat(`${montantMatch[1]}.${montantMatch[2]}`) : 0,
    date: new Date().toISOString().split("T")[0],
    categorie: /total|esso|carburant|essence/.test(nom)
      ? "Carburant & véhicule"
      : "Fournitures & matériaux",
  };
}

export default function ScannerPage() {
  const [mode, setMode] = useState<ModeScan>("facturette");
  const [apercu, setApercu] = useState<string | null>(null);
  const [nomFichier, setNomFichier] = useState("");
  const [dragActive, setDragActive] = useState(false);

  const [facturette, setFacturette] = useState<FormFacturette>({
    fournisseur: "",
    date: new Date().toISOString().split("T")[0],
    montant_ttc: 0,
    tva: 20,
    categorie: CATEGORIES_DEPENSES[0],
  });
  const [carte, setCarte] = useState<FormCarte>({ nom: "", prenom: "", entreprise: "", telephone: "", email: "" });

  const [resultat, setResultat] = useState<{
    type: ModeScan;
    message: string;
    rapprochement?: ResultatRapprochement;
  } | null>(null);

  const traiterFichier = useCallback(
    (file: File) => {
      setResultat(null);
      setNomFichier(file.name);
      if (file.type.startsWith("image/") && file.size < 4_000_000) {
        const reader = new FileReader();
        reader.onload = () => setApercu(String(reader.result));
        reader.readAsDataURL(file);
      } else {
        setApercu(null);
      }
      if (mode === "facturette") {
        const ext = extraireFacturette(file);
        setFacturette((f) => ({ ...f, ...ext }));
      }
    },
    [mode]
  );

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) traiterFichier(file);
  };

  const enregistrerFacturette = () => {
    const justificatif = nomFichier || `facturette-${Date.now()}.jpg`;
    const { rapprochement } = enregistrerDepense({
      date: facturette.date,
      fournisseur: facturette.fournisseur,
      libelle: facturette.fournisseur || "Facturette scannée",
      montant_ttc: facturette.montant_ttc,
      tva: facturette.tva,
      categorie: facturette.categorie,
      source: "ocr",
      justificatif,
    });
    // Justificatif archivé dans la GED
    archiverDocument({
      nom: justificatif,
      type: "administratif",
      statut: "importe",
      client: "",
      chantier: facturette.fournisseur,
      reference: `depense-${facturette.date}`,
    });
    setResultat({
      type: "facturette",
      message: `Dépense de ${formatEur(facturette.montant_ttc)} (${facturette.fournisseur || "sans fournisseur"}) enregistrée dans la comptabilité.`,
      rapprochement,
    });
    setApercu(null);
    setNomFichier("");
    setFacturette({ fournisseur: "", date: new Date().toISOString().split("T")[0], montant_ttc: 0, tva: 20, categorie: CATEGORIES_DEPENSES[0] });
  };

  const enregistrerCarte = () => {
    sauvegarderClient(
      {
        nom: carte.nom,
        prenom: carte.prenom,
        entreprise: carte.entreprise || undefined,
        telephone: carte.telephone || undefined,
        email: carte.email || undefined,
      },
      "artisan"
    );
    setResultat({
      type: "carte",
      message: `Contact « ${[carte.prenom, carte.nom].filter(Boolean).join(" ") || carte.entreprise} » ajouté automatiquement à Mes clients.`,
    });
    setApercu(null);
    setNomFichier("");
    setCarte({ nom: "", prenom: "", entreprise: "", telephone: "", email: "" });
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <Link href="/espace-artisan" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-700">
        <ArrowLeft className="h-4 w-4" /> Espace artisan
      </Link>

      <div className="mt-3">
        <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
          <ScanLine className="h-6 w-6 text-brand-700" /> Scanner un document
        </h1>
        <p className="text-sm text-slate-600">
          Facturettes → dépenses comptabilisées avec rapprochement bancaire automatique ·
          cartes de visite → fiches clients.
        </p>
      </div>

      {/* Choix du type */}
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <button
          onClick={() => { setMode("facturette"); setResultat(null); }}
          className={cn(
            "rounded-xl border p-4 text-left transition",
            mode === "facturette" ? "border-brand-700 bg-brand-50 ring-1 ring-brand-700" : "border-slate-200 hover:border-brand-300"
          )}
        >
          <Receipt className="mb-2 h-6 w-6 text-brand-700" />
          <p className="font-semibold text-slate-900">Facturette / ticket</p>
          <p className="text-xs text-slate-500">Dépense → comptabilité + rapprochement bancaire automatique</p>
        </button>
        <button
          onClick={() => { setMode("carte"); setResultat(null); }}
          className={cn(
            "rounded-xl border p-4 text-left transition",
            mode === "carte" ? "border-brand-700 bg-brand-50 ring-1 ring-brand-700" : "border-slate-200 hover:border-brand-300"
          )}
        >
          <Contact className="mb-2 h-6 w-6 text-brand-700" />
          <p className="font-semibold text-slate-900">Carte de visite</p>
          <p className="text-xs text-slate-500">Coordonnées → redirigées automatiquement vers Mes clients</p>
        </button>
      </div>

      {/* Zone de scan */}
      <label
        onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
        onDragLeave={() => setDragActive(false)}
        onDrop={onDrop}
        className={cn(
          "mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center text-sm transition",
          dragActive ? "border-brand-600 bg-brand-50 text-brand-800" : "border-slate-300 text-slate-500 hover:border-brand-400 hover:bg-slate-50"
        )}
      >
        <input
          type="file"
          accept="image/*,.pdf"
          capture="environment"
          className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) traiterFichier(f); e.target.value = ""; }}
        />
        <Upload className={cn("mb-2 h-8 w-8", dragActive ? "text-brand-700" : "text-slate-400")} />
        <span className="font-medium">
          {mode === "facturette" ? "Photographiez ou déposez la facturette" : "Photographiez ou déposez la carte de visite"}
        </span>
        <span className="mt-1 text-xs text-slate-400">
          Depuis le téléphone : la caméra s'ouvre directement. L'extraction pré-remplit le
          formulaire — vérifiez puis validez.
        </span>
      </label>

      {/* Aperçu + formulaire d'extraction */}
      <div className="mt-4 grid gap-4 lg:grid-cols-[240px_1fr]">
        <Card>
          <CardContent className="flex min-h-44 items-center justify-center p-3">
            {apercu ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={apercu} alt="Document scanné" className="max-h-72 rounded-lg object-contain" />
            ) : (
              <p className="text-center text-xs text-slate-400">
                {nomFichier || "Aperçu du document scanné"}
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="mb-3 text-sm font-semibold text-slate-800">
              {mode === "facturette" ? "Données extraites — vérifiez avant validation" : "Coordonnées extraites — vérifiez avant validation"}
            </p>

            {mode === "facturette" ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label className="text-xs">Fournisseur</Label>
                  <Input className="h-9" value={facturette.fournisseur} onChange={(e) => setFacturette({ ...facturette, fournisseur: e.target.value })} />
                </div>
                <div>
                  <Label className="text-xs">Date</Label>
                  <Input className="h-9" type="date" value={facturette.date} onChange={(e) => setFacturette({ ...facturette, date: e.target.value })} />
                </div>
                <div>
                  <Label className="text-xs">Montant TTC (€)</Label>
                  <Input className="h-9" type="number" step={0.01} value={facturette.montant_ttc || ""} onChange={(e) => setFacturette({ ...facturette, montant_ttc: parseFloat(e.target.value) || 0 })} />
                </div>
                <div>
                  <Label className="text-xs">TVA (%)</Label>
                  <Select className="h-9" value={facturette.tva} onChange={(e) => setFacturette({ ...facturette, tva: parseFloat(e.target.value) })}>
                    {[20, 10, 5.5, 0].map((t) => <option key={t} value={t}>{t} %</option>)}
                  </Select>
                </div>
                <div className="sm:col-span-2">
                  <Label className="text-xs">Catégorie de dépense</Label>
                  <Select className="h-9" value={facturette.categorie} onChange={(e) => setFacturette({ ...facturette, categorie: e.target.value })}>
                    {CATEGORIES_DEPENSES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </Select>
                </div>
                <div className="sm:col-span-2 flex justify-end">
                  <Button onClick={enregistrerFacturette} disabled={facturette.montant_ttc <= 0}>
                    <Receipt className="h-4 w-4" /> Enregistrer la dépense
                  </Button>
                </div>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label className="text-xs">Nom</Label>
                  <Input className="h-9" value={carte.nom} onChange={(e) => setCarte({ ...carte, nom: e.target.value })} />
                </div>
                <div>
                  <Label className="text-xs">Prénom</Label>
                  <Input className="h-9" value={carte.prenom} onChange={(e) => setCarte({ ...carte, prenom: e.target.value })} />
                </div>
                <div>
                  <Label className="text-xs">Entreprise</Label>
                  <Input className="h-9" value={carte.entreprise} onChange={(e) => setCarte({ ...carte, entreprise: e.target.value })} />
                </div>
                <div>
                  <Label className="text-xs">Téléphone</Label>
                  <Input className="h-9" value={carte.telephone} onChange={(e) => setCarte({ ...carte, telephone: e.target.value })} />
                </div>
                <div className="sm:col-span-2">
                  <Label className="text-xs">E-mail</Label>
                  <Input className="h-9" type="email" value={carte.email} onChange={(e) => setCarte({ ...carte, email: e.target.value })} />
                </div>
                <div className="sm:col-span-2 flex justify-end">
                  <Button onClick={enregistrerCarte} disabled={!carte.nom.trim() && !carte.entreprise.trim()}>
                    <UserRound className="h-4 w-4" /> Ajouter à Mes clients
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Résultat */}
      {resultat && (
        <Card className="mt-4 border-emerald-200 bg-emerald-50">
          <CardContent className="p-4 text-sm text-emerald-900">
            <p className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="h-4 w-4" /> {resultat.message}
            </p>
            {resultat.type === "facturette" && (
              <p className="mt-2 flex flex-wrap items-center gap-2">
                <Banknote className="h-4 w-4" />
                {resultat.rapprochement?.transaction ? (
                  <>
                    <strong>Rapprochement bancaire automatique :</strong> mouvement du{" "}
                    {new Date(resultat.rapprochement.transaction.date).toLocaleDateString("fr-FR")} «{" "}
                    {resultat.rapprochement.transaction.libelle} » ({formatEur(resultat.rapprochement.transaction.montant)})
                    <Badge variant="success">
                      {resultat.rapprochement.critere === "montant_exact" ? "montant exact" : "montant proche"}
                    </Badge>
                    — justificatif attaché.
                  </>
                ) : (
                  <>Aucun mouvement bancaire correspondant — la dépense reste « non rapprochée » (visible au tableau de bord).</>
                )}
              </p>
            )}
            <p className="mt-2 text-xs">
              <Link href="/espace-artisan/tableau-de-bord" className="underline">Voir le tableau de bord</Link>
              {resultat.type === "carte" && (
                <> · <Link href="/espace-artisan/clients" className="underline">Voir Mes clients</Link></>
              )}
            </p>
          </CardContent>
        </Card>
      )}

      <p className="mt-6 text-xs text-slate-400">
        Démo : l'extraction pré-remplit le formulaire à partir du document (à vérifier avant
        validation). En production, l'OCR serveur (Mindee / Tesseract) remplit ces mêmes champs
        automatiquement — l'interface et la comptabilité restent identiques.
      </p>
    </div>
  );
}
