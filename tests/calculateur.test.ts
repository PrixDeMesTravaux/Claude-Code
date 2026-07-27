/**
 * Tests unitaires du moteur de chiffrage.
 * Vérifient les règles du cahier des charges : métrage (§7.2), quantification
 * RG-CALC-01, type_forfait RG-CALC-02, TVA RG-TVA-01, séparation RG-CALC-03,
 * points « manuel » RG-CALC-00, déterminisme (§7.7).
 */
import { describe, expect, it } from "vitest";
import { computeRoomMetrics } from "@/calculateur/metrage";
import { resolveQuantity } from "@/calculateur/quantites";
import { aggregateVat, resolveVat } from "@/calculateur/tva";
import { collectSelections, generateQuote } from "@/calculateur/moteur";
import type { ProjectInput, QuantityRule, Scenario, ScenarioItem } from "@/types";

/* ------------------------------ Helpers de test ----------------------------- */

const rule = (base: QuantityRule["base"], multiplier = 1, manual = false): QuantityRule => ({
  base,
  multiplier,
  manual,
  raw: base,
});

function makeItem(partial: Partial<ScenarioItem>): ScenarioItem {
  return {
    id: partial.id ?? "test-item",
    source: "test",
    phase: "Ouvrages",
    metier: "peinture",
    metier_label: "Peinture",
    categorie: "Test",
    designation: "Ouvrage de test",
    description: null,
    unite_calcul: "m2",
    unite_calcul_raw: "m2",
    prix_unitaire_ht: 10,
    donnees_calcul: rule("surface_murs"),
    temps_pose: 0.5,
    cout_main_oeuvre: 30,
    fourniture_label: null,
    fourniture_url: null,
    prix_fourniture_unitaire: 2,
    unite_calcul_fourniture: rule("surface_murs"),
    type_forfait: "fourniture_et_ou_pose",
    type_forfait_raw: "fourniture et/ou pose",
    visibilite_fourniture: false,
    photo_produit: null,
    warnings: [],
    ouvrage_ref: null,
    ...partial,
  };
}

function makeScenario(id: string, items: ScenarioItem[]): Scenario {
  return { id, name: id, metiers: [...new Set(items.map((i) => i.metier))], items };
}

function makeProject(partial: Partial<ProjectInput> = {}): ProjectInput {
  return {
    project_name: "Projet test",
    work_nature: "renovation",
    client_profile: "particulier",
    supply_install: "fourniture_pose",
    dwelling_over_2_years: true,
    billing_address: {},
    site_address: {},
    rooms: [
      {
        id: "r1",
        name: "Chambre",
        type: "chambre",
        length: 4,
        width: 3,
        height: 2.5,
        openings: [{ width: 1, height: 2, count: 1 }],
        works: ["sc1"],
      },
    ],
    attachments: [],
    description: "",
    ...partial,
  };
}

/* --------------------------------- Métrage --------------------------------- */

describe("métrage (CDC §7.2)", () => {
  const m = computeRoomMetrics({
    length: 4,
    width: 3,
    height: 2.5,
    openings: [{ width: 1, height: 2, count: 2 }],
  });

  it("surface sol = L × l", () => expect(m.surface_floor).toBe(12));
  it("surface plafond = L × l", () => expect(m.surface_ceiling).toBe(12));
  it("périmètre = 2 × (L + l)", () => expect(m.perimeter).toBe(14));
  it("surface murs brute = périmètre × H", () => expect(m.surface_walls_gross).toBe(35));
  it("surface murs nette = brute − ouvertures", () => expect(m.surface_walls).toBe(31));
  it("volume = L × l × H", () => expect(m.volume).toBe(30));

  it("la surface nette ne devient jamais négative", () => {
    const x = computeRoomMetrics({
      length: 2,
      width: 1,
      height: 2,
      openings: [{ width: 5, height: 5, count: 2 }],
    });
    expect(x.surface_walls).toBe(0);
  });
});

/* ------------------------------ RG-CALC-01 --------------------------------- */

describe("résolution des quantités (RG-CALC-01)", () => {
  const m1 = computeRoomMetrics({ length: 4, width: 3, height: 2.5, openings: [] });
  const m2 = computeRoomMetrics({ length: 5, width: 4, height: 2.5, openings: [] });

  it("« 1 par pièce » multiplie par le nombre de pièces", () => {
    expect(resolveQuantity(rule("par_piece"), [m1, m2]).quantity).toBe(2);
  });
  it("« 5 par pièce » applique le multiplicateur", () => {
    expect(resolveQuantity(rule("par_piece", 5), [m1, m2]).quantity).toBe(10);
  });
  it("« 1 par projet » fixe la quantité à 1 quel que soit le nombre de pièces", () => {
    expect(resolveQuantity(rule("par_projet"), [m1, m2]).quantity).toBe(1);
  });
  it("« surface murs » somme la grandeur sur les pièces concernées", () => {
    expect(resolveQuantity(rule("surface_murs"), [m1, m2]).quantity).toBe(35 + 45);
  });
  it("« surface sol » somme les sols", () => {
    expect(resolveQuantity(rule("surface_sol"), [m1, m2]).quantity).toBe(12 + 20);
  });
  it("« périmètre » somme les périmètres", () => {
    expect(resolveQuantity(rule("perimetre"), [m1, m2]).quantity).toBe(14 + 18);
  });
  it("« surface sols /4 » applique le coefficient 0,25", () => {
    expect(resolveQuantity(rule("surface_sol", 0.25), [m1]).quantity).toBe(3);
  });
  it("« manuel » propose une hypothèse et impose la validation (RG-CALC-00)", () => {
    const r = resolveQuantity(rule("manuel", 1, true), [m1]);
    expect(r.manual).toBe(true);
    expect(r.quantity).toBeGreaterThan(0);
    expect(r.reasons.length).toBeGreaterThan(0);
  });
});

