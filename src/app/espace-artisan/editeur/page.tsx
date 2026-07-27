"use client";

/**
 * Éditeur de documents artisan (devis, factures, avoirs, bordereaux) :
 *  - classement des lignes par GLISSER-DÉPOSER avec numérotation hiérarchique
 *    (titres I, II… · sous-titres I.1 · ouvrages I.1.a)
 *  - section CLIENT obligatoire (fichier clients) + adresse chantier si différente
 *  - changement de TVA sur une ligne → proposition d'appliquer à toutes
 *  - duplication du document (ex : même devis pour un autre client)
 *  - paiements enregistrables depuis la facture (mode, date, montant)
 *  - prix masquables sur le document, statuts, ajustements, historique,
 *    document interne adaptatif, aperçu 3 modèles
 */
import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Banknote,
  BookOpen,
  Briefcase,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  GripVertical,
  Heading2,
  Heading3,
  History,
  Home,
  Pencil,
  Plus,
  Save,
  Scale,
  Send,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { BibliothequePicker } from "@/components/artisan/bibliotheque-picker";
import { ClientSection } from "@/components/artisan/client-section";
import { LigneDevisRow } from "@/components/artisan/ligne-devis-row";
import { OuvrageFormDialog } from "@/components/artisan/ouvrage-form-dialog";
import { PiecesManagerDialog } from "@/components/artisan/pieces-manager";
import { SelectTravauxDialog, type TravailSelectionne } from "@/components/artisan/select-travaux-dialog";
import { SendEmailDialog } from "@/components/artisan/send-email-dialog";
import { DocumentInterne } from "@/documents/document-interne";
import { DevisArtisanDocument } from "@/documents/devis-artisan-document";
import {
  calculerTotaux,
  deplacerLigne,
  ligneDepuisOuvrage,
  ligneTitre,
  ligneVide,
  numerotationLignes,
  recalculerLigne,
  sousTotalSection,
  validationDocDepuisDevis,
} from "@/calculateur/artisan";
import {
  cibleDepuisMode,
  repartirAjustement,
  verifierCoherence,
  type ModeAjustement,
} from "@/calculateur/ajustements";
import { saveArticlePersonnel } from "@/services/bibliotheque";
import {
  ajouterPaiement,
  changerStatut,
  dupliquerDocument,
  getDocument,
  getValidationDoc,
  libelleKind,
  listerDocuments,
  sauvegarderDocument,
  supprimerPaiement,
  totalPaye,
} from "@/services/documents-artisan";
import { loadArtisanSettings, saveArtisanSettings, type ArtisanSettings, type ModeleDocument } from "@/services/artisan-settings";
import { chargerHistorique, journaliser, LIBELLES_CHAMPS, type EntreeHistorique } from "@/services/historique";
import { formatEur, formatQty } from "@/lib/utils";
import type { Ouvrage } from "@/types";
import type { DevisArtisan, LigneDevisArtisan, ModePaiement } from "@/types/artisan";

type Tab = "editeur" | "interne" | "historique" | "apercu";

const fmtVal = (v: unknown): string => {
  if (v === null || v === undefined) return "—";
  if (typeof v === "boolean") return v ? "oui" : "non";
  if (Array.isArray(v)) return v.length ? v.join(", ") : "aucune";
  return String(v);
};

const STATUTS: { value: DevisArtisan["statut"]; label: string }[] = [
  { value: "brouillon", label: "Brouillon" },
  { value: "enregistre", label: "Enregistré" },
  { value: "envoye", label: "Envoyé" },
  { value: "accepte", label: "Accepté" },
  { value: "signe", label: "Signé" },
];

