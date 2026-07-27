/**
 * Types métier centraux de PrixDeMesTravaux.fr (Capibat).
 *
 * La nomenclature suit strictement le cahier des charges :
 * - colonnes de la base de prix (donnees_calcul, unite_calcul_fourniture, type_forfait…)
 * - règles RG-CALC-00 à RG-CALC-03 et RG-TVA-01.
 */

/* ----------------------------- Rôles & profils ----------------------------- */

export type UserRole = "client" | "artisan" | "partenaire" | "admin";

export type WorkNature = "renovation" | "construction" | "extension";
export type ClientProfile = "particulier" | "entreprise" | "collectivite";
export type SupplyMode = "fourniture_pose" | "pose_seule";

/* ------------------------------ Référentiels ------------------------------ */

/** Unités de vente normalisées (CDC §7.2). */
export type UnitCode = "u" | "m2" | "m3" | "ml" | "fft" | "fft_j" | "ens" | "marche";

/** Métiers / corps d'état. */
export type TradeSlug =
  | "plomberie"
  | "electricite"
  | "peinture"
  | "platrerie_isolation"
  | "revetement_sols_murs"
  | "chaufferie_aeration"
  | "menuiserie"
  | "maconnerie"
  | "toiture"
  | string;

/**
 * Base de quantification normalisée pour la pose (donnees_calcul)
 * et la fourniture (unite_calcul_fourniture).
 */
export type QuantityBase =
  | "par_piece" // n unité(s) par pièce concernée
  | "par_projet" // 1 seule unité pour tout le projet
  | "surface_murs" // somme des surfaces de murs nettes
  | "surface_sol" // somme des surfaces de sol
  | "surface_plafond" // somme des surfaces de plafond
  | "surface_murs_plafond" // murs + plafonds
  | "surface_sol_murs" // sol + murs (ambigu → validation manuelle)
  | "perimetre" // somme des périmètres
  | "hauteur" // somme des hauteurs
  | "marche" // nombre de marches (saisie manuelle)
  | "temps_estime" // durée estimée du chantier (jours)
  | "manuel"; // hypothèse + validation manuelle obligatoire (RG-CALC-00)

export interface QuantityRule {
  base: QuantityBase;
  /** Facteur multiplicateur ("5 par pièce" → 5 ; "surface sols /4" → 0.25). */
  multiplier: number;
  /** true ⇒ validation manuelle obligatoire avant émission (RG-CALC-00). */
  manual: boolean;
  /** Valeur brute de la base de prix, conservée pour traçabilité. */
  raw: string | null;
}

export type TypeForfait = "fourniture_et_pose" | "fourniture_et_ou_pose";

/* -------------------------------- Ouvrages -------------------------------- */

/** Ligne de la base de prix (un ouvrage), structure des fichiers métiers. */
export interface Ouvrage {
  id: string;
  source: string;
  /** Ordre d'exécution dans la base (tri logique des travaux). */
  ordre?: number;
  /** Feuille d'origine : Travaux préparatoires | Ouvrages | Finitions. */
  phase: string | null;
  metier: TradeSlug;
  metier_label: string | null;
  categorie: string | null;
  designation: string | null;
  description: string | null;
  unite_calcul: UnitCode;
  unite_calcul_raw: string | null;
  prix_unitaire_ht: number | null;
  donnees_calcul: QuantityRule;
  /** Temps de pose par unité (heures) — interne artisan. */
  temps_pose: number | null;
  /** Coût main-d'œuvre horaire (€/h) — interne artisan, jamais sur devis client. */
  cout_main_oeuvre: number | null;
  fourniture_label: string | null;
  fourniture_url: string | null;
  prix_fourniture_unitaire: number | null;
  unite_calcul_fourniture: QuantityRule;
  type_forfait: TypeForfait;
  type_forfait_raw: string | null;
  visibilite_fourniture: boolean;
  photo_produit: string | null;
  warnings: string[];
}

/** Scénario travaux : une prestation client reliée à une liste d'ouvrages. */
export interface ScenarioItem extends Ouvrage {
  ouvrage_ref: string | null;
}

