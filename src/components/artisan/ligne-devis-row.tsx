"use client";

/**
 * Ligne de devis artisan (v1 SortableLigneDevis) :
 *  - titres / sous-titres avec sous-total de section
 *  - ligne : désignation, quantité, unité, PU, TVA, total
 *  - panneau de calcul dépliable : pièces concernées, types de surface
 *    (surchargent le calcul auto), fourniture incluse (selon type_forfait)
 *  - tout changement de pièces / surfaces / fourniture déclenche le recalcul
 */
import { useState } from "react";
import { BookmarkPlus, Calculator, ChevronDown, ChevronUp, Home, Image as ImageIcon, Lock, LockOpen, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input, Select, Textarea } from "@/components/ui/input";
import { flagsForfait } from "@/calculateur/artisan";
import { formatEur, UNIT_LABELS } from "@/lib/utils";
import { cn } from "@/lib/utils";
import type { LigneDevisArtisan, PieceDevis, TypeSurface } from "@/types/artisan";

const TVA_OPTIONS = [0, 5.5, 10, 20];
// Référentiel complet des types de surface (méthode de calcul)
const SURFACES: { value: TypeSurface; label: string }[] = [
  { value: "sol", label: "Surface sol" },
  { value: "murs", label: "Surface murs" },
  { value: "plafond", label: "Surface plafond" },
  { value: "perimetre", label: "Périmètre" },
  { value: "volume", label: "Volume" },
];