function EditeurInner() {
  const router = useRouter();
  const params = useSearchParams();
  const [devis, setDevis] = useState<DevisArtisan | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState<Tab>((params.get("tab") as Tab) || "editeur");
  const [sent, setSent] = useState(false);
  const [settings, setSettings] = useState<ArtisanSettings | null>(null);
  const [historique, setHistorique] = useState<EntreeHistorique[]>([]);
  const [erreurEnvoi, setErreurEnvoi] = useState<string | null>(null);

  const [showBibliotheque, setShowBibliotheque] = useState(false);
  const [showTravaux, setShowTravaux] = useState(false);
  const [showPieces, setShowPieces] = useState(false);
  const [showEmail, setShowEmail] = useState(false);
  const [saveToBibInitial, setSaveToBibInitial] = useState<Partial<Ouvrage> | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const [modeAjust, setModeAjust] = useState<ModeAjustement>("pourcentage");
  const [valeurAjust, setValeurAjust] = useState(0);
  const [messageAjust, setMessageAjust] = useState<string | null>(null);

  // Paiement (factures)
  const [paiement, setPaiement] = useState({ montant: 0, mode: "virement" as ModePaiement, note: "" });

  useEffect(() => {
    const id = params.get("doc");
    const doc = (id ? getDocument(id) : null) ?? listerDocuments()[0] ?? null;
    setDevis(doc);
    if (doc) setHistorique(chargerHistorique(doc.id));
    setSettings(loadArtisanSettings());
    setLoaded(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  useEffect(() => {
    if (devis) sauvegarderDocument(devis);
  }, [devis]);

  const docInterne = useMemo(() => (devis ? validationDocDepuisDevis(devis) : null), [devis]);
  const validationOrigine = useMemo(() => (devis ? getValidationDoc(devis.id) : null), [devis?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const totaux = useMemo(
    () => (devis ? calculerTotaux(devis.lignes, devis.remise, devis.type_remise) : null),
    [devis]
  );
  const coherence = useMemo(
    () => (devis ? verifierCoherence(devis.lignes, devis.remise, devis.type_remise) : null),
    [devis]
  );
  const numeros = useMemo(() => (devis ? numerotationLignes(devis.lignes) : new Map()), [devis]);

  if (!loaded) return null;

  if (!devis) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <p className="text-lg font-semibold text-slate-900">Aucun document</p>
        <p className="mt-2 text-sm text-slate-600">
          Créez un devis ou une facture depuis vos sections, ou acceptez une demande.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link href="/espace-artisan/devis"><Button variant="outline">Mes devis</Button></Link>
          <Link href="/espace-artisan/factures"><Button variant="outline">Mes factures</Button></Link>
        </div>
      </div>
    );
  }

  const kind = devis.kind ?? "devis";
  const estFacture = kind === "facture" || kind === "avoir";

  /* --------------------------- Mutations journalisées --------------------------- */

  const log = (entree: Parameters<typeof journaliser>[1]) =>
    setHistorique(journaliser(devis.id, entree));

  const patch = (p: Partial<DevisArtisan>, detail?: string) => {
    setDevis({ ...devis, ...p });
    if (detail) log({ action: "modification", detail });
  };

  const patchLigne = (id: string, p: Partial<LigneDevisArtisan>) => {
    const ligne = devis.lignes.find((l) => l.id === id);
    if (!ligne) return;

    // Changement de TVA : proposer d'appliquer le taux à toutes les lignes.
    if ("tva_rate" in p) {
      const nouveau = p.tva_rate as number;
      const autres = devis.lignes.filter(
        (l) => l.type === "ligne" && l.id !== id && l.tva_rate !== nouveau
      );
      if (
        autres.length > 0 &&
        window.confirm(
          `Appliquer la TVA ${nouveau} % à toutes les lignes du document (${autres.length + 1} lignes) ?\n\nOK = toutes les lignes · Annuler = cette ligne uniquement`
        )
      ) {
        setDevis({
          ...devis,
          tva_rate_defaut: nouveau,
          lignes: devis.lignes.map((l) => (l.type === "ligne" ? { ...l, tva_rate: nouveau } : l)),
        });
        log({ action: "modification", detail: `TVA ${nouveau} % appliquée à toutes les lignes` });
        return;
      }
    }

    const updated = { ...ligne, ...p };
    if (updated.type === "ligne" && !("prix_total" in p)) {
      updated.prix_total = Math.round((updated.quantite || 0) * (updated.prix_unitaire || 0) * 100) / 100;
    }
    setDevis({ ...devis, lignes: devis.lignes.map((l) => (l.id === id ? updated : l)) });
    const champ = Object.keys(p)[0];
    if (champ) {
      log({
        action: "ligne_modifiee",
        ligneId: id,
        champ,
        avant: fmtVal(ligne[champ as keyof LigneDevisArtisan]),
        apres: fmtVal(p[champ as keyof LigneDevisArtisan]),
        detail: `${ligne.designation || "Ligne"} — ${LIBELLES_CHAMPS[champ] ?? champ} : ${fmtVal(
          ligne[champ as keyof LigneDevisArtisan]
        )} → ${fmtVal(p[champ as keyof LigneDevisArtisan])}`,
      });
    }
  };

  const patchLigneRecalc = (id: string, p: Partial<LigneDevisArtisan>) => {
    const ligne = devis.lignes.find((l) => l.id === id);
    if (!ligne) return;
    const recalculee = recalculerLigne({ ...ligne, ...p }, devis.pieces);
    setDevis({ ...devis, lignes: devis.lignes.map((l) => (l.id === id ? recalculee : l)) });
    const champ = Object.keys(p)[0];
    log({
      action: "ligne_modifiee",
      ligneId: id,
      champ,
      detail: `${ligne.designation || "Ligne"} — ${LIBELLES_CHAMPS[champ ?? ""] ?? champ} modifié, quantité recalculée ${formatQty(ligne.quantite)} → ${formatQty(recalculee.quantite)}`,
    });
  };

  const removeLigne = (id: string) => {
    const ligne = devis.lignes.find((l) => l.id === id);
    setDevis({ ...devis, lignes: devis.lignes.filter((l) => l.id !== id) });
    log({ action: "ligne_supprimee", detail: `Suppression : ${ligne?.designation || "ligne"}` });
  };

  const addLignes = (nouvelles: LigneDevisArtisan[], detail?: string) => {
    setDevis({ ...devis, lignes: [...devis.lignes, ...nouvelles] });
    log({
      action: "ligne_ajoutee",
      detail: detail ?? `Ajout de ${nouvelles.length} ligne(s)`,
    });
  };

  const onPiecesChange = (pieces: DevisArtisan["pieces"]) => {
    const pieceIds = new Set(pieces.map((p) => p.id));
    setDevis({
      ...devis,
      pieces,
      lignes: devis.lignes.map((l) =>
        l.type === "ligne"
          ? recalculerLigne({ ...l, pieces_concernees: l.pieces_concernees.filter((id) => pieceIds.has(id)) }, pieces)
          : l
      ),
    });
    log({ action: "pieces", detail: `Pièces mises à jour (${pieces.length}) — lignes recalculées` });
  };

  /* ------------------------------- Glisser-déposer ------------------------------- */

  const onDrop = (toIndex: number) => {
    if (dragIndex === null || dragIndex === toIndex) return;
    const next = deplacerLigne(devis.lignes, dragIndex, toIndex);
    setDevis({ ...devis, lignes: next });
    log({
      action: "classement",
      detail: `Ligne déplacée (position ${dragIndex + 1} → ${toIndex + 1}) — renumérotation automatique`,
    });
    setDragIndex(null);
  };

  /* ------------------------------ Ajustement global ------------------------------ */

  const appliquerAjustement = () => {
    const totalLignes = devis.lignes.filter((l) => l.type === "ligne").reduce((s, l) => s + l.prix_total, 0);
    const cible = cibleDepuisMode(Math.round(totalLignes * 100) / 100, modeAjust, valeurAjust);
    const resultat = repartirAjustement(devis.lignes, cible);
    setDevis({ ...devis, lignes: resultat.lignes });
    setMessageAjust(
      resultat.ecartResiduel !== 0
        ? `⚠ ${formatEur(resultat.ecartResiduel)} non répartis : déverrouillez des lignes.`
        : `Écart de ${formatEur(resultat.ecartReparti)} réparti sur ${resultat.lignesAjustees} ligne(s) — total exact : ${formatEur(resultat.cible)}.`
    );
    log({
      action: "ajustement",
      detail: `Ajustement global : ${formatEur(resultat.totalAvant)} → ${formatEur(resultat.cible)} (${resultat.lignesAjustees} lignes)`,
    });
    setValeurAjust(0);
  };

  /* ------------------------------- Actions document ------------------------------- */

  const enregistrer = () => {
    changerStatut(devis.id, devis.statut === "brouillon" ? "enregistre" : devis.statut);
    setDevis({ ...devis, statut: devis.statut === "brouillon" ? "enregistre" : devis.statut });
    log({ action: "statut", detail: "Document enregistré" });
  };

  const envoyer = () => {
    if (!devis.client) {
      setErreurEnvoi("Coordonnées client obligatoires : sélectionnez ou créez le client avant l'envoi.");
      setTab("editeur");
      return;
    }
    setErreurEnvoi(null);
    setSent(true);
    setTab("apercu");
    setDevis({ ...devis, statut: "envoye" });
    changerStatut(devis.id, "envoye");
    log({ action: "envoi", detail: `${libelleKind(kind)} envoyé — ${totaux ? formatEur(totaux.totalTTC) : ""} TTC` });
  };

  const dupliquer = () => {
    sauvegarderDocument(devis);
    const copie = dupliquerDocument(devis.id);
    if (copie) router.push(`/espace-artisan/editeur?doc=${copie.id}`);
  };

  const enregistrerPaiement = () => {
    if (paiement.montant <= 0) return;
    const next = ajouterPaiement(devis.id, {
      date: new Date().toISOString().split("T")[0],
      montant: paiement.montant,
      mode: paiement.mode,
      note: paiement.note || undefined,
    });
    if (next) {
      setDevis(next);
      setHistorique(chargerHistorique(devis.id));
      setPaiement({ montant: 0, mode: "virement", note: "" });
    }
  };

  const changerModele = (modele: ModeleDocument) => {
    if (!settings) return;
    const next = { ...settings, branding: { ...settings.branding, modele } };
    setSettings(next);
    saveArtisanSettings(next);
  };

  const paye = totalPaye(devis);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Link
        href={estFacture ? "/espace-artisan/factures" : "/espace-artisan/devis"}
        className="no-print inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-700"
      >
        <ArrowLeft className="h-4 w-4" /> {estFacture ? "Mes factures" : "Mes devis"}
      </Link>

      <div className="no-print mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge>{libelleKind(kind)}</Badge>
            <Input
              className="h-9 max-w-md font-semibold"
              value={devis.titre_projet}
              onChange={(e) => patch({ titre_projet: e.target.value })}
            />
            <Badge variant="neutral">{devis.numero}</Badge>
            <Select
              className="h-8 w-36 text-xs"
              value={devis.statut}
              onChange={(e) => {
                patch({ statut: e.target.value as DevisArtisan["statut"] });
                changerStatut(devis.id, e.target.value as DevisArtisan["statut"]);
              }}
            >
              {STATUTS.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </Select>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {devis.source_quote_number
              ? `Issu du devis plateforme ${devis.source_quote_number}`
              : devis.prive
                ? "Calcul automatique privé — non distribué sur la plateforme"
                : ""}
            {devis.facture_type && estFacture && ` · ${devis.facture_type}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={dupliquer} title="Dupliquer pour un autre client">
            <Copy className="h-4 w-4" /> Dupliquer
          </Button>
          <Button variant={tab === "editeur" ? "primary" : "outline"} size="sm" onClick={() => setTab("editeur")}>
            <Pencil className="h-4 w-4" /> Éditeur
          </Button>
          <Button variant={tab === "interne" ? "primary" : "outline"} size="sm" onClick={() => setTab("interne")}>
            <Eye className="h-4 w-4" /> Doc. interne
          </Button>
          <Button variant={tab === "historique" ? "primary" : "outline"} size="sm" onClick={() => setTab("historique")}>
            <History className="h-4 w-4" /> Historique
          </Button>
          <Button variant={tab === "apercu" ? "primary" : "outline"} size="sm" onClick={() => setTab("apercu")}>
            <Download className="h-4 w-4" /> Aperçu
          </Button>
        </div>
      </div>

      {erreurEnvoi && (
        <p className="no-print mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {erreurEnvoi}
        </p>
      )}

      {tab === "interne" && docInterne && (
        <div className="mt-6">
          <p className="no-print mb-3 rounded-lg bg-brand-50 p-3 text-sm text-brand-900">
            Document recalculé en direct : toute modification des lignes adapte immédiatement
            temps de pose, coût main-d'œuvre, durée et points à valider.
            {validationOrigine && " (Référence plateforme conservée à l'acceptation.)"}
          </p>
          <DocumentInterne doc={docInterne} />
        </div>
      )}

      {tab === "historique" && (
        <Card className="mt-6">
          <CardContent className="p-5">
            <p className="font-semibold text-slate-900">Historique des modifications</p>
            {historique.length === 0 ? (
              <p className="mt-6 text-center text-sm text-slate-400">Aucune modification enregistrée.</p>
            ) : (
              <ol className="mt-4 space-y-2">
                {historique.map((h) => (
                  <li key={h.id} className="flex gap-3 rounded-lg border border-slate-100 p-3 text-sm">
                    <History className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                    <div className="min-w-0">
                      <p className="text-slate-800">{h.detail}</p>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {new Date(h.date).toLocaleString("fr-FR")} · {h.utilisateur}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      )}

      {tab === "editeur" && (
        <>
          {/* Client (obligatoire) */}
          <div className="mt-6">
            <ClientSection
              client={devis.client}
              adresseChantier={devis.adresse_chantier}
              chantierIdentique={devis.chantier_identique ?? true}
              onChange={(p) =>
                patch(p, p.client !== undefined ? `Client : ${p.client ? p.client.nom : "retiré"}` : undefined)
              }
            />
          </div>

          {/* Pièces */}
          {kind !== "facture" && (
            <Card className="mt-4">
              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Home className="h-4 w-4 text-brand-700" />
                  <span className="text-sm font-semibold text-slate-800">Pièces :</span>
                  {devis.pieces.length === 0 ? (
                    <span className="text-sm text-slate-400">aucune — ajoutez des pièces pour le calcul automatique</span>
                  ) : (
                    devis.pieces.map((p) => (
                      <Badge key={p.id} variant="neutral">{p.nom} · {formatQty(p.surface)} m²</Badge>
                    ))
                  )}
                </div>
                <Button variant="secondary" size="sm" onClick={() => setShowPieces(true)}>Gérer les pièces</Button>
              </CardContent>
            </Card>
          )}

          {/* Lignes avec drag & drop + numérotation hiérarchique */}
          <div className="mt-4 space-y-2">
            {devis.lignes.length === 0 && (
              <Card>
                <CardContent className="p-8 text-center text-sm text-slate-500">
                  Aucune ligne. Ajoutez des ouvrages depuis la bibliothèque ou « Définir vos travaux ».
                </CardContent>
              </Card>
            )}
            {devis.lignes.map((ligne, i) => (
              <div
                key={ligne.id}
                draggable
                onDragStart={() => setDragIndex(i)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => onDrop(i)}
                onDragEnd={() => setDragIndex(null)}
                className={`flex items-stretch gap-1 ${dragIndex === i ? "opacity-50" : ""}`}
              >
                <span
                  className="flex w-6 cursor-grab items-center justify-center rounded text-slate-300 hover:bg-slate-100 hover:text-slate-500 active:cursor-grabbing"
                  title="Glisser pour classer — la numérotation suit automatiquement"
                >
                  <GripVertical className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <LigneDevisRow
                    ligne={ligne}
                    numero={numeros.get(ligne.id)}
                    pieces={devis.pieces}
                    sectionTotal={ligne.type !== "ligne" ? sousTotalSection(devis.lignes, i) : undefined}
                    onPatch={(p) => patchLigne(ligne.id, p)}
                    onPatchRecalc={(p) => patchLigneRecalc(ligne.id, p)}
                    onRemove={() => removeLigne(ligne.id)}
                    onSaveToBibliotheque={ligne.type === "ligne" ? () => setSaveToBibInitial({
                      designation: ligne.designation,
                      description: ligne.description ?? null,
                      metier: ligne.metier ?? "plomberie",
                      unite_calcul: (ligne.unite as Ouvrage["unite_calcul"]) ?? "u",
                      prix_unitaire_ht: ligne.prix_ht_unitaire ?? ligne.prix_unitaire,
                      cout_main_oeuvre: ligne.cout_main_oeuvre ?? null,
                      temps_pose: ligne.temps_pose ?? null,
                      prix_fourniture_unitaire: ligne.prix_fourniture ?? null,
                      donnees_calcul: ligne.donnees_calcul ?? undefined,
                      unite_calcul_fourniture: ligne.unite_calcul_fourniture ?? undefined,
                      type_forfait: ligne.type_forfait ?? "fourniture_et_ou_pose",
                    }) : undefined}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Barre d'actions — EN BAS des ouvrages pour faciliter la saisie
              (on ajoute naturellement à la suite des lignes existantes) */}
          <div className="mt-3 flex flex-wrap gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50/60 p-3">
            <Button variant="outline" size="sm" onClick={() => addLignes([ligneVide(devis.tva_rate_defaut)], "Ajout d'une ligne")}>
              <Plus className="h-4 w-4" /> Ligne
            </Button>
            <Button variant="outline" size="sm" onClick={() => addLignes([ligneTitre("titre", "Nouveau titre")], "Ajout d'un titre")}>
              <Heading2 className="h-4 w-4" /> Titre
            </Button>
            <Button variant="outline" size="sm" onClick={() => addLignes([ligneTitre("sous-titre", "Nouveau sous-titre")], "Ajout d'un sous-titre")}>
              <Heading3 className="h-4 w-4" /> Sous-titre
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setShowBibliotheque(true)}>
              <BookOpen className="h-4 w-4" /> Bibliothèque
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setShowTravaux(true)}>
              <Briefcase className="h-4 w-4" /> Définir vos travaux
            </Button>
          </div>

          {/* Paiements (factures / avoirs) */}
          {estFacture && totaux && (
            <Card className="mt-6">
              <CardContent className="p-4">
                <p className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                  <Banknote className="h-4 w-4 text-brand-700" /> Paiements du client
                  <Badge variant={paye >= totaux.totalTTC ? "success" : "neutral"}>
                    {formatEur(paye)} payé · reste {formatEur(Math.max(0, Math.round((totaux.totalTTC - paye) * 100) / 100))}
                  </Badge>
                </p>
                {(devis.paiements ?? []).length > 0 && (
                  <ul className="mt-3 space-y-1 text-sm">
                    {(devis.paiements ?? []).map((p) => (
                      <li key={p.id} className="flex items-center justify-between rounded bg-slate-50 px-3 py-1.5">
                        <span className="text-slate-700">
                          {new Date(p.date).toLocaleDateString("fr-FR")} — {formatEur(p.montant)}{" "}
                          <Badge variant="neutral">{p.mode}</Badge> {p.note && <span className="text-slate-400">· {p.note}</span>}
                        </span>
                        <button
                          className="text-slate-400 hover:text-red-600"
                          onClick={() => { const n = supprimerPaiement(devis.id, p.id); if (n) setDevis(n); }}
                          aria-label="Supprimer le paiement"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-3 flex flex-wrap items-end gap-2">
                  <div>
                    <Label className="text-xs">Montant (€)</Label>
                    <Input
                      className="h-9 w-32"
                      type="number"
                      step={0.01}
                      value={paiement.montant || ""}
                      onChange={(e) => setPaiement({ ...paiement, montant: parseFloat(e.target.value) || 0 })}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Mode</Label>
                    <Select
                      className="h-9 w-36"
                      value={paiement.mode}
                      onChange={(e) => setPaiement({ ...paiement, mode: e.target.value as ModePaiement })}
                    >
                      <option value="virement">Virement</option>
                      <option value="cheque">Chèque</option>
                      <option value="cb">Carte bancaire</option>
                      <option value="especes">Espèces</option>
                      <option value="autre">Autre</option>
                    </Select>
                  </div>
                  <div className="flex-1">
                    <Label className="text-xs">Note</Label>
                    <Input
                      className="h-9"
                      value={paiement.note}
                      onChange={(e) => setPaiement({ ...paiement, note: e.target.value })}
                    />
                  </div>
                  <Button size="sm" onClick={enregistrerPaiement} disabled={paiement.montant <= 0}>
                    Enregistrer le paiement
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Ajustement global + totaux */}
          <div className="mt-6 grid items-start gap-4 lg:grid-cols-2">
            <Card>
              <CardContent className="space-y-3 p-4">
                <p className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                  <Scale className="h-4 w-4 text-brand-700" /> Ajustement global
                </p>
                <div className="flex items-end gap-2">
                  <Select className="h-9 w-44" value={modeAjust} onChange={(e) => setModeAjust(e.target.value as ModeAjustement)}>
                    <option value="pourcentage">Ajuster de … %</option>
                    <option value="euros">Ajuster de … €</option>
                    <option value="cible_ht">Total HT cible</option>
                  </Select>
                  <Input
                    className="h-9 flex-1"
                    type="number"
                    step={0.01}
                    value={valeurAjust || ""}
                    onChange={(e) => setValeurAjust(parseFloat(e.target.value) || 0)}
                  />
                  <Button size="sm" onClick={appliquerAjustement} disabled={valeurAjust === 0}>Répartir</Button>
                </div>
                {messageAjust && <p className="text-xs text-slate-600">{messageAjust}</p>}
                {coherence && (
                  <p className={`flex items-center gap-1.5 border-t border-slate-100 pt-2 text-xs ${coherence.ok ? "text-emerald-700" : "text-red-600"}`}>
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {coherence.ok
                      ? `Cohérence vérifiée : totaux exacts au centime (${formatEur(coherence.totalLignes)}).`
                      : `Incohérence : ${coherence.ecarts.join(" · ")}`}
                  </p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-3 p-4">
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <Label className="text-xs">Remise globale</Label>
                    <Input
                      className="h-9"
                      type="number"
                      min={0}
                      step={0.01}
                      value={devis.remise || ""}
                      onChange={(e) => patch({ remise: parseFloat(e.target.value) || 0 }, `Remise : ${devis.remise} → ${parseFloat(e.target.value) || 0}`)}
                    />
                  </div>
                  <Select className="h-9 w-24" value={devis.type_remise} onChange={(e) => patch({ type_remise: e.target.value as DevisArtisan["type_remise"] })}>
                    <option value="euros">€</option>
                    <option value="pourcentage">%</option>
                  </Select>
                </div>
                {totaux && (
                  <div className="space-y-1 border-t border-slate-100 pt-3 text-sm">
                    {totaux.montantRemise > 0 && (
                      <p className="flex justify-between text-slate-500"><span>Remise</span><span>−{formatEur(totaux.montantRemise)}</span></p>
                    )}
                    <p className="flex justify-between text-slate-700"><span>Total HT</span><strong>{formatEur(totaux.totalHT)}</strong></p>
                    {totaux.tvaParTaux.map((t) => (
                      <p key={t.taux} className="flex justify-between text-slate-500"><span>TVA {t.taux} %</span><span>{formatEur(t.montant)}</span></p>
                    ))}
                    {totaux.montantTVA === 0 && (
                      <p className="text-xs font-medium text-slate-600">Non assujetti à la TVA (mention portée sur le document)</p>
                    )}
                    <p className="flex justify-between border-t border-slate-100 pt-2 text-base font-bold text-brand-900">
                      <span>Total TTC</span><span>{formatEur(totaux.totalTTC)}</span>
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={enregistrer}>
              <Save className="h-4 w-4" /> Enregistrer
            </Button>
            <Button variant="accent" size="lg" onClick={envoyer}>
              <Send className="h-5 w-5" /> Envoyer {estFacture ? "la facture" : "le devis"} en mon nom
            </Button>
          </div>
        </>
      )}

      {tab === "apercu" && totaux && settings && (
        <div className="mt-6">
          {sent && (
            <Card className="no-print mb-4 border-emerald-200 bg-emerald-50">
              <CardContent className="p-4 text-sm text-emerald-900">
                <strong>{libelleKind(kind)} envoyé (démo).</strong> Archivé dans{" "}
                <Link href="/espace-artisan/documents" className="underline">Mes documents</Link>.
              </CardContent>
            </Card>
          )}

          <div className="no-print mb-4 flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-slate-600">Modèle :</span>
            {([["classique", "Classique BTP"], ["moderne", "Moderne"], ["premium", "Premium"]] as [ModeleDocument, string][]).map(([m, label]) => (
              <Button key={m} size="sm" variant={settings.branding.modele === m ? "primary" : "outline"} onClick={() => changerModele(m)}>
                {label}
              </Button>
            ))}
            {kind === "devis" && (
              <Button
                size="sm"
                variant={devis.masquer_prix ? "secondary" : "outline"}
                onClick={() => patch({ masquer_prix: !devis.masquer_prix }, devis.masquer_prix ? "Prix affichés sur le document" : "Prix masqués sur le document")}
              >
                {devis.masquer_prix ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                {devis.masquer_prix ? "Afficher les prix" : "Cacher les prix"}
              </Button>
            )}
            <Link href="/espace-artisan/parametres" className="ml-2 text-xs text-brand-700 underline">
              Mise en page & charte (paramètres)
            </Link>
          </div>

          <DevisArtisanDocument devis={devis} totaux={totaux} settings={settings} />

          <div className="no-print mt-4 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setShowEmail(true)}>
              <Send className="h-4 w-4" /> Envoyer par e-mail
            </Button>
            <Button variant="outline" onClick={() => window.print()}>
              <Download className="h-4 w-4" /> Exporter en PDF
            </Button>
          </div>
        </div>
      )}

      {/* Dialogs */}
      <PiecesManagerDialog open={showPieces} onClose={() => setShowPieces(false)} pieces={devis.pieces} onChange={onPiecesChange} />
      <BibliothequePicker
        open={showBibliotheque}
        onClose={() => setShowBibliotheque(false)}
        onPick={(o) => {
          addLignes([ligneDepuisOuvrage(o, devis.pieces, { tvaRate: devis.tva_rate_defaut })], `Ajout bibliothèque : ${o.designation}`);
          setShowBibliotheque(false);
        }}
      />
      <SelectTravauxDialog
        open={showTravaux}
        onClose={() => setShowTravaux(false)}
        pieces={devis.pieces}
        onValidate={(travaux: TravailSelectionne[]) =>
          addLignes(
            travaux.map((t) => ligneDepuisOuvrage(t.item, devis.pieces, { tvaRate: devis.tva_rate_defaut, piecesConcernees: t.pieces_concernees })),
            `Travaux ajoutés (${travaux.length}) via scénarios`
          )
        }
      />
      <OuvrageFormDialog open={saveToBibInitial !== null} onClose={() => setSaveToBibInitial(null)} onSave={(o) => saveArticlePersonnel(o)} initial={saveToBibInitial} />
      <SendEmailDialog
        open={showEmail}
        onClose={() => setShowEmail(false)}
        defaultTo={devis.client?.email ?? ""}
        defaultSubject={`${libelleKind(kind)} ${devis.numero} — ${devis.titre_projet}`}
        defaultBody={`Bonjour,\n\nVeuillez trouver ci-joint notre ${libelleKind(kind).toLowerCase()} ${devis.numero} pour « ${devis.titre_projet} »${devis.masquer_prix ? "" : `, d'un montant de ${totaux ? formatEur(totaux.totalTTC) : ""} TTC`}.\n\nCordialement,\n${settings?.entreprise.nom ?? ""}`}
        onSent={() => {
          if (!devis.client) {
            setErreurEnvoi("Coordonnées client obligatoires avant l'envoi.");
            return;
          }
          setSent(true);
          changerStatut(devis.id, "envoye");
          setDevis({ ...devis, statut: "envoye" });
          log({ action: "envoi", detail: `${libelleKind(kind)} envoyé par e-mail à ${devis.client?.email ?? "—"}` });
        }}
      />
    </div>
  );
}

export default function EditeurPage() {
  return (
    <Suspense>
      <EditeurInner />
    </Suspense>
  );
}
