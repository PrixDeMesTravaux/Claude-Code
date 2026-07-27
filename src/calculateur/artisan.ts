/**
 * Calculateur de l'éditeur de devis artisan — logique portée de la v1
 * (devis-facile-maison/src/lib/calcul-artisan-lignes.ts), adaptée aux règles
 * de quantification normalisées (QuantityRule).
 *
 * Différence clé avec le devis plateforme :
 *  - devis PLATEFORME (client) : prix de vente = prix_ht_unitaire × quantité
 *  - éditeur ARTISAN : prix unitaire = temps_pose × cout_main_oeuvre
 *    (+ prix_fourniture si incluse), avec prix_ht_unitaire en repli quand
 *    MO/temps sont absents. L'artisan reprice ainsi sur SES coûts réels.
 *
 * Présélections à l'ajout d'un ouvrage (v1) :
 *  - toutes les pièces du devis cochées par défaut
 *  - types de surface déduits de donnees_calcul (sol / murs / plafond)
 *  - fourniture incluse selon type_forfait (forcée si « fourniture et pose »,
 *    décochable si « fourniture et/ou pose »)
 *  - quantité calculée immédiatement, puis recalculée à chaque changement
 *    de pièces concernées ou de surfaces cochées.
 */
import type { Ouvrage, QuantityRule, TypeForfait } from "@/types";
import type { LigneDevisArtisan, PieceDevis, TotauxDevis, TypeSurface } from "@/types/artisan";

const round2 = (n: number) => Math.round(n * 100) / 100;

/* ------------------------------ Métrage pièce ------------------------------ */

/** Recalcule les grandeurs dérivées d'une pièce (fallback si absentes — v1 getMetrics). */
export function computePieceMetrics(p: Pick<PieceDevis, "longueur" | "largeur" | "hauteur">) {
  const l = Number(p.longueur) || 0;
  const w = Number(p.largeur) || 0;
  const h = Number(p.hauteur) || 0;
  return {
    surface: round2(l * w),
    surfaceMurs: round2((l + w) * 2 * h),
    surfacePlafond: round2(l * w),
    volume: round2(l * w * h),
    perimetre: round2(2 * (l + w)),
  };
}

