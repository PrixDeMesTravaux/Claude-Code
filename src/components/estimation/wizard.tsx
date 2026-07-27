"use client";

/**
 * Formulaire d'estimation multi-étapes (parcours client, CDC §4).
 * Produit un ProjectInput validé par Zod, transmis au moteur de chiffrage.
 *
 * Étapes : 1 Projet · 2 Profil & prestation · 3 Pièces & dimensions ·
 * 4 Travaux par pièce · 5 Photos & plans · 6 Coordonnées · 7 Estimation.
 */
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Camera,
  CheckCircle2,
  ChevronDown,
  FileText,
  Home,
  Landmark,
  Loader2,
  Package,
  Plus,
  Ruler,
  Trash2,
  User,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { FieldError, Input, Label, Select, Textarea } from "@/components/ui/input";
import { useEstimation, newRoom } from "@/hooks/use-estimation";
import { computeRoomMetrics } from "@/calculateur";
import { roomTypes, scenarios, scenariosForRoomType, predictedOuvrageIds } from "@/services/catalogue";
import { metierLabel } from "@/calculateur/moteur";
import { ProjectInputSchema } from "@/types/schemas";
import { cn, formatEur, formatQty, UNIT_LABELS } from "@/lib/utils";
import type { CustomFourniture, RoomInput, RoomWorkSelection, Scenario, ScenarioItem } from "@/types";

const PHASE_ORDER = ["Travaux préparatoires", "Ouvrages", "Finitions"];

/* ------------------------- Helpers de sélection de travaux ------------------------- */

/** Sélections normalisées (forme moderne) d'une pièce. */
function roomSelections(room: RoomInput): RoomWorkSelection[] {
  return (room.works as (RoomWorkSelection | string)[]).map((w) =>
    typeof w === "string" ? { scenarioId: w, ouvrageIds: [] } : w
  );
}
function findSelection(room: RoomInput, scenarioId: string): RoomWorkSelection | undefined {
  return roomSelections(room).find((s) => s.scenarioId === scenarioId);
}
function ouvragesParPhase(items: ScenarioItem[]): [string, ScenarioItem[]][] {
  const map = new Map<string, ScenarioItem[]>();
  for (const it of items) {
    const p = it.phase && it.phase.trim() ? it.phase : "Autres prestations";
    if (!map.has(p)) map.set(p, []);
    map.get(p)!.push(it);
  }
  return [...map.entries()].sort(
    (a, b) =>
      (PHASE_ORDER.indexOf(a[0]) === -1 ? 99 : PHASE_ORDER.indexOf(a[0])) -
      (PHASE_ORDER.indexOf(b[0]) === -1 ? 99 : PHASE_ORDER.indexOf(b[0]))
  );
}

const STEPS = [
  "Votre projet",
  "Profil & prestation",
  "Pièces & dimensions",
  "Travaux souhaités",
  "Photos & plans",
  "Coordonnées",
  "Votre estimation",
];