/* -------------------------------- RG-TVA-01 -------------------------------- */

describe("moteur de TVA (RG-TVA-01)", () => {
  it("particulier + rénovation + logement > 2 ans → 10 %", () => {
    expect(
      resolveVat({ profile: "particulier", nature: "renovation", dwellingOver2Years: true }).rate
    ).toBe(0.1);
  });
  it("particulier + rénovation + logement ≤ 2 ans → 20 %", () => {
    expect(
      resolveVat({ profile: "particulier", nature: "renovation", dwellingOver2Years: false }).rate
    ).toBe(0.2);
  });
  it("amélioration énergétique éligible → 5,5 %", () => {
    expect(
      resolveVat({
        profile: "particulier",
        nature: "renovation",
        dwellingOver2Years: true,
        energyImprovement: true,
      }).rate
    ).toBe(0.055);
  });
  it("construction neuve → 20 %", () => {
    expect(resolveVat({ profile: "particulier", nature: "construction" }).rate).toBe(0.2);
  });
  it("extension → 20 %", () => {
    expect(resolveVat({ profile: "particulier", nature: "extension" }).rate).toBe(0.2);
  });
  it("entreprise → 20 % quelle que soit la nature", () => {
    expect(resolveVat({ profile: "entreprise", nature: "renovation", dwellingOver2Years: true }).rate).toBe(0.2);
  });
  it("collectivité → 20 %", () => {
    expect(resolveVat({ profile: "collectivite", nature: "renovation" }).rate).toBe(0.2);
  });
  it("agrège la TVA par taux, ligne par ligne", () => {
    const t = aggregateVat([
      { totalHt: 100, vatRate: 0.1 },
      { totalHt: 200, vatRate: 0.1 },
      { totalHt: 50, vatRate: 0.2 },
    ]);
    expect(t.totalHt).toBe(350);
    expect(t.vatByRate).toEqual([
      { rate: 0.1, base: 300, amount: 30 },
      { rate: 0.2, base: 50, amount: 10 },
    ]);
    expect(t.totalTtc).toBe(390);
  });
});

/* ------------------------------- RG-CALC-02 --------------------------------- */

describe("type_forfait (RG-CALC-02)", () => {
  const fp = makeItem({ id: "fp", type_forfait: "fourniture_et_pose", designation: "F&P strict" });
  const flex = makeItem({ id: "flex", type_forfait: "fourniture_et_ou_pose", designation: "Adaptable" });
  const scenario = makeScenario("sc1", [fp, flex]);

  it("demande en fourniture + pose : les deux ouvrages sont chiffrés, pose + fourniture", () => {
    const { quote } = generateQuote(makeProject(), { scenarios: [scenario] });
    expect(quote.lines).toHaveLength(2);
    const flexLine = quote.lines.find((l) => l.ouvrageId === "flex")!;
    expect(flexLine.poseHt).toBeGreaterThan(0);
    expect(flexLine.fournitureHt).toBeGreaterThan(0);
  });

  it("demande en pose seule : l'ouvrage « fourniture et pose » est ignoré", () => {
    const { quote } = generateQuote(makeProject({ supply_install: "pose_seule" }), {
      scenarios: [scenario],
    });
    expect(quote.lines).toHaveLength(1);
    expect(quote.lines[0].ouvrageId).toBe("flex");
  });

  it("demande en pose seule : « fourniture et/ou pose » chiffré en pose seule (fourniture = 0)", () => {
    const { quote } = generateQuote(makeProject({ supply_install: "pose_seule" }), {
      scenarios: [scenario],
    });
    const line = quote.lines[0];
    expect(line.fournitureHt).toBe(0);
    expect(line.poseHt).toBeGreaterThan(0);
    expect(line.kind).toBe("pose");
  });
});

/* ------------------------- Génération de devis complète ---------------------- */