export function makePiece(partial: Partial<PieceDevis> & { nom: string }): PieceDevis {
  const base = {
    id: partial.id ?? `piece-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    nom: partial.nom,
    type: partial.type ?? "chambre",
    longueur: partial.longueur ?? 4,
    largeur: partial.largeur ?? 3,
    hauteur: partial.hauteur ?? 2.5,
  };
  return { ...base, ...computePieceMetrics(base) };
}

/* --------------------------- Quantité d'une ligne --------------------------- */

/**
 * Calcule la quantité selon la règle normalisée et les pièces concernées.
 * Si l'utilisateur a coché des types de surface, ils SURCHARGENT le calcul
 * automatique (v1 : « cela permet de surcharger le calcul automatique »).
 */
export function calculerQuantiteSelonDonnees(
  rule: QuantityRule | null | undefined,
  pieces: PieceDevis[],
  typesSurface?: TypeSurface[]
): number {
  if (pieces.length === 0) return 0;

  // Surcharge manuelle par types de surface (référentiel complet :
  // sol, murs, plafond, périmètre, volume)
  if (typesSurface && typesSurface.length > 0) {
    let q = 0;
    for (const piece of pieces) {
      const m = computePieceMetrics(piece);
      for (const t of typesSurface) {
        if (t === "sol") q += piece.surface || m.surface;
        else if (t === "murs") q += piece.surfaceMurs || m.surfaceMurs;
        else if (t === "plafond") q += piece.surfacePlafond || m.surfacePlafond;
        else if (t === "perimetre") q += piece.perimetre || m.perimetre;
        else if (t === "volume") q += piece.volume || m.volume;
      }
    }
    return round2(q);
  }

  if (!rule) return 0;

  let q = 0;
  // Fallback v1 : si une grandeur stockée est absente/0, on la recalcule depuis L×l×H.
  const sum = (pick: (p: PieceDevis) => number) => {
    for (const piece of pieces) {
      const m = computePieceMetrics(piece);
      q += pick({
        ...piece,
        surface: piece.surface || m.surface,
        surfaceMurs: piece.surfaceMurs || m.surfaceMurs,
        surfacePlafond: piece.surfacePlafond || m.surfacePlafond,
        perimetre: piece.perimetre || m.perimetre,
        volume: piece.volume || m.volume,
      });
    }
  };

  switch (rule.base) {
    case "par_piece":
      q = pieces.length * rule.multiplier;
      break;
    case "par_projet":
      q = rule.multiplier;
      break;
    case "surface_sol":
      sum((p) => p.surface);
      q *= rule.multiplier; // gère « surface sols /4 » (multiplier 0.25)
      break;
    case "surface_murs":
      sum((p) => p.surfaceMurs);
      q *= rule.multiplier;
      break;
    case "surface_plafond":
      sum((p) => p.surfacePlafond);
      q *= rule.multiplier;
      break;
    case "surface_murs_plafond":
      sum((p) => p.surfaceMurs + p.surfacePlafond);
      q *= rule.multiplier;
      break;
    case "surface_sol_murs":
      sum((p) => p.surface + p.surfaceMurs);
      q *= rule.multiplier;
      break;
    case "perimetre":
      sum((p) => p.perimetre);
      q *= rule.multiplier;
      break;
    case "hauteur":
      sum((p) => p.hauteur);
      q *= rule.multiplier;
      break;
    case "temps_estime":
      // La quantité vaut 1 : le temps de pose porte la valeur (v1).
      q = 1;
      break;
    case "marche":
    case "manuel":
    default:
      // Mode manuel : l'utilisateur saisit la quantité lui-même (v1 → 0).
      q = 0;
      break;
  }

  return round2(q);
}

/* ------------------------- Présélections (ajout ouvrage) ------------------------- */

/** Surfaces présélectionnées d'après la base de calcul (v1 : déduit du libellé). */
export function surfacesParDefaut(rule: QuantityRule | null | undefined): TypeSurface[] {
  if (!rule) return [];
  const types: TypeSurface[] = [];
  const raw = (rule.raw ?? rule.base).toLowerCase();
  if (raw.includes("sol")) types.push("sol");
  if (raw.includes("mur")) types.push("murs");
  if (raw.includes("plafond")) types.push("plafond");
  return types;
}

export interface ForfaitFlags {
  /** La fourniture est obligatoire (« fourniture et pose » strict). */
  fournitureObligatoire: boolean;
  /** L'utilisateur peut activer/désactiver la fourniture (« et/ou »). */
  peutDesactiverFourniture: boolean;
  /** Fourniture incluse par défaut. */
  inclureFournitureDefaut: boolean;
}

export function flagsForfait(typeForfait: TypeForfait | null | undefined): ForfaitFlags {
  const fournitureObligatoire = typeForfait === "fourniture_et_pose";
  const peutDesactiverFourniture = typeForfait === "fourniture_et_ou_pose";
  return {
    fournitureObligatoire,
    peutDesactiverFourniture,
    inclureFournitureDefaut: fournitureObligatoire || peutDesactiverFourniture,
  };
}

/* ------------------------------ Prix d'une ligne ------------------------------ */

/**
 * Prix unitaire artisan :
 *   PU MO = temps_pose × cout_main_oeuvre ; PU fourniture = prix_fourniture si incluse.
 *   Repli (v1 OuvrageAutocomplete) : prix_ht_unitaire si pas de MO/temps,
 *   puis prix_fourniture seul.
 */
export function prixUnitaireArtisan(ligne: {
  cout_main_oeuvre?: number;
  temps_pose?: number;
  prix_fourniture?: number;
  prix_ht_unitaire?: number;
  inclure_fourniture: boolean;
}): number {
  const coutMO = ligne.cout_main_oeuvre || 0;
  const tempsPose = ligne.temps_pose || 0;
  const prixFourniture = ligne.prix_fourniture || 0;

  if (coutMO > 0 && tempsPose > 0) {
    let pu = coutMO * tempsPose;
    if (ligne.inclure_fourniture && prixFourniture > 0) pu += prixFourniture;
    return round2(pu);
  }
  if (ligne.prix_ht_unitaire && ligne.prix_ht_unitaire > 0) {
    let pu = ligne.prix_ht_unitaire;
    if (ligne.inclure_fourniture && prixFourniture > 0) pu += prixFourniture;
    return round2(pu);
  }
  return round2(prixFourniture);
}

/** Recalcule quantité + prix d'une ligne après changement de pièces / surfaces / fourniture. */
export function recalculerLigne(
  ligne: LigneDevisArtisan,
  pieces: PieceDevis[]
): LigneDevisArtisan {
  if (ligne.type !== "ligne") return ligne;

  const piecesConcernees = pieces.filter((p) => ligne.pieces_concernees.includes(p.id));
  const quantite = calculerQuantiteSelonDonnees(
    ligne.donnees_calcul,
    piecesConcernees,
    ligne.types_surface
  );

  // « Temps estimé des travaux » : montant = temps_pose × durée × prix_ht_unitaire
  // ⇒ PU = temps_pose × prix_ht_unitaire ; la quantité (jours) reste saisie par l'artisan.
  let prix_unitaire: number;
  if (ligne.donnees_calcul?.base === "temps_estime" && (ligne.prix_ht_unitaire ?? 0) > 0) {
    prix_unitaire = round2(
      (ligne.temps_pose || 1) * (ligne.prix_ht_unitaire ?? 0) +
        (ligne.inclure_fourniture ? ligne.prix_fourniture ?? 0 : 0)
    );
  } else {
    prix_unitaire = prixUnitaireArtisan(ligne);
  }

  // Quantité 0 (mode manuel) : on conserve la quantité saisie par l'utilisateur.
  const q = quantite > 0 ? quantite : ligne.quantite;
  return {
    ...ligne,
    quantite: q,
    prix_unitaire,
    prix_total: round2(q * prix_unitaire),
  };
}

/* ------------------------ Construction de ligne (ouvrage) ------------------------ */

let ligneCounter = 0;
const newId = () => `ligne-${Date.now()}-${ligneCounter++}`;

/**
 * Construit une ligne de devis depuis un ouvrage de la bibliothèque, avec les
 * présélections v1 : toutes les pièces cochées, surfaces déduites, fourniture
 * selon type_forfait, quantité calculée immédiatement.
 */
export function ligneDepuisOuvrage(
  ouvrage: Ouvrage,
  pieces: PieceDevis[],
  options: { tvaRate: number; piecesConcernees?: string[]; inclureFourniture?: boolean }
): LigneDevisArtisan {
  const flags = flagsForfait(ouvrage.type_forfait);
  const inclure_fourniture = options.inclureFourniture ?? flags.inclureFournitureDefaut;
  const pieces_concernees = options.piecesConcernees ?? pieces.map((p) => p.id);
  const types_surface = surfacesParDefaut(ouvrage.donnees_calcul);

  const base: LigneDevisArtisan = {
    id: newId(),
    type: "ligne",
    designation: ouvrage.designation ?? ouvrage.fourniture_label ?? "Ouvrage",
    description: ouvrage.description ?? undefined,
    quantite: 1,
    unite: ouvrage.unite_calcul || "u",
    prix_unitaire: 0,
    prix_total: 0,
    tva_rate: options.tvaRate,
    metier: ouvrage.metier,
    categorie: ouvrage.categorie ?? undefined,
    pieces_concernees,
    types_surface,
    donnees_calcul: ouvrage.donnees_calcul,
    unite_calcul_fourniture: ouvrage.unite_calcul_fourniture,
    type_forfait: ouvrage.type_forfait,
    inclure_fourniture,
    cout_main_oeuvre: ouvrage.cout_main_oeuvre ?? 0,
    temps_pose: ouvrage.temps_pose ?? 0,
    prix_fourniture: ouvrage.prix_fourniture_unitaire ?? 0,
    prix_ht_unitaire: ouvrage.prix_unitaire_ht ?? 0,
    fourniture_label: ouvrage.fourniture_label,
    visibilite_fourniture: ouvrage.visibilite_fourniture,
    photo_produit: ouvrage.photo_produit,
    ouvrage_id: ouvrage.id,
    needs_manual_validation: ouvrage.donnees_calcul?.manual ?? false,
  };

  return recalculerLigne(base, pieces);
}

export function ligneVide(tvaRate: number): LigneDevisArtisan {
  return {
    id: newId(),
    type: "ligne",
    designation: "",
    quantite: 1,
    unite: "u",
    prix_unitaire: 0,
    prix_total: 0,
    tva_rate: tvaRate,
    pieces_concernees: [],
    types_surface: [],
    inclure_fourniture: false,
  };
}

export function ligneTitre(type: "titre" | "sous-titre", designation: string): LigneDevisArtisan {
  return {
    id: newId(),
    type,
    designation,
    quantite: 0,
    unite: "u",
    prix_unitaire: 0,
    prix_total: 0,
    tva_rate: 0,
    pieces_concernees: [],
    types_surface: [],
    inclure_fourniture: false,
  };
}

/* --------------------------------- Totaux ---------------------------------- */

/**
 * Totaux du devis (v1 calculerTotaux) : TVA par taux ligne par ligne, remise
 * globale (€ ou %) appliquée au HT, TVA réduite au prorata de la remise.
 */
export function calculerTotaux(
  lignes: LigneDevisArtisan[],
  remise: number,
  typeRemise: "euros" | "pourcentage",
  ajustementGlobal = 0
): TotauxDevis {
  let totalHT = 0;
  const tvaParTauxMap = new Map<number, number>();

  for (const ligne of lignes) {
    if (ligne.type !== "ligne") continue;
    // Le prix_total de ligne (arrondi au centime) est AUTORITAIRE : c'est lui
    // qui figure sur le document. Le recalculer via quantité × PU créerait un
    // écart d'arrondi quand le PU porte 4 décimales (lignes ajustées).
    let total =
      ligne.prix_total ?? round2((ligne.quantite || 0) * (ligne.prix_unitaire || 0));
    if (!total) continue;
    if (ajustementGlobal !== 0) total = round2(total * (1 + ajustementGlobal / 100));
    totalHT += total;
    const taux = ligne.tva_rate ?? 20;
    tvaParTauxMap.set(taux, (tvaParTauxMap.get(taux) ?? 0) + total * (taux / 100));
  }

  const montantRemise = typeRemise === "pourcentage" ? totalHT * (remise / 100) : remise || 0;
  const totalHTAvantRemise = totalHT;
  totalHT = round2(totalHT - montantRemise);

  const ratioRemise = totalHTAvantRemise > 0 ? montantRemise / totalHTAvantRemise : 0;
  const tvaParTaux = [...tvaParTauxMap.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([taux, montant]) => ({ taux, montant: round2(montant * (1 - ratioRemise)) }));
  const montantTVA = round2(tvaParTaux.reduce((s, t) => s + t.montant, 0));

  return {
    totalHT,
    montantRemise: round2(montantRemise),
    tvaParTaux,
    montantTVA,
    totalTTC: round2(totalHT + montantTVA),
  };
}

/* ------------------------ Numérotation hiérarchique ------------------------ */

const ROMAINS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
function enRomain(n: number): string {
  if (n <= ROMAINS.length) return ROMAINS[n - 1];
  // Au-delà de X : composition simple (XI, XII…)
  return "X" + enRomain(n - 10);
}

function enLettre(n: number): string {
  // a..z puis aa, ab…
  let s = "";
  let x = n;
  while (x > 0) {
    x -= 1;
    s = String.fromCharCode(97 + (x % 26)) + s;
    x = Math.floor(x / 26);
  }
  return s;
}

/**
 * Numérotation hiérarchique des lignes du document :
 *   titre       → I, II, III…           (chiffres romains)
 *   sous-titre  → I.1, I.2…             (rattaché au titre courant)
 *   ouvrage     → I.1.a, I.1.b…         (rattaché au sous-titre courant,
 *                  I.a sans sous-titre, 1, 2… sans titre)
 * Le classement suit l'ordre des lignes : réorganiser par glisser-déposer
 * renumérote automatiquement.
 */
export function numerotationLignes(lignes: LigneDevisArtisan[]): Map<string, string> {
  const numeros = new Map<string, string>();
  let titre = 0;
  let sousTitre = 0;
  let ouvrage = 0;

  for (const l of lignes) {
    if (l.type === "titre") {
      titre += 1;
      sousTitre = 0;
      ouvrage = 0;
      numeros.set(l.id, enRomain(titre));
    } else if (l.type === "sous-titre") {
      sousTitre += 1;
      ouvrage = 0;
      numeros.set(l.id, titre > 0 ? `${enRomain(titre)}.${sousTitre}` : `${sousTitre}`);
    } else {
      ouvrage += 1;
      if (titre > 0 && sousTitre > 0) {
        numeros.set(l.id, `${enRomain(titre)}.${sousTitre}.${enLettre(ouvrage)}`);
      } else if (titre > 0) {
        numeros.set(l.id, `${enRomain(titre)}.${enLettre(ouvrage)}`);
      } else {
        numeros.set(l.id, `${ouvrage}`);
      }
    }
  }
  return numeros;
}

/** Déplace une ligne d'un index à un autre (glisser-déposer). */
export function deplacerLigne(
  lignes: LigneDevisArtisan[],
  fromIndex: number,
  toIndex: number
): LigneDevisArtisan[] {
  if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return lignes;
  const next = [...lignes];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

/* ----------------------- Document interne adaptatif ------------------------ */

/**
 * Document interne de validation recalculé EN DIRECT depuis les lignes du
 * devis artisan : quand l'artisan modifie une ligne (quantité, pièces,
 * fourniture, suppression…), temps de pose, coût MO, durée et points à
 * valider s'adaptent immédiatement.
 *
 *   temps de pose ligne = temps_pose × quantité
 *   coût MO ligne       = cout_main_oeuvre × temps_pose × quantité
 */
export function validationDocDepuisDevis(devis: {
  id: string;
  lignes: LigneDevisArtisan[];
  pieces: PieceDevis[];
}): import("@/types").ValidationDoc {
  const lignes = devis.lignes.filter((l) => l.type === "ligne");
  const HOURS_PER_DAY = 7;

  const docLines = lignes.map((l) => {
    const tempsPose = round2((l.temps_pose || 0) * (l.quantite || 0));
    const coutMO = round2(tempsPose * (l.cout_main_oeuvre || 0));
    const manualReasons: string[] = [];
    if (l.needs_manual_validation) manualReasons.push("Donnée de calcul en mode manuel — quantité à contrôler.");
    if (l.ajustee) manualReasons.push("Prix modifié par un ajustement global réparti.");
    if ((l.quantite || 0) === 0) manualReasons.push("Quantité nulle — ligne à compléter ou à supprimer.");
    if ((l.prix_unitaire || 0) === 0) manualReasons.push("Prix unitaire nul — à renseigner.");
    return {
      lineId: l.id,
      designation: l.designation || "(sans désignation)",
      metier: l.metier ?? "autre",
      quantity: l.quantite,
      unit: l.unite as import("@/types").UnitCode,
      calcBasisPose: l.types_surface.length
        ? `surfaces cochées : ${l.types_surface.join(" + ")}`
        : (l.donnees_calcul?.raw ?? l.donnees_calcul?.base ?? "saisie manuelle"),
      calcBasisFourniture: l.unite_calcul_fourniture?.raw ?? l.unite_calcul_fourniture?.base ?? "—",
      tempsPose,
      coutMainOeuvre: coutMO,
      needsManualValidation: manualReasons.length > 0,
      manualReasons,
    };
  });

  const totalHours = round2(docLines.reduce((s, l) => s + l.tempsPose, 0));
  const totalLaborCost = round2(docLines.reduce((s, l) => s + l.coutMainOeuvre, 0));
  const estimatedDays = Math.ceil((totalHours / HOURS_PER_DAY) * 10) / 10;

  const inconsistencies: string[] = [];
  if (devis.pieces.length === 0 && lignes.some((l) => l.donnees_calcul && l.donnees_calcul.base !== "manuel")) {
    inconsistencies.push("Aucune pièce définie : les quantités calculées sur des surfaces valent 0.");
  }
  for (const l of lignes) {
    if (l.pieces_concernees.some((id) => !devis.pieces.find((p) => p.id === id))) {
      inconsistencies.push(`${l.designation || "Ligne"} : référence une pièce supprimée du devis.`);
    }
  }

  return {
    quoteId: devis.id,
    createdAt: new Date().toISOString(),
    lines: docLines,
    totalHours,
    estimatedDays,
    costPerWorker: [1, 2, 3].map((workers) => ({
      workers,
      daysEach: Math.ceil((estimatedDays / workers) * 10) / 10,
    })),
    totalLaborCost,
    pointsToValidate: docLines
      .filter((l) => l.needsManualValidation)
      .map((l) => `${l.designation} — ${l.manualReasons.join(" ; ")}`),
    inconsistencies,
  };
}

/** Sous-total d'une section : somme des lignes jusqu'au prochain titre de même niveau. */
export function sousTotalSection(lignes: LigneDevisArtisan[], index: number): number {
  const section = lignes[index];
  if (section.type === "ligne") return 0;
  let total = 0;
  for (let i = index + 1; i < lignes.length; i++) {
    const l = lignes[i];
    if (l.type === "titre") break;
    if (l.type === "sous-titre" && section.type === "sous-titre") break;
    if (l.type === "ligne") total += l.prix_total || 0;
  }
  return round2(total);
}