export function EstimationWizard() {
  const router = useRouter();
  const est = useEstimation();
  const { project, step, setStep, update } = est;
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generating, setGenerating] = useState(false);

  if (!est.hydrated) {
    return (
      <div className="flex min-h-96 items-center justify-center text-slate-400">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  const next = () => {
    const err = validateStep(step);
    setErrors(err);
    if (Object.keys(err).length === 0) setStep(Math.min(step + 1, STEPS.length - 1));
  };
  const prev = () => setStep(Math.max(step - 1, 0));

  function validateStep(s: number): Record<string, string> {
    const e: Record<string, string> = {};
    if (s === 0 && !project.project_name.trim()) e.project_name = "Donnez un nom à votre projet.";
    if (s === 2) {
      if (project.rooms.length === 0) e.rooms = "Ajoutez au moins une pièce.";
      project.rooms.forEach((r) => {
        if (!(r.length > 0 && r.width > 0 && r.height > 0))
          e[`room-${r.id}`] = "Dimensions incomplètes.";
      });
    }
    if (s === 3 && !project.rooms.some((r) => roomSelections(r).some((w) => w.ouvrageIds.length > 0)))
      e.works = "Sélectionnez au moins un ouvrage à réaliser.";
    return e;
  }

  const generate = () => {
    const parsed = ProjectInputSchema.safeParse(project);
    if (!parsed.success) {
      setErrors({ global: parsed.error.issues[0]?.message ?? "Formulaire incomplet." });
      return;
    }
    setGenerating(true);
    // Pipeline d'agents : orchestrateur → agents métiers → métreur → validation.
    est
      .finalize()
      .then(() => router.push("/devis"))
      .catch(() => {
        setGenerating(false);
        setErrors({ global: "Erreur lors de la génération du devis — réessayez." });
      });
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {/* Barre de progression */}
      <ol className="no-print mb-8 hidden items-center gap-1 lg:flex">
        {STEPS.map((label, i) => (
          <li key={label} className="flex flex-1 items-center gap-2">
            <button
              onClick={() => i < step && setStep(i)}
              className={cn(
                "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                i < step
                  ? "bg-emerald-500 text-white"
                  : i === step
                    ? "bg-brand-700 text-white"
                    : "bg-slate-200 text-slate-500"
              )}
            >
              {i < step ? <CheckCircle2 className="h-4 w-4" /> : i + 1}
            </button>
            <span className={cn("text-xs", i === step ? "font-semibold text-brand-800" : "text-slate-500")}>
              {label}
            </span>
            {i < STEPS.length - 1 && <span className="h-px flex-1 bg-slate-200" />}
          </li>
        ))}
      </ol>
      <p className="mb-6 text-sm font-medium text-brand-800 lg:hidden">
        Étape {step + 1}/{STEPS.length} — {STEPS[step]}
      </p>

      <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
        <div>
          {step === 0 && <StepProject est={est} errors={errors} />}
          {step === 1 && <StepProfile est={est} />}
          {step === 2 && <StepRooms est={est} errors={errors} />}
          {step === 3 && <StepWorks est={est} errors={errors} />}
          {step === 4 && <StepAttachments est={est} />}
          {step === 5 && <StepContact est={est} />}
          {step === 6 && <StepReview est={est} />}

          {errors.global && <FieldError>{errors.global}</FieldError>}

          <div className="mt-8 flex items-center justify-between">
            <Button variant="ghost" onClick={prev} disabled={step === 0}>
              <ArrowLeft className="h-4 w-4" /> Retour
            </Button>
            {step < STEPS.length - 1 ? (
              <Button onClick={next} size="lg">
                Continuer <ArrowRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button onClick={generate} variant="accent" size="lg" disabled={generating}>
                {generating ? <Loader2 className="h-5 w-5 animate-spin" /> : <FileText className="h-5 w-5" />}
                Générer mon devis
              </Button>
            )}
          </div>
        </div>

        {/* Estimation temps réel */}
        <aside className="no-print lg:sticky lg:top-20 lg:self-start">
          <Card className="border-brand-200 bg-brand-50/40">
            <CardContent className="p-5">
              <p className="text-sm font-semibold text-brand-900">Estimation en temps réel</p>
              {est.livePreview ? (
                <>
                  <p className="mt-3 text-3xl font-extrabold text-brand-800">
                    {formatEur(est.livePreview.quote.totals.totalTtc)}
                    <span className="ml-1 text-sm font-medium text-slate-500">TTC</span>
                  </p>
                  <div className="mt-3 space-y-1 text-sm text-slate-600">
                    <p>Total HT : {formatEur(est.livePreview.quote.totals.totalHt)}</p>
                    <p>{est.livePreview.quote.vat.label}</p>
                    <p>{est.livePreview.quote.lines.length} lignes · {est.livePreview.quote.groupsByMetier.length} corps d'état</p>
                  </div>
                </>
              ) : (
                <p className="mt-3 text-sm text-slate-500">
                  Ajoutez des pièces avec leurs dimensions et sélectionnez des travaux pour voir
                  l'estimation se construire.
                </p>
              )}
              <p className="mt-4 border-t border-brand-100 pt-3 text-xs text-slate-500">
                Estimation indicative calculée sur vos dimensions. Le devis détaillé est gratuit et
                sans engagement.
              </p>
            </CardContent>
          </Card>

          {/* Ajout d'une pièce disponible à toute étape de l'estimation */}
          <Button
            variant="secondary"
            className="mt-3 w-full"
            onClick={() => {
              est.addRoom(newRoom("chambre", `Pièce ${project.rooms.length + 1}`));
              setStep(2);
            }}
          >
            <Plus className="h-4 w-4" /> Ajouter une pièce
          </Button>
          {project.rooms.length > 0 && (
            <p className="mt-2 text-center text-xs text-slate-400">
              {project.rooms.length} pièce(s) dans le projet
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}

type Est = ReturnType<typeof useEstimation>;

/* ------------------------------ Étape 1 : projet ----------------------------- */

function StepProject({ est, errors }: { est: Est; errors: Record<string, string> }) {
  const { project, update } = est;
  return (
    <Card>
      <CardContent className="space-y-6 p-6">
        <div>
          <Label htmlFor="project_name">Nom du projet</Label>
          <Input
            id="project_name"
            placeholder="Ex : Rénovation appartement Lyon 7e"
            value={project.project_name}
            onChange={(e) => update({ project_name: e.target.value })}
          />
          <FieldError>{errors.project_name}</FieldError>
        </div>
        <div>
          <Label>Type de projet</Label>
          <div className="grid gap-3 sm:grid-cols-3">
            {(
              [
                { v: "renovation", label: "Rénovation", desc: "Logement existant" },
                { v: "construction", label: "Construction neuve", desc: "Bâtiment neuf" },
                { v: "extension", label: "Extension", desc: "Agrandissement" },
              ] as const
            ).map((o) => (
              <ChoiceCard
                key={o.v}
                active={project.work_nature === o.v}
                title={o.label}
                desc={o.desc}
                onClick={() => update({ work_nature: o.v })}
              />
            ))}
          </div>
        </div>
        {project.work_nature === "renovation" && (
          <div className="space-y-3 rounded-lg bg-slate-50 p-4">
            <label className="flex items-start gap-3 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 accent-brand-700"
                checked={!!project.dwelling_over_2_years}
                onChange={(e) => update({ dwelling_over_2_years: e.target.checked })}
              />
              <span>
                Le logement est achevé depuis <strong>plus de 2 ans</strong>
                <span className="block text-xs text-slate-500">Condition du taux de TVA réduit à 10 % pour les particuliers.</span>
              </span>
            </label>
            <label className="flex items-start gap-3 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 accent-brand-700"
                checked={!!project.energy_improvement}
                onChange={(e) => update({ energy_improvement: e.target.checked })}
              />
              <span>
                Travaux d'<strong>amélioration énergétique</strong> éligibles
                <span className="block text-xs text-slate-500">Taux de 5,5 % applicable sur certains travaux (option).</span>
              </span>
            </label>
          </div>
        )}
        <div>
          <Label htmlFor="description">Décrivez votre projet (optionnel)</Label>
          <Textarea
            id="description"
            placeholder="Contexte, contraintes, attentes particulières…"
            value={project.description}
            onChange={(e) => update({ description: e.target.value })}
          />
        </div>
      </CardContent>
    </Card>
  );
}

/* --------------------------- Étape 2 : profil & mode -------------------------- */

function StepProfile({ est }: { est: Est }) {
  const { project, update } = est;
  return (
    <Card>
      <CardContent className="space-y-6 p-6">
        <div>
          <Label>Vous êtes</Label>
          <div className="grid gap-3 sm:grid-cols-3">
            {(
              [
                { v: "particulier", label: "Particulier", icon: User, desc: "TVA réduite possible en rénovation" },
                { v: "entreprise", label: "Entreprise", icon: Building2, desc: "TVA 20 % récupérable" },
                { v: "collectivite", label: "Collectivité", icon: Landmark, desc: "Commune, établissement public" },
              ] as const
            ).map((o) => (
              <ChoiceCard
                key={o.v}
                active={project.client_profile === o.v}
                title={o.label}
                desc={o.desc}
                icon={<o.icon className="h-5 w-5" />}
                onClick={() => update({ client_profile: o.v })}
              />
            ))}
          </div>
        </div>
        <div>
          <Label>Mode de prestation</Label>
          <div className="grid gap-3 sm:grid-cols-2">
            <ChoiceCard
              active={project.supply_install === "fourniture_pose"}
              title="Fourniture + pose"
              desc="L'artisan fournit les matériaux et réalise les travaux. Devis complet."
              onClick={() => update({ supply_install: "fourniture_pose" })}
            />
            <ChoiceCard
              active={project.supply_install === "pose_seule"}
              title="Pose uniquement"
              desc="Vous fournissez les matériaux. Seule la main-d'œuvre est chiffrée — les ouvrages vendus uniquement « fourniture et pose » sont écartés."
              onClick={() => update({ supply_install: "pose_seule" })}
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

/* --------------------------- Étape 3 : pièces & dims -------------------------- */

function StepRooms({ est, errors }: { est: Est; errors: Record<string, string> }) {
  const { project, addRoom, removeRoom, updateRoom } = est;
  return (
    <div className="space-y-4">
      {errors.rooms && <FieldError>{errors.rooms}</FieldError>}
      {project.rooms.map((room) => (
        <RoomEditor
          key={room.id}
          room={room}
          error={errors[`room-${room.id}`]}
          onChange={(patch) => updateRoom(room.id, patch)}
          onRemove={() => removeRoom(room.id)}
        />
      ))}
      <Button
        variant="secondary"
        className="w-full"
        onClick={() => addRoom(newRoom("chambre", `Pièce ${project.rooms.length + 1}`))}
      >
        <Plus className="h-4 w-4" /> Ajouter une pièce
      </Button>
    </div>
  );
}

function RoomEditor({
  room,
  error,
  onChange,
  onRemove,
}: {
  room: RoomInput;
  error?: string;
  onChange: (patch: Partial<RoomInput>) => void;
  onRemove: () => void;
}) {
  const metrics = room.length > 0 && room.width > 0 ? computeRoomMetrics(room) : null;
  const numField = (v: number) => (v === 0 ? "" : String(v));
  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="grid flex-1 gap-3 sm:grid-cols-2">
            <div>
              <Label>Type de pièce</Label>
              <Select value={room.type} onChange={(e) => onChange({ type: e.target.value })}>
                {roomTypes.map((rt) => (
                  <option key={rt.id} value={rt.id}>
                    {rt.label}
                  </option>
                ))}
                <option value="autre">Autre</option>
              </Select>
            </div>
            <div>
              <Label>Nom de la pièce</Label>
              <Input
                placeholder="Ex : Chambre d'amis"
                value={room.name}
                onChange={(e) => onChange({ name: e.target.value })}
              />
            </div>
          </div>
          <button
            onClick={onRemove}
            className="mt-6 rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
            aria-label="Supprimer la pièce"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-3">
          {(
            [
              ["length", "Longueur (m)"],
              ["width", "Largeur (m)"],
              ["height", "Hauteur (m)"],
            ] as const
          ).map(([key, label]) => (
            <div key={key}>
              <Label>{label}</Label>
              <Input
                type="number"
                min={0}
                step={0.01}
                inputMode="decimal"
                value={numField(room[key])}
                onChange={(e) => onChange({ [key]: parseFloat(e.target.value) || 0 })}
              />
            </div>
          ))}
        </div>
        <FieldError>{error}</FieldError>

        {/* Ouvertures */}
        <div className="mt-4">
          <div className="flex items-center justify-between">
            <Label className="mb-0">Ouvertures (portes, fenêtres)</Label>
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                onChange({ openings: [...room.openings, { width: 0.9, height: 2.05, count: 1, label: "Porte" }] })
              }
            >
              <Plus className="h-3.5 w-3.5" /> Ajouter
            </Button>
          </div>
          {room.openings.map((o, i) => (
            <div key={i} className="mt-2 grid grid-cols-[1fr_1fr_1fr_auto] items-end gap-2">
              <div>
                <Label className="text-xs">Largeur (m)</Label>
                <Input
                  type="number"
                  step={0.01}
                  value={o.width || ""}
                  onChange={(e) => {
                    const openings = [...room.openings];
                    openings[i] = { ...o, width: parseFloat(e.target.value) || 0 };
                    onChange({ openings });
                  }}
                />
              </div>
              <div>
                <Label className="text-xs">Hauteur (m)</Label>
                <Input
                  type="number"
                  step={0.01}
                  value={o.height || ""}
                  onChange={(e) => {
                    const openings = [...room.openings];
                    openings[i] = { ...o, height: parseFloat(e.target.value) || 0 };
                    onChange({ openings });
                  }}
                />
              </div>
              <div>
                <Label className="text-xs">Nombre</Label>
                <Input
                  type="number"
                  min={1}
                  value={o.count}
                  onChange={(e) => {
                    const openings = [...room.openings];
                    openings[i] = { ...o, count: parseInt(e.target.value) || 1 };
                    onChange({ openings });
                  }}
                />
              </div>
              <button
                onClick={() => onChange({ openings: room.openings.filter((_, j) => j !== i) })}
                className="mb-1 rounded p-2 text-slate-400 hover:text-red-600"
                aria-label="Supprimer l'ouverture"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>

        <div className="mt-4">
          <Label>État actuel / description (optionnel)</Label>
          <Textarea
            className="min-h-16"
            placeholder="Ex : murs en bon état, ancien carrelage à déposer…"
            value={room.description ?? ""}
            onChange={(e) => onChange({ description: e.target.value })}
          />
        </div>

        {metrics && (
          <div className="mt-4 flex flex-wrap gap-2 rounded-lg bg-brand-50 p-3 text-xs text-brand-900">
            <Ruler className="h-4 w-4" />
            <span>Sol : <strong>{formatQty(metrics.surface_floor)} m²</strong></span>
            <span>· Murs nets : <strong>{formatQty(metrics.surface_walls)} m²</strong></span>
            <span>· Périmètre : <strong>{formatQty(metrics.perimeter)} ml</strong></span>
            <span>· Volume : <strong>{formatQty(metrics.volume)} m³</strong></span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/* ------------------------- Étape 4 : travaux par pièce ------------------------ */

function StepWorks({ est, errors }: { est: Est; errors: Record<string, string> }) {
  const { project } = est;
  if (project.rooms.length === 0)
    return <Card><CardContent className="p-6 text-sm text-slate-500">Ajoutez d'abord des pièces à l'étape précédente.</CardContent></Card>;

  return (
    <div className="space-y-6">
      {errors.works && <FieldError>{errors.works}</FieldError>}
      <p className="text-sm text-slate-600">
        Pour chaque pièce, dépliez un type de travaux puis cochez les ouvrages souhaités — seuls
        les ouvrages cochés sont chiffrés. Les ouvrages habituels sont pré-cochés selon le type de
        pièce ; ajustez librement.
      </p>
      {project.rooms.map((room) => (
        <RoomWorks key={room.id} room={room} est={est} />
      ))}
    </div>
  );
}

/** Sélection des travaux d'UNE pièce : scénarios filtrés par type de pièce. */
function RoomWorks({ room, est }: { room: RoomInput; est: Est }) {
  const { updateRoom } = est;
  // Scénarios pertinents pour le type de pièce (matrice Capibat).
  const applicables = useMemo(() => scenariosForRoomType(room.type), [room.type]);
  const byMetier = useMemo(() => {
    const map = new Map<string, Scenario[]>();
    for (const s of applicables) {
      const key = s.metiers[0] ?? "autre";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(s);
    }
    return [...map.entries()];
  }, [applicables]);

  const selections = roomSelections(room);
  const nbOuvrages = selections.reduce((n, s) => n + s.ouvrageIds.length, 0);

  /** Active/désactive un scénario (présélection des ouvrages via la matrice). */
  const toggleScenario = (scenario: Scenario, on: boolean) => {
    const others = selections.filter((s) => s.scenarioId !== scenario.id);
    if (!on) {
      updateRoom(room.id, { works: others });
      return;
    }
    const predicted = predictedOuvrageIds(scenario, room.type);
    updateRoom(room.id, { works: [...others, { scenarioId: scenario.id, ouvrageIds: predicted }] });
  };

  /** Coche/décoche un ouvrage précis dans un scénario. */
  const toggleOuvrage = (scenario: Scenario, itemId: string, on: boolean) => {
    const sel = findSelection(room, scenario.id);
    const others = selections.filter((s) => s.scenarioId !== scenario.id);
    const current = sel?.ouvrageIds ?? [];
    const next = on ? [...new Set([...current, itemId])] : current.filter((id) => id !== itemId);
    if (next.length === 0 && !sel?.customFournitures) {
      updateRoom(room.id, { works: others });
    } else {
      updateRoom(room.id, {
        works: [...others, { scenarioId: scenario.id, ouvrageIds: next, customFournitures: sel?.customFournitures }],
      });
    }
  };

  const setCustomFourniture = (scenario: Scenario, itemId: string, cf: CustomFourniture | null) => {
    const sel = findSelection(room, scenario.id);
    const others = selections.filter((s) => s.scenarioId !== scenario.id);
    const customFournitures = { ...(sel?.customFournitures ?? {}) };
    if (cf) customFournitures[itemId] = cf;
    else delete customFournitures[itemId];
    updateRoom(room.id, {
      works: [
        ...others,
        {
          scenarioId: scenario.id,
          ouvrageIds: sel?.ouvrageIds ?? [],
          customFournitures: Object.keys(customFournitures).length ? customFournitures : undefined,
        },
      ],
    });
  };

  return (
    <Card>
      <CardContent className="p-5">
        <p className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
          <Home className="h-4 w-4 text-brand-700" />
          {room.name || roomTypes.find((rt) => rt.id === room.type)?.label || "Pièce"}
          {nbOuvrages > 0 && <Badge>{nbOuvrages} ouvrage(s)</Badge>}
        </p>
        {byMetier.length === 0 && (
          <p className="mt-3 text-sm text-slate-500">Aucun corps d'état applicable à ce type de pièce.</p>
        )}
        <div className="mt-4 space-y-4">
          {byMetier.map(([metier, list]) => (
            <div key={metier}>
              <p className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                <Wrench className="h-4 w-4 text-brand-700" /> {metierLabel(metier)}
              </p>
              <div className="mt-2 space-y-2">
                {list.map((scenario) => {
                  const sel = findSelection(room, scenario.id);
                  const actif = !!sel;
                  return (
                    <div key={scenario.id} className="rounded-lg border border-slate-200">
                      <label
                        className={cn(
                          "flex cursor-pointer items-center gap-2 px-4 py-2.5 text-sm",
                          actif ? "bg-brand-50 font-medium text-brand-900" : "text-slate-700"
                        )}
                      >
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-brand-700"
                          checked={actif}
                          onChange={(e) => toggleScenario(scenario, e.target.checked)}
                        />
                        {scenario.name}
                        <span className="text-xs font-normal text-slate-400">({scenario.items.length} ouvrages)</span>
                        {actif && (
                          <span className="ml-auto flex items-center gap-1 text-xs text-brand-700">
                            {sel!.ouvrageIds.length} sélectionné(s) <ChevronDown className="h-3 w-3" />
                          </span>
                        )}
                      </label>
                      {actif && (
                        <div className="space-y-3 border-t border-slate-100 p-3">
                          {ouvragesParPhase(scenario.items).map(([phase, items]) => (
                            <div key={phase}>
                              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">{phase}</p>
                              <div className="grid gap-1 sm:grid-cols-2">
                                {items.map((item) => (
                                  <OuvrageCheckbox
                                    key={item.id}
                                    item={item}
                                    checked={sel!.ouvrageIds.includes(item.id)}
                                    custom={sel!.customFournitures?.[item.id]}
                                    onToggle={(on) => toggleOuvrage(scenario, item.id, on)}
                                    onCustomChange={(cf) => setCustomFourniture(scenario, item.id, cf)}
                                  />
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

/** Case à cocher d'un ouvrage + saisie de la fourniture client si visible. */
function OuvrageCheckbox({
  item,
  checked,
  custom,
  onToggle,
  onCustomChange,
}: {
  item: ScenarioItem;
  checked: boolean;
  custom?: CustomFourniture;
  onToggle: (on: boolean) => void;
  onCustomChange: (cf: CustomFourniture | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const unite = UNIT_LABELS[item.unite_calcul] ?? item.unite_calcul;
  return (
    <div className={cn("rounded-lg p-2 text-sm", checked ? "bg-brand-50/60" : "hover:bg-slate-50")}>
      <label className="flex cursor-pointer items-start gap-2">
        <input
          type="checkbox"
          className="mt-0.5 h-4 w-4 accent-brand-700"
          checked={checked}
          onChange={(e) => onToggle(e.target.checked)}
        />
        <span className="flex-1 text-slate-700">
          {item.designation}
          {item.prix_unitaire_ht != null && (
            <span className="ml-1 text-xs text-slate-400">
              · {formatEur(item.prix_unitaire_ht)}/{unite}
            </span>
          )}
        </span>
      </label>

      {/* Fourniture visible : le client peut référencer sa propre fourniture */}
      {checked && item.visibilite_fourniture && (
        <div className="ml-6 mt-1">
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline"
          >
            <Package className="h-3 w-3" />
            {custom ? "Ma fourniture (modifier)" : "Choisir ma fourniture"}
          </button>
          {custom && (
            <span className="ml-2 text-xs text-slate-500">
              {custom.label || "Fourniture"} — {formatEur(custom.prixHt)} HT (+10 % marge appliquée)
            </span>
          )}
          {open && (
            <div className="mt-2 grid gap-2 rounded-lg border border-slate-200 bg-white p-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label className="text-xs">Désignation fourniture</Label>
                <Input
                  className="h-8 text-sm"
                  defaultValue={custom?.label ?? item.fourniture_label ?? ""}
                  onBlur={(e) => onCustomChange({ ...(custom ?? { prixHt: 0 }), label: e.target.value })}
                />
              </div>
              <div>
                <Label className="text-xs">Fournisseur</Label>
                <Input
                  className="h-8 text-sm"
                  defaultValue={custom?.fournisseur ?? ""}
                  onBlur={(e) => onCustomChange({ ...(custom ?? { prixHt: 0 }), fournisseur: e.target.value })}
                />
              </div>
              <div>
                <Label className="text-xs">Référence</Label>
                <Input
                  className="h-8 text-sm"
                  defaultValue={custom?.reference ?? ""}
                  onBlur={(e) => onCustomChange({ ...(custom ?? { prixHt: 0 }), reference: e.target.value })}
                />
              </div>
              <div className="sm:col-span-2">
                <Label className="text-xs">Lien produit</Label>
                <Input
                  className="h-8 text-sm"
                  placeholder="https://…"
                  defaultValue={custom?.lien ?? ""}
                  onBlur={(e) => onCustomChange({ ...(custom ?? { prixHt: 0 }), lien: e.target.value })}
                />
              </div>
              <div>
                <Label className="text-xs">Prix unitaire HT (€)</Label>
                <Input
                  className="h-8 text-sm"
                  type="number"
                  step={0.01}
                  min={0}
                  defaultValue={custom?.prixHt || ""}
                  onChange={(e) => {
                    const prix = parseFloat(e.target.value) || 0;
                    if (prix > 0) onCustomChange({ ...(custom ?? {}), prixHt: prix });
                    else onCustomChange(null);
                  }}
                />
              </div>
              <p className="self-end text-xs text-slate-400">
                Votre prix remplace le tarif par défaut (marge +10 % appliquée).
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* -------------------------- Étape 5 : photos & plans -------------------------- */

function StepAttachments({ est }: { est: Est }) {
  const { project, update } = est;
  return (
    <Card>
      <CardContent className="p-6">
        <p className="flex items-center gap-2 font-semibold text-slate-900">
          <Camera className="h-5 w-5 text-brand-700" /> Photos, plans et documents
        </p>
        <p className="mt-2 text-sm text-slate-600">
          Des photos des pièces et un plan (même à main levée) aident les artisans à affiner leur
          réponse. Optionnel mais recommandé.
        </p>
        <label className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 hover:border-brand-600 hover:bg-brand-50/30">
          <input
            type="file"
            multiple
            accept="image/*,.pdf"
            className="hidden"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []).map((f) => ({
                name: f.name,
                kind: f.type.startsWith("image/") ? ("photo" as const) : ("plan" as const),
              }));
              update({ attachments: [...project.attachments, ...files] });
            }}
          />
          <Camera className="mb-2 h-8 w-8 text-slate-400" />
          Cliquez pour ajouter des photos ou des plans PDF
          <span className="mt-1 text-xs text-slate-400">
            Les fichiers seront transmis aux artisans consultant votre demande (métadonnées EXIF supprimées).
          </span>
        </label>
        {project.attachments.length > 0 && (
          <ul className="mt-4 space-y-2 text-sm">
            {project.attachments.map((a, i) => (
              <li key={i} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
                <span className="flex items-center gap-2 text-slate-700">
                  <FileText className="h-4 w-4 text-brand-700" /> {a.name}
                  <Badge variant="neutral">{a.kind}</Badge>
                </span>
                <button
                  onClick={() => update({ attachments: project.attachments.filter((_, j) => j !== i) })}
                  className="text-slate-400 hover:text-red-600"
                  aria-label="Retirer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

/* ---------------------------- Étape 6 : coordonnées --------------------------- */

function StepContact({ est }: { est: Est }) {
  const { project, update } = est;
  const contact = project.contact ?? {};
  const setContact = (patch: Partial<NonNullable<typeof project.contact>>) =>
    update({ contact: { ...contact, ...patch } });
  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-4 p-6">
          <p className="font-semibold text-slate-900">Vos coordonnées</p>
          <p className="text-sm text-slate-500">
            Elles ne seront visibles que par les artisans que <strong>vous</strong> sélectionnerez.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Prénom</Label>
              <Input value={contact.firstName ?? ""} onChange={(e) => setContact({ firstName: e.target.value })} />
            </div>
            <div>
              <Label>Nom</Label>
              <Input value={contact.lastName ?? ""} onChange={(e) => setContact({ lastName: e.target.value })} />
            </div>
            <div>
              <Label>Email</Label>
              <Input type="email" value={contact.email ?? ""} onChange={(e) => setContact({ email: e.target.value })} />
            </div>
            <div>
              <Label>Téléphone</Label>
              <Input type="tel" value={contact.phone ?? ""} onChange={(e) => setContact({ phone: e.target.value })} />
            </div>
          </div>
        </CardContent>
      </Card>
      <AddressCard
        title="Adresse du chantier"
        value={project.site_address}
        onChange={(site_address) => update({ site_address })}
      />
      <AddressCard
        title="Adresse de facturation"
        subtitle="Laissez vide si identique à l'adresse du chantier."
        value={project.billing_address}
        onChange={(billing_address) => update({ billing_address })}
      />
    </div>
  );
}

function AddressCard({
  title,
  subtitle,
  value,
  onChange,
}: {
  title: string;
  subtitle?: string;
  value: Partial<{ line1: string; postalCode: string; city: string }>;
  onChange: (v: Partial<{ line1: string; postalCode: string; city: string }>) => void;
}) {
  return (
    <Card>
      <CardContent className="space-y-4 p-6">
        <p className="font-semibold text-slate-900">{title}</p>
        {subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}
        <div>
          <Label>Adresse</Label>
          <Input value={value.line1 ?? ""} onChange={(e) => onChange({ ...value, line1: e.target.value })} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label>Code postal</Label>
            <Input value={value.postalCode ?? ""} onChange={(e) => onChange({ ...value, postalCode: e.target.value })} />
          </div>
          <div>
            <Label>Ville</Label>
            <Input value={value.city ?? ""} onChange={(e) => onChange({ ...value, city: e.target.value })} />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

/* --------------------------- Étape 7 : récapitulatif -------------------------- */

function StepReview({ est }: { est: Est }) {
  const { project, livePreview } = est;
  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-6">
          <p className="text-lg font-bold text-slate-900">{project.project_name || "Votre projet"}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Badge>{{ renovation: "Rénovation", construction: "Construction neuve", extension: "Extension" }[project.work_nature]}</Badge>
            <Badge variant="neutral">{{ particulier: "Particulier", entreprise: "Entreprise", collectivite: "Collectivité" }[project.client_profile]}</Badge>
            <Badge variant="neutral">{project.supply_install === "fourniture_pose" ? "Fourniture + pose" : "Pose uniquement"}</Badge>
          </div>
          <ul className="mt-4 space-y-2 text-sm text-slate-700">
            {project.rooms.map((r) => {
              const m = r.length > 0 ? computeRoomMetrics(r) : null;
              return (
                <li key={r.id} className="rounded-lg bg-slate-50 p-3">
                  <strong>{r.name || roomTypes.find((rt) => rt.id === r.type)?.label}</strong>
                  {m && (
                    <span className="text-slate-500">
                      {" "}— {formatQty(m.surface_floor)} m² au sol · {formatQty(m.surface_walls)} m² de murs
                    </span>
                  )}
                  <span className="block text-xs text-slate-500">
                    {(() => {
                      const sels = roomSelections(r).filter((w) => w.ouvrageIds.length > 0);
                      if (sels.length === 0) return "Aucun ouvrage sélectionné";
                      return sels
                        .map((w) => {
                          const sc = scenarios.find((s) => s.id === w.scenarioId);
                          return sc ? `${sc.name} (${w.ouvrageIds.length})` : null;
                        })
                        .filter(Boolean)
                        .join(" · ");
                    })()}
                  </span>
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>
      {livePreview && (
        <Card className="border-emerald-200 bg-emerald-50/40">
          <CardContent className="p-6">
            <p className="font-semibold text-emerald-900">Votre estimation est prête</p>
            <p className="mt-2 text-3xl font-extrabold text-emerald-800">
              {formatEur(livePreview.quote.totals.totalTtc)} <span className="text-sm font-medium">TTC</span>
            </p>
            <p className="mt-1 text-sm text-emerald-700">{livePreview.quote.vat.label}</p>
            <p className="mt-3 text-sm text-slate-600">
              Cliquez sur « Générer mon devis » pour obtenir le devis détaillé au nom de
              PrixDeMesTravaux.fr, le télécharger en PDF et, si vous le souhaitez, le diffuser aux
              artisans de votre zone.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

/* --------------------------------- Helpers ---------------------------------- */

function ChoiceCard({
  active,
  title,
  desc,
  icon,
  onClick,
}: {
  active: boolean;
  title: string;
  desc: string;
  icon?: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-xl border p-4 text-left transition",
        active
          ? "border-brand-700 bg-brand-50 ring-1 ring-brand-700"
          : "border-slate-200 bg-white hover:border-brand-300"
      )}
    >
      <span className="flex items-center gap-2 font-semibold text-slate-900">
        {icon}
        {title}
      </span>
      <span className="mt-1 block text-xs text-slate-500">{desc}</span>
    </button>
  );
}
