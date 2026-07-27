/**
 * Moteur de chiffrage paramétrique — cœur du système (CDC §7).
 *
 * Chaîne de traitement (§7.1) :
 *  1. Contexte projet (nature, profil, fourniture+pose / pose seule)
 *  2. Consolidation des grandeurs géométriques par pièce
 *  3. Quantité de POSE ← donnees_calcul (RG-CALC-01)
 *  4. Quantité de FOURNITURE ← unite_calcul_fourniture (RG-CALC-01)
 *  5. Application de type_forfait (RG-CALC-02)
 *  6. Prix unitaires et totaux
 *  7. Calcul parallèle temps de pose / coût MO — interne artisan (RG-CALC-03)
 *  8. TVA ligne par ligne puis agrégée par taux (RG-TVA-01)
 *  9. Agrégation lignes → groupes → totaux, devis traçable et déterministe (§7.7)
 *
 * Aucune dépendance UI ni réseau : fonctions pures, testables.
 */
import type {
  CustomFourniture,
  ProjectInput,
  Quote,
  QuoteGroup,
  QuoteLine,
  QuoteMetierGroup,
  RoomMetrics,
  RoomWorkSelection,
  Scenario,
  ScenarioItem,
  ValidationDoc,
  VatRule,
} from "@/types";
import { checkRoomConsistency, computeAllMetrics } from "./metrage";
import { disambiguateSolMurs, hoursToDays, resolveQuantity } from "./quantites";
import { aggregateVat, resolveVat } from "./tva";
import { coefficientPiece } from "@/services/normes";

export const PRICE_BASE_VERSION = "capibat-v0-2026-06";

/** Marge appliquée à la fourniture référencée par le client (+10 % HT). */
export const FOURNITURE_CLIENT_MARGE = 0.1;

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Ordre d'affichage des phases (feuilles) dans le devis chapitré. */
const PHASE_ORDER = ["Travaux préparatoires", "Ouvrages", "Finitions"];
function phaseRank(phase: string | null): number {
  const i = PHASE_ORDER.indexOf(phase ?? "");
  return i === -1 ? PHASE_ORDER.length : i;
}
function phaseLabel(phase: string | null): string {
  return phase && phase.trim() ? phase : "Autres prestations";
}

const METIER_LABELS: Record<string, string> = {
  plomberie: "Plomberie",
  electricite: "Électricité",
  peinture: "Peinture",
  platrerie_isolation: "Plâtrerie / Isolation",
  revetement_sols_murs: "Revêtement des sols et murs",
  chaufferie_aeration: "Chaufferie / Aération",
  menuiserie: "Menuiserie",
  maconnerie: "Maçonnerie",
  toiture: "Toiture",
};

export function metierLabel(slug: string): string {
  return METIER_LABELS[slug] ?? slug;
}

interface ScenarioSelection {
  scenario: Scenario;
  roomIds: string[];
}

/**
 * Unité de travail à chiffrer : un ouvrage précis (item), les pièces qui l'ont
 * retenu, et l'éventuelle fourniture personnalisée par le client. Seuls les
 * ouvrages cochés produisent une unité — c'est ce qui garantit qu'on ne
 * comptabilise pas tout le scénario.
 */
export interface WorkUnit {
  scenario: Scenario;
  item: ScenarioItem;
  roomIds: string[];
  customFourniture?: CustomFourniture | null;
}

/** Normalise une entrée `works` (forme moderne ou héritée). */
function normalizeWorkSelection(
  sel: RoomWorkSelection | string,
  byId: Map<string, Scenario>
): RoomWorkSelection {
  if (typeof sel === "string") {
    const scenario = byId.get(sel);
    return { scenarioId: sel, ouvrageIds: scenario ? scenario.items.map((i) => i.id) : [] };
  }
  return sel;
}

/**
 * Construit les unités de travail à partir des sélections de chaque pièce.
 * Les pièces qui retiennent le MÊME ouvrage avec la MÊME fourniture sont
 * agrégées en une seule unité (une seule ligne, quantité sommée).
 */