export interface Scenario {
  id: string;
  name: string;
  metiers: TradeSlug[];
  items: ScenarioItem[];
}

/* ------------------------------ Types de pièces ----------------------------- */

export interface RoomType {
  id: string;
  label: string;
  unite: string | null;
  coefficient: number;
  categorie: string | null;
  atmosphere: "humide" | "seche";
  remarques: string | null;
  metiers: Record<string, boolean>;
}

/* ------------------------------ Saisie projet ------------------------------ */

export interface Opening {
  /** Largeur en mètres. */
  width: number;
  /** Hauteur en mètres. */
  height: number;
  /** Nombre d'ouvertures identiques. */
  count: number;
  label?: string;
}

/**
 * Fourniture référencée par le client (visibilite_fourniture = true).
 * Si un prix est saisi, il remplace le prix par défaut de l'ouvrage et le
 * moteur applique une marge fourniture (cf. FOURNITURE_CLIENT_MARGE).
 */
export interface CustomFourniture {
  label?: string;
  fournisseur?: string;
  reference?: string;
  lien?: string;
  /** Prix unitaire HT saisi par le client (avant marge). */
  prixHt: number;
}

/**
 * Sélection de travaux d'une pièce : un scénario, et SEULS les ouvrages cochés
 * (ouvrageIds) sont chiffrés. Les fournitures personnalisées sont indexées par
 * id d'ouvrage.
 */
export interface RoomWorkSelection {
  scenarioId: string;
  /** ids des ouvrages (items du scénario) retenus pour le chiffrage. */
  ouvrageIds: string[];
  /** Fournitures personnalisées par ouvrage (clé = item.id). */
  customFournitures?: Record<string, CustomFourniture>;
}

export interface RoomInput {
  id: string;
  name: string;
  /** id du RoomType. */
  type: string;
  /** Dimensions en mètres. */
  length: number;
  width: number;
  height: number;
  openings: Opening[];
  currentState?: string;
  description?: string;
  /**
   * Travaux sélectionnés pour cette pièce. Forme moderne : RoomWorkSelection[]
   * (sélection fine des ouvrages). La forme héritée `string[]` (ids de
   * scénarios = tous les ouvrages) reste acceptée par le moteur.
   */
  works: RoomWorkSelection[] | string[];
}

/** Grandeurs géométriques calculées par pièce (CDC §7.2). */
export interface RoomMetrics {
  surface_floor: number;
  surface_ceiling: number;
  perimeter: number;
  surface_walls_gross: number;
  surface_openings: number;
  surface_walls: number; // nette
  volume: number;
  height: number;
}

export interface Address {
  line1: string;
  line2?: string;
  postalCode: string;
  city: string;
  country?: string;
}

/** Contrat JSON du formulaire de demande (cf. CDC). */
export interface ProjectInput {
  project_name: string;
  work_nature: WorkNature;
  client_profile: ClientProfile;
  supply_install: SupplyMode;
  /** Logement achevé depuis plus de 2 ans (condition TVA 10 %). */
  dwelling_over_2_years?: boolean;
  /** Travaux d'amélioration énergétique éligibles au taux 5,5 % (option). */
  energy_improvement?: boolean;
  billing_address: Partial<Address>;
  site_address: Partial<Address>;
  rooms: RoomInput[];
  attachments: { name: string; kind: "photo" | "plan" | "document" }[];
  description: string;
  contact?: {
    firstName?: string;
    lastName?: string;
    email?: string;
    phone?: string;
  };
}

/* --------------------------------- TVA ------------------------------------ */

export interface VatRule {
  id: string;
  profile: ClientProfile | "*";
  nature: WorkNature | "*";
  /** Condition optionnelle. */
  condition?: "dwelling_over_2_years" | "energy_improvement";
  rate: number; // ex 0.10
  label: string;
  priority: number;
}

export interface VatResolution {
  rate: number;
  ruleId: string;
  label: string;
}

/* --------------------------------- Devis ----------------------------------- */

