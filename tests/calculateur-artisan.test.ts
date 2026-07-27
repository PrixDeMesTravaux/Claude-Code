/**
 * Tests du calculateur de l'éditeur artisan (logique portée de la v1).
 * Couvre : prix MO × temps + fourniture, présélections (pièces, surfaces,
 * fourniture selon type_forfait), surcharge des types de surface, recalcul
 * de ligne, totaux avec remise et TVA par taux.
 */
import { describe, expect, it } from "vitest";
import {
  calculerQuantiteSelonDonnees,
  calculerTotaux,
  computePieceMetrics,
  flagsForfait,
  ligneDepuisOuvrage,
  ligneTitre,
  makePiece,
  prixUnitaireArtisan,
  recalculerLigne,
  sousTotalSection,
  surfacesParDefaut,
} from "@/calculateur/artisan";
import type { Ouvrage, QuantityRule } from "@/types";
import type { PieceDevis } from "@/types/artisan";

const rule = (base: QuantityRule["base"], multiplier = 1, manual = false, raw: string | null = null): QuantityRule => ({
  base,
  multiplier,
  manual,
  raw,
});

const piece = (nom: string, l: number, w: number, h: number): PieceDevis =>
  makePiece({ nom, longueur: l, largeur: w, hauteur: h });

function makeOuvrage(partial: Partial<Ouvrage>): Ouvrage {
  return {
    id: "o-test",
    source: "test",
    phase: "Ouvrages",
    metier: "peinture",
    metier_label: "Peinture",
    categorie: "Cat",
    designation: "Ouvrage test",
    description: null,
    unite_calcul: "m2",
    unite_calcul_raw: "m2",
    prix_unitaire_ht: 11.9,
    donnees_calcul: rule("surface_murs", 1, false, "surface murs"),
    temps_pose: 0.3,
    cout_main_oeuvre: 25,
    fourniture_label: "seau de peinture",
    fourniture_url: null,
    prix_fourniture_unitaire: 2.5,
    unite_calcul_fourniture: rule("surface_murs", 1, false, "surface murs"),
    type_forfait: "fourniture_et_ou_pose",
    type_forfait_raw: "fourniture et/ou pose",
    visibilite_fourniture: false,
    photo_produit: null,
    warnings: [],
    ...partial,
  };
}

/* ------------------------------ Métrage pièce ------------------------------ */

describe("métrage pièce devis", () => {
  it("calcule surfaces, périmètre et volume", () => {
    const m = computePieceMetrics({ longueur: 4, largeur: 3, hauteur: 2.5 });
    expect(m.surface).toBe(12);
    expect(m.surfaceMurs).toBe(35);
    expect(m.surfacePlafond).toBe(12);
    expect(m.perimetre).toBe(14);
    expect(m.volume).toBe(30);
  });
});

/* --------------------------- Quantités & surcharge --------------------------- */

describe("quantités avec surcharge des types de surface (v1)", () => {
  const p1 = piece("Chambre", 4, 3, 2.5); // sol 12, murs 35, plafond 12
  const p2 = piece("Salon", 5, 4, 2.5); // sol 20, murs 45, plafond 20

  it("calcul auto selon la règle quand aucune surface cochée", () => {
    expect(calculerQuantiteSelonDonnees(rule("surface_murs"), [p1, p2], [])).toBe(80);
    expect(calculerQuantiteSelonDonnees(rule("surface_sol"), [p1, p2], [])).toBe(32);
    expect(calculerQuantiteSelonDonnees(rule("perimetre"), [p1, p2], [])).toBe(32);
    expect(calculerQuantiteSelonDonnees(rule("par_piece", 3), [p1, p2], [])).toBe(6);
    expect(calculerQuantiteSelonDonnees(rule("par_projet"), [p1, p2], [])).toBe(1);
  });

  it("les surfaces cochées SURCHARGENT la règle automatique", () => {
    // Règle murs, mais l'utilisateur coche sol + plafond → 12+12+20+20 = 64
    expect(
      calculerQuantiteSelonDonnees(rule("surface_murs"), [p1, p2], ["sol", "plafond"])
    ).toBe(64);
  });

  it("« surface sols /4 » applique le multiplicateur 0,25", () => {
    expect(calculerQuantiteSelonDonnees(rule("surface_sol", 0.25), [p1], [])).toBe(3);
  });

  it("mode manuel → 0 (l'utilisateur saisit la quantité)", () => {
    expect(calculerQuantiteSelonDonnees(rule("manuel", 1, true), [p1], [])).toBe(0);
  });

  it("temps estimé → 1 (le temps de pose porte la valeur)", () => {
    expect(calculerQuantiteSelonDonnees(rule("temps_estime", 1, true), [p1], [])).toBe(1);
  });
});