export function collectWorkUnits(project: ProjectInput, scenarios: Scenario[]): WorkUnit[] {
  const byId = new Map(scenarios.map((s) => [s.id, s]));
  const map = new Map<string, WorkUnit>();
  for (const room of project.rooms) {
    for (const raw of (room.works ?? []) as (RoomWorkSelection | string)[]) {
      const sel = normalizeWorkSelection(raw, byId);
      const scenario = byId.get(sel.scenarioId);
      if (!scenario) continue;
      for (const item of scenario.items) {
        if (!sel.ouvrageIds.includes(item.id)) continue;
        const cf = sel.customFournitures?.[item.id] ?? null;
        const sig = cf ? JSON.stringify(cf) : "";
        const key = `${scenario.id}|${item.id}|${sig}`;
        if (!map.has(key)) map.set(key, { scenario, item, roomIds: [], customFourniture: cf });
        map.get(key)!.roomIds.push(room.id);
      }
    }
  }
  return [...map.values()];
}

/** Regroupe, à partir des pièces saisies, chaque scénario avec les pièces qui l'ont sélectionné. */
export function collectSelections(project: ProjectInput, scenarios: Scenario[]): ScenarioSelection[] {
  const byId = new Map(scenarios.map((s) => [s.id, s]));
  const map = new Map<string, string[]>();
  for (const room of project.rooms) {
    for (const raw of (room.works ?? []) as (RoomWorkSelection | string)[]) {
      const id = typeof raw === "string" ? raw : raw.scenarioId;
      if (!byId.has(id)) continue;
      if (!map.has(id)) map.set(id, []);
      map.get(id)!.push(room.id);
    }
  }
  return [...map.entries()].map(([id, roomIds]) => ({ scenario: byId.get(id)!, roomIds }));
}

interface BuildLineCtx {
  project: ProjectInput;
  metrics: Record<string, RoomMetrics>;
  vatRate: number;
  estimatedDays?: number;
}

/** Coefficient moyen de complexité des pièces concernées (défaut 1). */
function averageCoefficient(rooms: ProjectInput["rooms"], roomIds: string[]): number {
  const types = roomIds.map((id) => rooms.find((r) => r.id === id)?.type).filter(Boolean) as string[];
  if (types.length === 0) return 1;
  const sum = types.reduce((a, t) => a + coefficientPiece(t), 0);
  return sum / types.length;
}

/**
 * Construit une ligne de devis pour une unité de travail (ouvrage + pièces).
 * Retourne null si l'ouvrage est exclu par type_forfait (RG-CALC-02).
 */