export type QuoteLineKind = "pose" | "fourniture" | "pose_et_fourniture";

/** Une ligne de devis, traçable jusqu'à l'ouvrage et au scénario d'origine. */
export interface QuoteLine {
  id: string;
  ouvrageId: string;
  scenarioId: string | null;
  scenarioName: string | null;
  metier: TradeSlug;
  phase: string | null;
  /** Ordre d'exécution (tri logique dans la phase). */
  ordre: number;
  categorie: string | null;
  /** ids des pièces concernées. */
  roomIds: string[];
  designation: string;
  description: string | null;
  kind: QuoteLineKind;
  quantity: number;
  unit: UnitCode;
  unitPriceHt: number;
  totalHt: number;
  vatRate: number;
  /** Détail pose/fourniture (interne + transparence de calcul). */
  poseHt: number;
  fournitureHt: number;
  quantityFourniture: number;
  /** Base de calcul utilisée — traçabilité (CDC §7.7). */
  calcBasis: {
    pose: QuantityRule;
    fourniture: QuantityRule;
  };
  /** true ⇒ la ligne requiert validation manuelle (RG-CALC-00). */
  needsManualValidation: boolean;
  manualReasons: string[];
  /** Fourniture visible client (visibilite_fourniture) : nom + photo sur le devis. */
  fournitureLabel?: string | null;
  fournitureVisible?: boolean;
  photoProduit?: string | null;
  /** Fourniture référencée par le client (remplace le prix par défaut, +marge). */
  customFourniture?: CustomFourniture | null;
  /* ------ Données internes artisan — JAMAIS sur le devis client (RG-CALC-03) ------ */
  internal: {
    tempsPoseTotal: number; // heures
    coutMainOeuvre: number; // €
  };
}

export interface QuoteTotals {
  totalHt: number;
  vatByRate: { rate: number; base: number; amount: number }[];
  totalVat: number;
  totalTtc: number;
}

export interface QuoteGroup {
  key: string;
  label: string;
  lines: QuoteLine[];
  subtotalHt: number;
}

/** Sous-chapitre = feuille (phase) : Travaux préparatoires / Ouvrages / Finitions. */
export interface QuotePhaseGroup {
  phase: string;
  label: string;
  lines: QuoteLine[];
  subtotalHt: number;
}

/** Chapitre = métier, contenant ses sous-chapitres par phase. */
export interface QuoteMetierGroup {
  metier: string;
  label: string;
  subtotalHt: number;
  phases: QuotePhaseGroup[];
}

export interface Quote {
  id: string;
  number: string;
  issuer: "platform" | "artisan";
  createdAt: string;
  validityDays: number;
  project: ProjectInput;
  roomMetrics: Record<string, RoomMetrics>;
  lines: QuoteLine[];
  groupsByMetier: QuoteGroup[];
  groupsByRoom: QuoteGroup[];
  /** Présentation chapitrée : métier → phase (feuille). */
  groupsByMetierPhase: QuoteMetierGroup[];
  totals: QuoteTotals;
  vat: VatResolution;
  /** Version de la base de prix utilisée — déterminisme (CDC §7.7). */
  priceBaseVersion: string;
  warnings: string[];
}

/* ----------------------- Document interne de validation --------------------- */

/** Document séparé, non visible client (RG-CALC-03). */
export interface ValidationDoc {
  quoteId: string;
  createdAt: string;
  lines: {
    lineId: string;
    designation: string;
    metier: TradeSlug;
    quantity: number;
    unit: UnitCode;
    calcBasisPose: string;
    calcBasisFourniture: string;
    tempsPose: number;
    coutMainOeuvre: number;
    needsManualValidation: boolean;
    manualReasons: string[];
  }[];
  /** Durée totale estimée du chantier (heures puis jours). */
  totalHours: number;
  estimatedDays: number;
  /** Coût MO par salarié pour 1..n intervenants. */
  costPerWorker: { workers: number; daysEach: number }[];
  totalLaborCost: number;
  pointsToValidate: string[];
  inconsistencies: string[];
}