/* ------------------------------ Présélections ------------------------------ */

describe("présélections à l'ajout d'un ouvrage (v1)", () => {
  it("déduit les surfaces de la donnée de calcul brute", () => {
    expect(surfacesParDefaut(rule("surface_murs", 1, false, "surface murs"))).toEqual(["murs"]);
    expect(
      surfacesParDefaut(rule("surface_murs_plafond", 1, false, "surface murs et/ou plafonds"))
    ).toEqual(["murs", "plafond"]);
    expect(surfacesParDefaut(rule("surface_sol", 1, false, "surface sols"))).toEqual(["sol"]);
    expect(surfacesParDefaut(rule("par_piece", 1, false, "1 par pièce"))).toEqual([]);
  });

  it("fourniture forcée si « fourniture et pose », décochable si « et/ou »", () => {
    expect(flagsForfait("fourniture_et_pose")).toEqual({
      fournitureObligatoire: true,
      peutDesactiverFourniture: false,
      inclureFournitureDefaut: true,
    });
    expect(flagsForfait("fourniture_et_ou_pose")).toEqual({
      fournitureObligatoire: false,
      peutDesactiverFourniture: true,
      inclureFournitureDefaut: true,
    });
  });

  it("ligneDepuisOuvrage : pièces toutes cochées, surfaces déduites, quantité calculée", () => {
    const pieces = [piece("Chambre", 4, 3, 2.5), piece("Salon", 5, 4, 2.5)];
    const ligne = ligneDepuisOuvrage(makeOuvrage({}), pieces, { tvaRate: 10 });

    expect(ligne.pieces_concernees).toHaveLength(2);
    expect(ligne.types_surface).toEqual(["murs"]);
    expect(ligne.inclure_fourniture).toBe(true);
    expect(ligne.quantite).toBe(80); // murs 35 + 45
    // PU artisan = temps × MO + fourniture = 0,3 × 25 + 2,5 = 10
    expect(ligne.prix_unitaire).toBe(10);
    expect(ligne.prix_total).toBe(800);
    expect(ligne.tva_rate).toBe(10);
    expect(ligne.ouvrage_id).toBe("o-test");
  });
});

/* ------------------------------- Prix artisan ------------------------------- */

describe("prix unitaire artisan (MO × temps + fourniture)", () => {
  it("PU = temps_pose × cout_main_oeuvre quand fourniture exclue", () => {
    expect(
      prixUnitaireArtisan({ cout_main_oeuvre: 25, temps_pose: 0.3, prix_fourniture: 2.5, inclure_fourniture: false })
    ).toBe(7.5);
  });
  it("PU intègre la fourniture quand incluse", () => {
    expect(
      prixUnitaireArtisan({ cout_main_oeuvre: 25, temps_pose: 0.3, prix_fourniture: 2.5, inclure_fourniture: true })
    ).toBe(10);
  });
  it("repli sur prix_ht_unitaire sans MO/temps", () => {
    expect(
      prixUnitaireArtisan({ prix_ht_unitaire: 30, prix_fourniture: 15, inclure_fourniture: false })
    ).toBe(30);
    expect(
      prixUnitaireArtisan({ prix_ht_unitaire: 30, prix_fourniture: 15, inclure_fourniture: true })
    ).toBe(45);
  });
  it("repli sur prix_fourniture seul en dernier recours", () => {
    expect(prixUnitaireArtisan({ prix_fourniture: 15, inclure_fourniture: true })).toBe(15);
  });
});

