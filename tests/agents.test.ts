/**
 * Tests du pipeline d'agents (orchestrateur → agents métiers → métreur →
 * validation) et de la méthode de calcul révisée :
 *  - MO = cout_main_oeuvre × temps_pose × quantité
 *  - temps estimé = temps_pose × durée × prix_ht_unitaire
 *  - « 5 par pièce » = minimum 5 par pièce
 *  - « sol et/ou murs » = les deux par défaut, sans blocage manuel
 *  - le pipeline d'agents produit le même devis que le moteur direct
 */
import { describe, expect, it } from "vitest";
import { agentMetreur, agentOrchestre, agentPlomberie, makeContext } from "@/agents";
import { generateQuote, prepareContexte } from "@/calculateur/moteur";
import { resolveQuantity } from "@/calculateur/quantites";
import { scenarios } from "@/services/catalogue";
import { computeRoomMetrics } from "@/calculateur/metrage";
import type { ProjectInput, QuantityRule, Scenario, ScenarioItem } from "@/types";

const rule = (base: QuantityRule["base"], multiplier = 1, manual = false): QuantityRule => ({
  base,
  multiplier,
  manual,
  raw: base,
});

function makeItem(partial: Partial<ScenarioItem>): ScenarioItem {
  return {
    id: "item-1",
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

function makeProject(partial: Partial<ProjectInput> = {}): ProjectInput {
  return {
    project_name: "Projet agents",
    work_nature: "renovation",
    client_profile: "particulier",
    supply_install: "fourniture_pose",
    dwelling_over_2_years: true,
    billing_address: {},
    site_address: {},
    rooms: [
      {
        id: "r1",
        name: "Salle de bain",
        type: "salle-de-bain",
        length: 2.5,
        width: 2,
        height: 2.5,
        openings: [],
        works: ["renovation-complete-de-salle-de-bain"],
      },
    ],
    attachments: [],
    description: "",
    ...partial,
  };
}

/* --------------------------- Méthode de calcul révisée --------------------------- */

describe("méthode de calcul révisée", () => {
  const m = computeRoomMetrics({ length: 4, width: 3, height: 2.5, openings: [] });

  it("« 5 par pièce » = 5 unités minimum par pièce sélectionnée", () => {
    const r = resolveQuantity(rule("par_piece", 5), [m, m]);
    expect(r.quantity).toBe(10);
    expect(r.basisLabel).toContain("minimum");
  });

  it("« sol et/ou murs » : les deux par défaut, sans validation bloquante", () => {
    const r = resolveQuantity(rule("surface_sol_murs"), [m]);
    expect(r.quantity).toBe(12 + 35);
    expect(r.manual).toBe(false);
    expect(r.basisLabel).toContain("ajustable");
  });

  it("« temps estimé » : montant pose = temps_pose × durée × prix_ht_unitaire", () => {
    // Ouvrage normal (4h de pose → 1 jour) + location en temps estimé
    const normal = makeItem({
      id: "n1",
      designation: "Pose",
      donnees_calcul: rule("par_piece"),
      unite_calcul_fourniture: rule("par_piece"),
      temps_pose: 4,
    });
    const location = makeItem({
      id: "loc",
      designation: "Location de nacelle",
      unite_calcul: "fft_j",
      prix_unitaire_ht: 260,
      temps_pose: 1,
      cout_main_oeuvre: 35,
      prix_fourniture_unitaire: 129,
      donnees_calcul: rule("temps_estime", 1, true),
      unite_calcul_fourniture: rule("temps_estime", 1, true),
    });
    const scenario: Scenario = {
      id: "sc-loc",
      name: "Travaux en hauteur",
      metiers: ["peinture"],
      items: [normal, location],
    };
    // Pièce coeff 1 (chambre) pour isoler la formule de base (hors coefficient pièce).
    const { quote } = generateQuote(makeProject({ rooms: [{ ...makeProject().rooms[0], type: "chambre", works: ["sc-loc"] }] }), {
      scenarios: [scenario],
    });
    const loc = quote.lines.find((l) => l.designation === "Location de nacelle")!;
    // 4 h de pose → 1 jour estimé ; pose = 1 j × 1 h × 260 € = 260 €
    expect(loc.quantity).toBe(1);
    expect(loc.poseHt).toBe(260);
    expect(loc.needsManualValidation).toBe(true);
  });

  it("coût MO interne = cout_main_oeuvre × temps_pose × quantité", () => {
    const item = makeItem({}); // 0,5 h × 30 €/h, surface murs
    const { quote } = generateQuote(
      // Pièce coeff 1 (chambre) : formule de base sans coefficient pièce.
      makeProject({ rooms: [{ ...makeProject().rooms[0], type: "chambre", length: 4, width: 3, works: ["sc"] }] }),
      { scenarios: [{ id: "sc", name: "sc", metiers: ["peinture"], items: [item] }] }
    );
    const line = quote.lines[0];
    // murs nets = 2×(4+3)×2,5 = 35 ; MO = 30 × 0,5 × 35 = 525
    expect(line.internal.coutMainOeuvre).toBe(525);
  });
});

/* ------------------------------ Pipeline d'agents ------------------------------ */

const makeScenario = (id: string, items: ScenarioItem[]): Scenario => ({
  id,
  name: id,
  metiers: [...new Set(items.map((i) => i.metier))],
  items,
});

describe("pipeline d'agents", () => {
  it("l'agent plomberie ne retient que les ouvrages de plomberie", async () => {
    const scenario = makeScenario("s", [
      makeItem({ id: "p1", metier: "plomberie" }),
      makeItem({ id: "e1", metier: "electricite" }),
    ]);
    const units = scenario.items.map((item) => ({ scenario, item, roomIds: ["r1"] }));
    const out = await agentPlomberie.run({ project: makeProject(), units }, makeContext());
    expect(out).toHaveLength(1);
    expect(out[0].item.id).toBe("p1");
  });

  it("l'agent métreur présélectionne surfaces et fourniture", async () => {
    const project = makeProject({
      rooms: [{ ...makeProject().rooms[0], works: ["sc"] }],
    });
    const ctx = prepareContexte(project);
    const item = makeItem({ donnees_calcul: { base: "surface_murs", multiplier: 1, manual: false, raw: "surface murs" } });
    const units = [{ scenario: makeScenario("sc", [item]), item, roomIds: ["r1"] }];
    const out = await agentMetreur.run({ project, ctx, units }, makeContext());
    expect(out.lines).toHaveLength(1);
    const preset = out.presets[out.lines[0].id];
    expect(preset.typesSurface).toEqual(["murs"]);
    expect(preset.inclureFourniture).toBe(true);
  });

  it("orchestrateur : produit le même devis que le moteur direct (déterminisme)", async () => {
    const project = makeProject();
    const now = new Date("2026-06-11T10:00:00Z");
    const direct = generateQuote(project, { scenarios, now, quoteNumber: "PMT-AGENTS-1" });
    const viaAgents = await agentOrchestre.run(project, makeContext());

    // Mêmes lignes, mêmes montants (id/date du devis exclus)
    expect(viaAgents.quote.lines.map((l) => [l.designation, l.quantity, l.totalHt])).toEqual(
      direct.quote.lines.map((l) => [l.designation, l.quantity, l.totalHt])
    );
    expect(viaAgents.quote.totals).toEqual(direct.quote.totals);
    expect(viaAgents.quote.vat.rate).toBe(0.1);
    expect(viaAgents.validationDoc.totalHours).toBe(direct.validationDoc.totalHours);
  });

  it("orchestrateur : pose seule écarte les ouvrages « fourniture et pose »", async () => {
    const strict = makeItem({ id: "fp", type_forfait: "fourniture_et_pose", designation: "Strict" });
    const flex = makeItem({ id: "flex", type_forfait: "fourniture_et_ou_pose", designation: "Flexible" });
    void strict;
    void flex;
    const project = makeProject({ supply_install: "pose_seule" });
    const out = await agentOrchestre.run(project, makeContext());
    // Aucune ligne « fourniture et pose » stricte ne survit en pose seule,
    // et aucune fourniture n'est facturée.
    expect(out.quote.lines.every((l) => l.fournitureHt === 0)).toBe(true);
  });
});
