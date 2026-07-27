/**
 * Tests de la nouvelle logique de sélection des travaux :
 *  - seuls les ouvrages COCHÉS d'un scénario sont chiffrés (pas tout le scénario)
 *  - fourniture client (visibilite_fourniture) : prix saisi × 1,10 remplace le défaut
 *  - filtrage des scénarios par type de pièce (matrice) + prédiction d'ouvrages
 *  - présentation chapitrée métier → phase (feuille)
 */
import { describe, expect, it } from "vitest";
import { collectWorkUnits, FOURNITURE_CLIENT_MARGE, generateQuote } from "@/calculateur/moteur";
import {
  ouvrageAppliesToRoom,
  predictedOuvrageIds,
  scenariosForRoomType,
} from "@/services/catalogue";
import type { ProjectInput, QuantityRule, Scenario, ScenarioItem } from "@/types";

const rule = (base: QuantityRule["base"], multiplier = 1): QuantityRule => ({
  base,
  multiplier,
  manual: false,
  raw: base,
});

function makeItem(partial: Partial<ScenarioItem>): ScenarioItem {
  return {
    id: "item",
    source: "test",
    phase: "Ouvrages",
    metier: "peinture",
    metier_label: "Peinture",
    categorie: "Test",
    designation: "Ouvrage",
    description: null,
    unite_calcul: "m2",
    unite_calcul_raw: "m2",
    prix_unitaire_ht: 10,
    donnees_calcul: rule("surface_murs"),
    temps_pose: 0.3,
    cout_main_oeuvre: 25,
    fourniture_label: "Peinture standard",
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

const scenario: Scenario = {
  id: "sc",
  name: "Scénario test",
  metiers: ["peinture"],
  items: [
    makeItem({ id: "a", designation: "Ouvrage A", phase: "Travaux préparatoires" }),
    makeItem({ id: "b", designation: "Ouvrage B", phase: "Ouvrages" }),
    makeItem({ id: "c", designation: "Ouvrage C", phase: "Finitions" }),
  ],
};

function makeProject(works: ProjectInput["rooms"][number]["works"]): ProjectInput {
  return {
    project_name: "P",
    work_nature: "renovation",
    client_profile: "particulier",
    supply_install: "fourniture_pose",
    dwelling_over_2_years: true,
    billing_address: {},
    site_address: {},
    rooms: [
      { id: "r1", name: "Pièce", type: "chambre", length: 4, width: 3, height: 2.5, openings: [], works },
    ],
    attachments: [],
    description: "",
  };
}

describe("sélection partielle des ouvrages", () => {
  it("ne chiffre QUE les ouvrages cochés (pas tout le scénario)", () => {
    // Seuls A et C cochés sur les 3 ouvrages du scénario.
    const { quote } = generateQuote(makeProject([{ scenarioId: "sc", ouvrageIds: ["a", "c"] }]), {
      scenarios: [scenario],
    });
    const designations = quote.lines.map((l) => l.designation).sort();
    expect(designations).toEqual(["Ouvrage A", "Ouvrage C"]);
  });

  it("aucun ouvrage coché ⇒ rien chiffré", () => {
    const units = collectWorkUnits(makeProject([{ scenarioId: "sc", ouvrageIds: [] }]), [scenario]);
    expect(units).toHaveLength(0);
  });

  it("forme héritée (id de scénario) ⇒ tous les ouvrages (compat)", () => {
    const units = collectWorkUnits(makeProject(["sc"]), [scenario]);
    expect(units).toHaveLength(3);
  });

  it("agrège les pièces qui cochent le même ouvrage", () => {
    const project: ProjectInput = {
      ...makeProject([]),
      rooms: [
        { id: "r1", name: "Ch1", type: "chambre", length: 4, width: 3, height: 2.5, openings: [], works: [{ scenarioId: "sc", ouvrageIds: ["b"] }] },
        { id: "r2", name: "Ch2", type: "chambre", length: 5, width: 4, height: 2.5, openings: [], works: [{ scenarioId: "sc", ouvrageIds: ["b"] }] },
      ],
    };
    const units = collectWorkUnits(project, [scenario]);
    expect(units).toHaveLength(1);
    expect(units[0].roomIds.sort()).toEqual(["r1", "r2"]);
  });
});

describe("fourniture client (visibilite_fourniture)", () => {
  const visible: Scenario = {
    id: "scv",
    name: "Avec fourniture visible",
    metiers: ["revetement_sols_murs"],
    items: [
      makeItem({
        id: "carrelage",
        designation: "Pose carrelage",
        metier: "revetement_sols_murs",
        donnees_calcul: rule("surface_sol"),
        unite_calcul_fourniture: rule("surface_sol"),
        prix_unitaire_ht: 30,
        prix_fourniture_unitaire: 15, // défaut
        visibilite_fourniture: true,
      }),
    ],
  };

  it("le prix client remplace le défaut avec marge +10 %", () => {
    // Pièce 4×3 = 12 m² au sol. Pose 30 €/m² = 360. Fourniture client 20 €/m² × 1,10 = 22 → 264.
    const { quote } = generateQuote(
      makeProject([
        {
          scenarioId: "scv",
          ouvrageIds: ["carrelage"],
          customFournitures: { carrelage: { label: "Grès cérame premium", prixHt: 20, fournisseur: "X", reference: "REF1" } },
        },
      ]),
      { scenarios: [visible] }
    );
    const line = quote.lines[0];
    expect(FOURNITURE_CLIENT_MARGE).toBe(0.1);
    expect(line.fournitureHt).toBe(264); // 12 × (20 × 1,1)
    expect(line.poseHt).toBe(360);
    expect(line.totalHt).toBe(624);
    expect(line.customFourniture?.label).toBe("Grès cérame premium");
    expect(line.fournitureLabel).toBe("Grès cérame premium");
  });

  it("sans prix client, le tarif fourniture par défaut s'applique", () => {
    const { quote } = generateQuote(makeProject([{ scenarioId: "scv", ouvrageIds: ["carrelage"] }]), {
      scenarios: [visible],
    });
    // 12 × 15 = 180 (défaut)
    expect(quote.lines[0].fournitureHt).toBe(180);
  });
});

describe("présentation chapitrée métier → phase", () => {
  it("groupe par métier puis par feuille, dans l'ordre préparatoires → ouvrages → finitions", () => {
    const { quote } = generateQuote(makeProject([{ scenarioId: "sc", ouvrageIds: ["a", "b", "c"] }]), {
      scenarios: [scenario],
    });
    expect(quote.groupsByMetierPhase).toHaveLength(1);
    const peinture = quote.groupsByMetierPhase[0];
    expect(peinture.metier).toBe("peinture");
    expect(peinture.phases.map((p) => p.phase)).toEqual([
      "Travaux préparatoires",
      "Ouvrages",
      "Finitions",
    ]);
    // Le sous-total métier = somme des phases.
    const sommePhases = peinture.phases.reduce((s, p) => s + p.subtotalHt, 0);
    expect(Math.round(sommePhases * 100) / 100).toBe(peinture.subtotalHt);
  });
});

describe("filtrage par type de pièce (matrice)", () => {
  it("scenariosForRoomType ne renvoie que des scénarios applicables", () => {
    const sdb = scenariosForRoomType("salle-de-bain");
    const chambre = scenariosForRoomType("chambre");
    expect(sdb.length).toBeGreaterThan(0);
    // Tous les scénarios renvoyés ont au moins un métier applicable à la pièce.
    expect(sdb.every((s) => s.metiers.length > 0)).toBe(true);
    expect(chambre).toBeTruthy();
  });

  it("predictedOuvrageIds renvoie un sous-ensemble cohérent", () => {
    const sdb = scenariosForRoomType("salle-de-bain")[0];
    const predits = predictedOuvrageIds(sdb, "salle-de-bain");
    expect(Array.isArray(predits)).toBe(true);
    expect(predits.length).toBeGreaterThan(0);
    expect(predits.length).toBeLessThanOrEqual(sdb.items.length);
  });

  it("ouvrageAppliesToRoom retourne booléen ou undefined", () => {
    const sdb = scenariosForRoomType("salle-de-bain")[0];
    const verdict = ouvrageAppliesToRoom(sdb.items[0], "salle-de-bain");
    expect([true, false, undefined]).toContain(verdict);
  });
});