function buildLine(unit: WorkUnit, ctx: BuildLineCtx): QuoteLine | null {
  const { item, scenario, roomIds, customFourniture } = unit;
  const scenarioId = scenario.id;
  const scenarioName = scenario.name;
  const poseSeule = ctx.project.supply_install === "pose_seule";

  // RG-CALC-02 : un ouvrage « fourniture et pose » est ignoré si la demande est en pose seule.
  if (poseSeule && item.type_forfait === "fourniture_et_pose") return null;

  const roomMetrics = roomIds.map((id) => ctx.metrics[id]).filter(Boolean);
  const opts = { estimatedDays: ctx.estimatedDays };

  // 3. Quantité de pose ← donnees_calcul (« et/ou sols » tranché par la désignation)
  const poseRule = disambiguateSolMurs(item.donnees_calcul, item.designation);
  const pose = resolveQuantity(poseRule, roomMetrics, opts);
  // 4. Quantité de fourniture ← unite_calcul_fourniture
  const fournRule = disambiguateSolMurs(item.unite_calcul_fourniture, item.designation);
  const fourn = resolveQuantity(fournRule, roomMetrics, opts);

  const prixPose = item.prix_unitaire_ht ?? 0;
  // Fourniture client (visibilite_fourniture) : si un prix est saisi, il
  // REMPLACE le prix par défaut et le moteur applique la marge fourniture.
  const fournitureClient =
    item.visibilite_fourniture && customFourniture && customFourniture.prixHt > 0 ? customFourniture : null;
  const prixFourn = fournitureClient
    ? round2(fournitureClient.prixHt * (1 + FOURNITURE_CLIENT_MARGE))
    : item.prix_fourniture_unitaire ?? 0;

  const includeFourniture = !poseSeule; // « fourniture et/ou pose » : pose seule ⇒ fourniture à la charge du client

  // Coefficient de complexité de la/les pièce(s) (Matrice « Type de pièces ») :
  // applique la difficulté d'exécution au prix de POSE et au coût MO/temps,
  // pas à la géométrie (les surfaces restent réelles) ni aux fournitures.
  const roomCoeff = averageCoefficient(ctx.project.rooms, roomIds);
  const prixPoseCoeff = round2(prixPose * roomCoeff);

  // Montant de pose. Cas particulier « temps estimé des travaux » :
  // montant = temps_pose × durée estimée (quantité) × prix_ht_unitaire.
  const isTempsEstime = item.donnees_calcul.base === "temps_estime";
  const poseHt = isTempsEstime
    ? round2(pose.quantity * (item.temps_pose || 1) * prixPoseCoeff)
    : round2(pose.quantity * prixPoseCoeff);
  const fournitureHt = includeFourniture ? round2(fourn.quantity * prixFourn) : 0;
  const totalHt = round2(poseHt + fournitureHt);

  // 7. Données internes artisan — jamais publiées sur le devis client (RG-CALC-03).
  // Coût MO/temps majorés par le coefficient de complexité de la pièce.
  const tempsPoseTotal = round2((item.temps_pose ?? 0) * pose.quantity * roomCoeff);
  const coutMainOeuvre = round2(tempsPoseTotal * (item.cout_main_oeuvre ?? 0));

  const manualReasons = [
    ...pose.reasons,
    ...(includeFourniture ? fourn.reasons : []),
    ...item.warnings,
  ];
  const needsManualValidation = pose.manual || (includeFourniture && fourn.manual);

  return {
    id: `${scenarioId}--${item.id}`,
    ouvrageId: item.ouvrage_ref ?? item.id,
    scenarioId,
    scenarioName,
    metier: item.metier,
    phase: item.phase,
    ordre: item.ordre ?? 0,
    categorie: item.categorie,
    roomIds,
    designation: item.designation ?? "Ouvrage",
    description: item.description,
    kind: includeFourniture && fournitureHt > 0 ? "pose_et_fourniture" : "pose",
    quantity: pose.quantity,
    unit: item.unite_calcul,
    unitPriceHt: round2(prixPoseCoeff + (includeFourniture && fourn.quantity === pose.quantity ? prixFourn : 0)),
    totalHt,
    vatRate: ctx.vatRate,
    poseHt,
    fournitureHt,
    quantityFourniture: includeFourniture ? fourn.quantity : 0,
    calcBasis: { pose: poseRule, fourniture: fournRule },
    needsManualValidation,
    manualReasons,
    // Fourniture visible client : nom (et photo) affichés sur le devis ;
    // une fois 3 artisans intéressés, le client peut choisir la référence.
    fournitureLabel: fournitureClient?.label || item.fourniture_label,
    fournitureVisible: item.visibilite_fourniture && includeFourniture,
    photoProduit: item.photo_produit,
    customFourniture: fournitureClient,
    internal: { tempsPoseTotal, coutMainOeuvre },
  };
}

/**
 * Dédoublonnage des ouvrages « 1 par projet » sélectionnés via plusieurs
 * scénarios (ex : diagnostic initial) : une seule occurrence par projet.
 */
function dedupePerProject(lines: QuoteLine[]): QuoteLine[] {
  const seen = new Map<string, QuoteLine>();
  const out: QuoteLine[] = [];
  for (const line of lines) {
    if (line.calcBasis.pose.base !== "par_projet") {
      out.push(line);
      continue;
    }
    const key = `${line.metier}|${line.designation}`;
    const existing = seen.get(key);
    if (!existing) {
      seen.set(key, line);
      out.push(line);
    } else {
      // Fusion : on rattache les pièces, sans re-facturer la ligne.
      existing.roomIds = [...new Set([...existing.roomIds, ...line.roomIds])];
    }
  }
  return out;
}

function groupBy(lines: QuoteLine[], key: (l: QuoteLine) => string, label: (k: string) => string): QuoteGroup[] {
  const map = new Map<string, QuoteLine[]>();
  for (const l of lines) {
    const k = key(l);
    if (!map.has(k)) map.set(k, []);
    map.get(k)!.push(l);
  }
  return [...map.entries()].map(([k, ls]) => ({
    key: k,
    label: label(k),
    lines: ls,
    subtotalHt: round2(ls.reduce((a, l) => a + l.totalHt, 0)),
  }));
}

/**
 * Présentation chapitrée : chapitre = métier, sous-chapitre = phase (feuille).
 * Conserve l'ordre des métiers d'apparition et l'ordre des phases (préparatoires
 * → ouvrages → finitions → autres).
 */