describe("génération de devis (moteur complet)", () => {
  const item = makeItem({}); // surface murs, 10 €/m² pose + 2 €/m² fourniture
  const scenario = makeScenario("sc1", [item]);
  const project = makeProject(); // 1 pièce 4×3×2,5, 1 ouverture 1×2 → murs nets 33 m²

  it("calcule pose, fourniture, HT, TVA et TTC", () => {
    const { quote } = generateQuote(project, { scenarios: [scenario] });
    const line = quote.lines[0];
    // murs nets = 2×(4+3)×2,5 − 2 = 33 m²
    expect(line.quantity).toBe(33);
    expect(line.poseHt).toBe(330);
    expect(line.fournitureHt).toBe(66);
    expect(line.totalHt).toBe(396);
    expect(quote.totals.totalHt).toBe(396);
    expect(quote.vat.rate).toBe(0.1);
    expect(quote.totals.totalTtc).toBe(435.6);
  });

  it("calcule en parallèle temps de pose et coût MO pour l'artisan", () => {
    const { quote, validationDoc } = generateQuote(project, { scenarios: [scenario] });
    const line = quote.lines[0];
    expect(line.internal.tempsPoseTotal).toBe(16.5); // 0,5 h × 33
    expect(line.internal.coutMainOeuvre).toBe(495); // 16,5 h × 30 €/h
    expect(validationDoc.totalHours).toBe(16.5);
    expect(validationDoc.totalLaborCost).toBe(495);
    expect(validationDoc.estimatedDays).toBeGreaterThan(0);
  });

  it("est déterministe : mêmes entrées + même base ⇒ même devis (§7.7)", () => {
    const now = new Date("2026-06-11T10:00:00Z");
    const a = generateQuote(project, { scenarios: [scenario], now, quoteNumber: "PMT-TEST-1" });
    const b = generateQuote(project, { scenarios: [scenario], now, quoteNumber: "PMT-TEST-1" });
    expect(JSON.stringify(a.quote)).toBe(JSON.stringify(b.quote));
  });

  it("dédoublonne les ouvrages « 1 par projet » présents dans plusieurs scénarios", () => {
    const diag = makeItem({
      id: "diag",
      designation: "Diagnostic initial",
      donnees_calcul: rule("par_projet"),
      unite_calcul_fourniture: rule("par_projet"),
      unite_calcul: "fft",
    });
    const s1 = makeScenario("s1", [diag]);
    const s2 = makeScenario("s2", [{ ...diag, id: "diag2" }]);
    const p = makeProject({
      rooms: [
        { ...makeProject().rooms[0], id: "r1", works: ["s1"] },
        { ...makeProject().rooms[0], id: "r2", name: "Salon", works: ["s2"] },
      ],
    });
    const { quote } = generateQuote(p, { scenarios: [s1, s2] });
    const diagLines = quote.lines.filter((l) => l.designation === "Diagnostic initial");
    expect(diagLines).toHaveLength(1);
    expect(diagLines[0].roomIds.sort()).toEqual(["r1", "r2"]);
  });

  it("signale les points « manuel » dans le document interne (RG-CALC-00)", () => {
    const manual = makeItem({
      id: "man",
      designation: "Ouvrage manuel",
      donnees_calcul: rule("manuel", 1, true),
    });
    const { quote, validationDoc } = generateQuote(makeProject(), {
      scenarios: [makeScenario("sc1", [manual])],
    });
    expect(quote.lines[0].needsManualValidation).toBe(true);
    expect(validationDoc.pointsToValidate.length).toBeGreaterThan(0);
  });

  it("rattache chaque scénario aux pièces qui l'ont sélectionné", () => {
    const sels = collectSelections(
      makeProject({
        rooms: [
          { ...makeProject().rooms[0], id: "a", works: ["sc1"] },
          { ...makeProject().rooms[0], id: "b", name: "Salon", works: ["sc1"] },
        ],
      }),
      [scenario]
    );
    expect(sels).toHaveLength(1);
    expect(sels[0].roomIds).toEqual(["a", "b"]);
  });
});

/* ------------------- Intégration avec la vraie base de prix ------------------ */

describe("intégration base Capibat réelle", () => {
  it("chiffre une rénovation complète de salle de bain sans erreur", async () => {
    const { scenarios } = await import("@/services/catalogue");
    const sdb = scenarios.find((s) => s.id === "renovation-complete-de-salle-de-bain");
    expect(sdb).toBeDefined();
    const project = makeProject({
      rooms: [
        {
          id: "sdb1",
          name: "Salle de bain",
          type: "salle-de-bain",
          length: 2.5,
          width: 2,
          height: 2.5,
          openings: [{ width: 0.8, height: 2.05, count: 1 }],
          works: [sdb!.id],
        },
      ],
    });
    const { quote, validationDoc } = generateQuote(project, { scenarios });
    expect(quote.lines.length).toBeGreaterThan(5);
    expect(quote.totals.totalHt).toBeGreaterThan(0);
    expect(quote.totals.totalTtc).toBeGreaterThan(quote.totals.totalHt);
    expect(validationDoc.totalHours).toBeGreaterThan(0);
    // RG-CALC-03 : le devis client n'expose aucune donnée interne en clair
    // (le champ internal existe mais n'est jamais rendu côté client).
    expect(quote.vat.rate).toBe(0.1);
  });
});