export function LigneDevisRow({
  ligne,
  numero,
  pieces,
  sectionTotal,
  onPatch,
  onPatchRecalc,
  onRemove,
  onSaveToBibliotheque,
}: {
  ligne: LigneDevisArtisan;
  numero?: string;
  pieces: PieceDevis[];
  sectionTotal?: number;
  /** Patch simple (désignation, qty, PU, TVA…) — total recalculé par le parent. */
  onPatch: (patch: Partial<LigneDevisArtisan>) => void;
  /** Patch nécessitant le recalcul quantité+PU (pièces, surfaces, fourniture). */
  onPatchRecalc: (patch: Partial<LigneDevisArtisan>) => void;
  onRemove: () => void;
  onSaveToBibliotheque?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);

  /* ----------------------------- Titres / sous-titres ----------------------------- */
  if (ligne.type !== "ligne") {
    const isTitre = ligne.type === "titre";
    return (
      <div className={cn("flex items-start gap-2 rounded-lg px-3 py-2", isTitre ? "bg-brand-50" : "bg-slate-50")}>
        {numero && (
          <span className={cn("pt-2 font-bold", isTitre ? "text-brand-900" : "text-sm text-slate-600")}>
            {numero}
          </span>
        )}
        <Textarea
          value={ligne.designation}
          onChange={(e) => onPatch({ designation: e.target.value })}
          className={cn(
            "min-h-10 flex-1 resize-none border-transparent bg-transparent p-1.5",
            isTitre ? "text-base font-bold text-brand-900" : "text-sm font-semibold text-slate-700"
          )}
          rows={1}
          placeholder={isTitre ? "Titre de section" : "Sous-titre"}
        />
        {sectionTotal !== undefined && sectionTotal > 0 && (
          <span className={cn("whitespace-nowrap pt-2 font-bold", isTitre ? "text-brand-900" : "text-sm text-slate-700")}>
            {formatEur(sectionTotal)}
          </span>
        )}
        <button onClick={onRemove} className="mt-1.5 rounded p-1 text-slate-400 hover:text-red-600" aria-label="Supprimer">
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    );
  }

  /* ----------------------------------- Ligne ----------------------------------- */

  const flags = flagsForfait(ligne.type_forfait);
  const aFourniture = (ligne.prix_fourniture ?? 0) > 0;
  const inclureFourniture = flags.fournitureObligatoire ? true : ligne.inclure_fourniture;
  const hasCalcContext = !!ligne.donnees_calcul || pieces.length > 0;

  const togglePiece = (pieceId: string) => {
    const next = ligne.pieces_concernees.includes(pieceId)
      ? ligne.pieces_concernees.filter((id) => id !== pieceId)
      : [...ligne.pieces_concernees, pieceId];
    onPatchRecalc({ pieces_concernees: next });
  };

  const toggleSurface = (s: TypeSurface) => {
    const next = ligne.types_surface.includes(s)
      ? ligne.types_surface.filter((t) => t !== s)
      : [...ligne.types_surface, s];
    onPatchRecalc({ types_surface: next });
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-white">
      <div className="grid grid-cols-[auto_1fr] gap-2 p-3 md:grid-cols-[2.5rem_minmax(180px,2fr)_5.5rem_4rem_6rem_5rem_6.5rem_auto] md:items-start">
        <span className="pt-2 text-xs font-medium text-slate-400">{numero}</span>

        {/* Désignation + badges pièces */}
        <div className="min-w-0">
          <Input
            className="h-9"
            value={ligne.designation}
            placeholder="Désignation"
            onChange={(e) => onPatch({ designation: e.target.value })}
          />
          <div className="mt-1 flex flex-wrap items-center gap-1">
            {ligne.pieces_concernees.length > 0 && (
              <>
                <Home className="h-3 w-3 text-slate-400" />
                {ligne.pieces_concernees.map((id) => {
                  const p = pieces.find((x) => x.id === id);
                  return p ? (
                    <Badge key={id} variant="neutral" className="text-[10px]">{p.nom}</Badge>
                  ) : null;
                })}
              </>
            )}
            {ligne.needs_manual_validation && <Badge variant="warning" className="text-[10px]">à valider</Badge>}
            {ligne.ajustee && <Badge variant="accent" className="text-[10px]">ajustée</Badge>}
            {ligne.verrouillee && <Badge variant="neutral" className="text-[10px]">verrouillée</Badge>}
            {hasCalcContext && (
              <button
                onClick={() => setExpanded(!expanded)}
                className="ml-1 inline-flex items-center gap-1 text-[11px] font-medium text-brand-700 hover:underline"
              >
                <Calculator className="h-3 w-3" />
                Calcul {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
              </button>
            )}
          </div>
        </div>

        <div>
          <Input
            className="h-9 text-right"
            type="number"
            step={0.01}
            min={0}
            value={ligne.quantite || ""}
            onChange={(e) => onPatch({ quantite: parseFloat(e.target.value) || 0 })}
            aria-label="Quantité"
          />
        </div>
        <span className="pt-2 text-sm text-slate-500">{UNIT_LABELS[ligne.unite] ?? ligne.unite}</span>
        <div>
          <Input
            className="h-9 text-right"
            type="number"
            step={0.01}
            min={0}
            value={ligne.prix_unitaire || ""}
            onChange={(e) => onPatch({ prix_unitaire: parseFloat(e.target.value) || 0 })}
            aria-label="Prix unitaire HT"
          />
        </div>
        <div>
          <Select
            className="h-9"
            value={ligne.tva_rate}
            onChange={(e) => onPatch({ tva_rate: parseFloat(e.target.value) })}
            aria-label="TVA"
          >
            {TVA_OPTIONS.map((t) => (
              <option key={t} value={t}>{t} %</option>
            ))}
          </Select>
        </div>
        <span className="pt-2 text-right text-sm font-semibold text-slate-800">{formatEur(ligne.prix_total)}</span>

        <div className="flex items-start gap-0.5 pt-1">
          <button
            onClick={() => onPatch({ verrouillee: !ligne.verrouillee })}
            className={cn(
              "rounded p-1",
              ligne.verrouillee ? "text-brand-700" : "text-slate-300 hover:text-slate-500"
            )}
            title={
              ligne.verrouillee
                ? "Ligne verrouillée — exclue de la répartition des ajustements globaux"
                : "Verrouiller cette ligne (exclue des ajustements globaux)"
            }
          >
            {ligne.verrouillee ? <Lock className="h-4 w-4" /> : <LockOpen className="h-4 w-4" />}
          </button>
          {onSaveToBibliotheque && (
            <button
              onClick={onSaveToBibliotheque}
              className="rounded p-1 text-slate-400 hover:text-brand-700"
              title="Enregistrer dans ma bibliothèque"
            >
              <BookmarkPlus className="h-4 w-4" />
            </button>
          )}
          <button onClick={onRemove} className="rounded p-1 text-slate-400 hover:text-red-600" aria-label="Supprimer">
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Panneau de calcul */}
      {expanded && (
        <div className="space-y-3 border-t border-slate-100 bg-slate-50/60 p-4">
          {pieces.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-semibold text-slate-600">Pièces concernées</p>
              <div className="flex flex-wrap gap-2">
                {pieces.map((p) => (
                  <label
                    key={p.id}
                    className="flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs"
                  >
                    <input
                      type="checkbox"
                      className="h-3.5 w-3.5 accent-brand-700"
                      checked={ligne.pieces_concernees.includes(p.id)}
                      onChange={() => togglePiece(p.id)}
                    />
                    {p.nom}
                  </label>
                ))}
              </div>
            </div>
          )}

          <div>
            <p className="mb-1.5 text-xs font-semibold text-slate-600">
              Surfaces prises en compte
              <span className="ml-1 font-normal text-slate-400">
                (surchargent la base « {ligne.donnees_calcul?.raw ?? ligne.donnees_calcul?.base ?? "—"} »)
              </span>
            </p>
            <div className="flex gap-2">
              {SURFACES.map((s) => (
                <label
                  key={s.value}
                  className="flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs"
                >
                  <input
                    type="checkbox"
                    className="h-3.5 w-3.5 accent-brand-700"
                    checked={ligne.types_surface.includes(s.value)}
                    onChange={() => toggleSurface(s.value)}
                  />
                  {s.label}
                </label>
              ))}
            </div>
          </div>

          {aFourniture && (
            <div className="space-y-2">
              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-brand-700"
                  checked={inclureFourniture}
                  disabled={flags.fournitureObligatoire}
                  onChange={(e) => onPatchRecalc({ inclure_fourniture: e.target.checked })}
                />
                <span className="font-medium text-slate-700">
                  Inclure la fourniture
                  {ligne.fourniture_label ? ` — ${ligne.fourniture_label}` : ""} (
                  {formatEur(ligne.prix_fourniture ?? 0)}/u)
                </span>
                {flags.fournitureObligatoire && (
                  <Badge variant="neutral" className="text-[10px]">obligatoire — fourniture et pose</Badge>
                )}
                {flags.peutDesactiverFourniture && (
                  <Badge variant="neutral" className="text-[10px]">fourniture et/ou pose</Badge>
                )}
              </label>

              {inclureFourniture && (
                <div className="ml-6 space-y-2">
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600">
                    <input
                      type="checkbox"
                      className="h-3.5 w-3.5 accent-brand-700"
                      checked={ligne.visibilite_fourniture ?? false}
                      onChange={(e) => onPatch({ visibilite_fourniture: e.target.checked })}
                    />
                    Fourniture visible par le client sur le devis
                    <span className="text-slate-400">(le client pourra choisir la référence)</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <ImageIcon className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <Input
                      className="h-7 max-w-sm text-xs"
                      placeholder="URL de la photo produit (photo_produit)"
                      value={ligne.photo_produit ?? ""}
                      onChange={(e) => onPatch({ photo_produit: e.target.value || null })}
                    />
                    {ligne.photo_produit && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={ligne.photo_produit}
                        alt="Photo produit"
                        className="h-9 w-9 rounded border border-slate-200 object-cover"
                      />
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {(ligne.cout_main_oeuvre ?? 0) > 0 && (ligne.temps_pose ?? 0) > 0 && (
            <p className="text-[11px] text-slate-400">
              PU recalculé = temps de pose ({ligne.temps_pose} h) × coût MO ({formatEur(ligne.cout_main_oeuvre ?? 0)}/h)
              {inclureFourniture && (ligne.prix_fourniture ?? 0) > 0 ? " + fourniture" : ""} — modifié à chaque changement
              de pièces, surfaces ou fourniture.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