function buildMetierPhaseGroups(lines: QuoteLine[]): QuoteMetierGroup[] {
  const metiers = new Map<string, QuoteLine[]>();
  for (const l of lines) {
    if (!metiers.has(l.metier)) metiers.set(l.metier, []);
    metiers.get(l.metier)!.push(l);
  }
  return [...metiers.entries()].map(([metier, mLines]) => {
    const byPhase = new Map<string, QuoteLine[]>();
    for (const l of mLines) {
      const p = phaseLabel(l.phase);
      if (!byPhase.has(p)) byPhase.set(p, []);
      byPhase.get(p)!.push(l);
    }
    const phases = [...byPhase.entries()]
      .map(([label, pLines]) => ({
        phase: label,
        label,
        // Ordre d'exécution logique dans la phase (enduit → ouvrage → finition…).
        lines: [...pLines].sort((a, b) => a.ordre - b.ordre),
        subtotalHt: round2(pLines.reduce((a, l) => a + l.totalHt, 0)),
      }))
      .sort((a, b) => phaseRank(a.phase === "Autres prestations" ? null : a.phase) - phaseRank(b.phase === "Autres prestations" ? null : b.phase));
    return {
      metier,
      label: metierLabel(metier),
      subtotalHt: round2(mLines.reduce((a, l) => a + l.totalHt, 0)),
      phases,
    };
  });
}

export interface GenerateQuoteOptions {
  scenarios: Scenario[];
  vatRules?: VatRule[];
  now?: Date;
  quoteNumber?: string;
  validityDays?: number;
}

/* ----------------------------------------------------------------------------
 * Étapes exposées du moteur — utilisées par le pipeline d'agents :
 *   Agent Orchestre  → prepareContexte + collectSelections (récolte)
 *   Agents métiers   → sélection des ouvrages de leur corps d'état
 *   Agent Métreur    → metrerPropositions (structure et calcule les lignes,
 *                      présélections incluses) + assemblerDevis (édition)
 * -------------------------------------------------------------------------- */

export interface ContexteChiffrage {
  metrics: Record<string, RoomMetrics>;
  vat: ReturnType<typeof resolveVat>;
}

/** Étape 1-2 : contexte projet (métrage des pièces + TVA — RG-TVA-01). */
export function prepareContexte(project: ProjectInput, vatRules?: VatRule[]): ContexteChiffrage {
  return {
    metrics: computeAllMetrics(project.rooms),
    vat: resolveVat(
      {
        profile: project.client_profile,
        nature: project.work_nature,
        dwellingOver2Years: project.dwelling_over_2_years,
        energyImprovement: project.energy_improvement,
      },
      vatRules
    ),
  };
}

/**
 * Étapes 3-8 (Agent Métreur) : structure les lignes à partir des propositions
 * des agents métiers, calcule quantités (pose ← donnees_calcul, fourniture ←
 * unite_calcul_fourniture), applique type_forfait, et calcule en double passe
 * les lignes « temps estimé des travaux » (temps_pose × durée × prix).
 */
export function metrerPropositions(
  project: ProjectInput,
  ctx: ContexteChiffrage,
  units: WorkUnit[]
): QuoteLine[] {
  const buildCtx: BuildLineCtx = { project, metrics: ctx.metrics, vatRate: ctx.vat.rate };

  const firstPass: QuoteLine[] = [];
  const deferred: WorkUnit[] = [];
  for (const unit of units) {
    if (
      unit.item.donnees_calcul.base === "temps_estime" ||
      unit.item.unite_calcul_fourniture.base === "temps_estime"
    ) {
      deferred.push(unit);
      continue;
    }
    const line = buildLine(unit, buildCtx);
    if (line) firstPass.push(line);
  }

  // Durée estimée à partir des temps de pose, puis seconde passe.
  const hoursFirstPass = firstPass.reduce((a, l) => a + l.internal.tempsPoseTotal, 0);
  const estimatedDays = Math.max(1, Math.ceil(hoursToDays(hoursFirstPass)));
  const ctx2: BuildLineCtx = { ...buildCtx, estimatedDays };
  for (const unit of deferred) {
    const line = buildLine(unit, ctx2);
    if (line) firstPass.push(line);
  }

  return dedupePerProject(firstPass).filter((l) => l.totalHt > 0 || l.needsManualValidation);
}