/* ------------------------------ Recalcul de ligne ------------------------------ */

describe("recalcul de ligne (changement pièces / surfaces / fourniture)", () => {
  const pieces = [piece("Chambre", 4, 3, 2.5), piece("Salon", 5, 4, 2.5)];

  it("recalcule quantité et total quand on retire une pièce", () => {
    const ligne = ligneDepuisOuvrage(makeOuvrage({}), pieces, { tvaRate: 10 });
    const modifiee = recalculerLigne(
      { ...ligne, pieces_concernees: [pieces[0].id] },
      pieces
    );
    expect(modifiee.quantite).toBe(35); // murs chambre uniquement
    expect(modifiee.prix_total).toBe(350);
  });

  it("recalcule le PU quand on désactive la fourniture", () => {
    const ligne = ligneDepuisOuvrage(makeOuvrage({}), pieces, { tvaRate: 10 });
    const sansFourniture = recalculerLigne({ ...ligne, inclure_fourniture: false }, pieces);
    expect(sansFourniture.prix_unitaire).toBe(7.5);
    expect(sansFourniture.prix_total).toBe(600); // 80 × 7,5
  });

  it("conserve la quantité saisie en mode manuel", () => {
    const ligne = ligneDepuisOuvrage(
      makeOuvrage({ donnees_calcul: rule("manuel", 1, true, "manuel") }),
      pieces,
      { tvaRate: 10 }
    );
    const saisie = recalculerLigne({ ...ligne, quantite: 7, types_surface: [] }, pieces);
    expect(saisie.quantite).toBe(7);
  });
});

/* ---------------------------------- Totaux ---------------------------------- */

describe("totaux devis artisan (remise, TVA par taux)", () => {
  const lignes = [
    { ...ligneTitre("titre", "Peinture") },
    {
      ...ligneTitre("titre", ""),
      id: "l1",
      type: "ligne" as const,
      designation: "A",
      quantite: 10,
      unite: "m2",
      prix_unitaire: 10,
      prix_total: 100,
      tva_rate: 10,
      pieces_concernees: [],
      types_surface: [],
      inclure_fourniture: false,
    },
    {
      ...ligneTitre("titre", ""),
      id: "l2",
      type: "ligne" as const,
      designation: "B",
      quantite: 5,
      unite: "u",
      prix_unitaire: 20,
      prix_total: 100,
      tva_rate: 20,
      pieces_concernees: [],
      types_surface: [],
      inclure_fourniture: false,
    },
  ];

  it("agrège la TVA par taux", () => {
    const t = calculerTotaux(lignes, 0, "euros");
    expect(t.totalHT).toBe(200);
    expect(t.tvaParTaux).toEqual([
      { taux: 10, montant: 10 },
      { taux: 20, montant: 20 },
    ]);
    expect(t.totalTTC).toBe(230);
  });

  it("remise en % : TVA réduite au prorata", () => {
    const t = calculerTotaux(lignes, 10, "pourcentage");
    expect(t.montantRemise).toBe(20);
    expect(t.totalHT).toBe(180);
    expect(t.montantTVA).toBe(27); // 30 × 0,9
    expect(t.totalTTC).toBe(207);
  });

  it("remise en € appliquée au HT", () => {
    const t = calculerTotaux(lignes, 50, "euros");
    expect(t.totalHT).toBe(150);
    expect(t.totalTTC).toBe(172.5); // TVA 30 × 0,75 = 22,5
  });

  it("ajustement global en % sur les prix unitaires", () => {
    const t = calculerTotaux(lignes, 0, "euros", 10);
    expect(t.totalHT).toBeCloseTo(220);
  });

  it("sous-total de section : somme jusqu'au prochain titre", () => {
    expect(sousTotalSection(lignes, 0)).toBe(200);
  });
});