/** Point d'entrée synchrone du moteur : ProjectInput → Quote + ValidationDoc. */
export function generateQuote(project: ProjectInput, options: GenerateQuoteOptions): { quote: Quote; validationDoc: ValidationDoc } {
  const ctx = prepareContexte(project, options.vatRules);
  const units = collectWorkUnits(project, options.scenarios);
  const lines = metrerPropositions(project, ctx, units);
  return assemblerDevis(project, ctx, lines, options);
}

/** Étapes 10-11 : agrégation, groupes, totaux, devis structuré + doc interne. */
export function assemblerDevis(
  project: ProjectInput,
  ctx: ContexteChiffrage,
  lines: QuoteLine[],
  options: Pick<GenerateQuoteOptions, "now" | "quoteNumber" | "validityDays">
): { quote: Quote; validationDoc: ValidationDoc } {
  const now = options.now ?? new Date();
  const { metrics, vat } = ctx;
  const totals = aggregateVat(lines);
  const groupsByMetier = groupBy(lines, (l) => l.metier, metierLabel);
  const groupsByMetierPhase = buildMetierPhaseGroups(lines);
  const roomNames = new Map(project.rooms.map((r) => [r.id, r.name]));
  const groupsByRoom = groupBy(
    lines,
    (l) => (l.roomIds.length === project.rooms.length || l.roomIds.length === 0 ? "__projet" : l.roomIds.join("+")),
    (k) =>
      k === "__projet"
        ? "Ensemble du projet"
        : k
            .split("+")
            .map((id) => roomNames.get(id) ?? id)
            .join(", ")
  );

  const warnings = [
    ...project.rooms.flatMap((r) => checkRoomConsistency(r)),
    ...(lines.some((l) => l.needsManualValidation)
      ? ["Ce devis contient des lignes à valider manuellement avant émission (RG-CALC-00)."]
      : []),
  ];

  const quote: Quote = {
    id: options.quoteNumber ?? `Q-${now.getTime().toString(36).toUpperCase()}`,
    number: options.quoteNumber ?? `PMT-${now.getFullYear()}-${String(now.getTime()).slice(-6)}`,
    issuer: "platform",
    createdAt: now.toISOString(),
    validityDays: options.validityDays ?? 30,
    project,
    roomMetrics: metrics,
    lines,
    groupsByMetier,
    groupsByRoom,
    groupsByMetierPhase,
    totals,
    vat,
    priceBaseVersion: PRICE_BASE_VERSION,
    warnings,
  };

  return { quote, validationDoc: buildValidationDoc(quote) };
}

/**
 * Document interne de validation — séparé du devis client (RG-CALC-03).
 * Contient coûts MO, temps de pose, coût par salarié, points à valider.
 */
export function buildValidationDoc(quote: Quote): ValidationDoc {
  const totalHours = round2(quote.lines.reduce((a, l) => a + l.internal.tempsPoseTotal, 0));
  const totalLaborCost = round2(quote.lines.reduce((a, l) => a + l.internal.coutMainOeuvre, 0));
  const estimatedDays = hoursToDays(totalHours);

  const pointsToValidate = quote.lines
    .filter((l) => l.needsManualValidation)
    .map((l) => `${l.designation} — ${l.manualReasons.join(" ; ") || "validation manuelle requise"}`);

  return {
    quoteId: quote.id,
    createdAt: quote.createdAt,
    lines: quote.lines.map((l) => ({
      lineId: l.id,
      designation: l.designation,
      metier: l.metier,
      quantity: l.quantity,
      unit: l.unit,
      calcBasisPose: l.calcBasis.pose.raw ?? l.calcBasis.pose.base,
      calcBasisFourniture: l.calcBasis.fourniture.raw ?? l.calcBasis.fourniture.base,
      tempsPose: l.internal.tempsPoseTotal,
      coutMainOeuvre: l.internal.coutMainOeuvre,
      needsManualValidation: l.needsManualValidation,
      manualReasons: l.manualReasons,
    })),
    totalHours,
    estimatedDays,
    costPerWorker: [1, 2, 3].map((workers) => ({
      workers,
      daysEach: Math.ceil((estimatedDays / workers) * 10) / 10,
    })),
    totalLaborCost,
    pointsToValidate,
    inconsistencies: quote.warnings,
  };
}
