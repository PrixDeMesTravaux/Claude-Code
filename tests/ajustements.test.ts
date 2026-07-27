/**
 * Tests du module d'ajustements : répartition exacte au centime (plus forts
 * restes), lignes verrouillées, modes %, € et montant cible, cohérence
 * HT / TVA / TTC après ajustement.
 */
import { describe, expect, it } from "vitest";
import {
  cibleDepuisMode,
  estAjustable,
  repartirAjustement,
  verifierCoherence,
} from "@/calculateur/ajustements";
import { calculerTotaux } from "@/calculateur/artisan";
import type { LigneDevisArtisan } from "@/types/artisan";

let n = 0;
function ligne(prixTotal: number, quantite = 1, partial: Partial<LigneDevisArtisan> = {}): LigneDevisArtisan {
  return {
    id: `l${n++}`,
    type: "ligne",
    designation: `Ligne ${n}`,
    quantite,
    unite: "u",
    prix_unitaire: quantite > 0 ? prixTotal / quantite : prixTotal,
    prix_total: prixTotal,
    tva_rate: 10,
    pieces_concernees: [],
    types_surface: [],
    inclure_fourniture: false,
    ...partial,
  };
}

const titre = (): LigneDevisArtisan => ({
  id: `t${n++}`,
  type: "titre",
  designation: "Section",
  quantite: 0,
  unite: "u",
  prix_unitaire: 0,
  prix_total: 0,
  tva_rate: 0,
  pieces_concernees: [],
  types_surface: [],
  inclure_fourniture: false,
});

const sommeLignes = (lignes: LigneDevisArtisan[]) =>
  Math.round(lignes.filter((l) => l.type === "ligne").reduce((s, l) => s + l.prix_total, 0) * 100) / 100;

describe("répartition d'ajustement — garantie au centime", () => {
  it("la somme des lignes vaut exactement la cible après répartition", () => {
    const lignes = [titre(), ligne(100), ligne(200), ligne(50)];
    const r = repartirAjustement(lignes, 400); // +50 sur 350
    expect(sommeLignes(r.lignes)).toBe(400);
    expect(r.ecartResiduel).toBe(0);
    expect(r.lignesAjustees).toBe(3);
  });

  it("répartition proportionnelle au montant des lignes", () => {
    const lignes = [ligne(100), ligne(300)];
    const r = repartirAjustement(lignes, 440); // +10 %
    const [a, b] = r.lignes;
    expect(a.prix_total).toBe(110);
    expect(b.prix_total).toBe(330);
  });

  it("réconciliation des arrondis : cas indivisible (3 lignes égales, +0,01)", () => {
    const lignes = [ligne(10), ligne(10), ligne(10)];
    const r = repartirAjustement(lignes, 30.01);
    expect(sommeLignes(r.lignes)).toBe(30.01);
    // Un seul centime distribué : une ligne à 10,01, deux à 10,00
    const totals = r.lignes.map((l) => l.prix_total).sort();
    expect(totals).toEqual([10, 10, 10.01]);
  });

  it("réconciliation sur une baisse avec montants disparates", () => {
    const lignes = [ligne(33.33), ligne(66.67), ligne(99.99), ligne(0.01)];
    const r = repartirAjustement(lignes, 180.55);
    expect(sommeLignes(r.lignes)).toBe(180.55);
    expect(r.ecartResiduel).toBe(0);
  });

  it("les lignes verrouillées ne bougent pas, l'écart va sur les autres", () => {
    const lignes = [ligne(100, 1, { verrouillee: true }), ligne(100), ligne(100)];
    const r = repartirAjustement(lignes, 320); // +20
    expect(r.lignes[0].prix_total).toBe(100); // verrouillée intacte
    expect(r.lignes[1].prix_total).toBe(110);
    expect(r.lignes[2].prix_total).toBe(110);
    expect(sommeLignes(r.lignes)).toBe(320);
  });

  it("aucune ligne autorisée : écart résiduel signalé, rien ne change", () => {
    const lignes = [ligne(100, 1, { verrouillee: true })];
    const r = repartirAjustement(lignes, 120);
    expect(r.ecartResiduel).toBe(20);
    expect(r.lignes[0].prix_total).toBe(100);
  });

  it("PU recalculé cohérent avec la quantité (4 décimales)", () => {
    const lignes = [ligne(300, 7)]; // PU ≈ 42,8571
    const r = repartirAjustement(lignes, 330);
    const l = r.lignes[0];
    expect(l.prix_total).toBe(330);
    expect(l.prix_unitaire).toBeCloseTo(330 / 7, 4);
    expect(l.ajustee).toBe(true);
  });

  it("stress : 1000 répartitions aléatoires toujours exactes au centime", () => {
    for (let i = 0; i < 1000; i++) {
      const count = 2 + (i % 7);
      const lignes = Array.from({ length: count }, (_, j) =>
        ligne(Math.round((((i * 37 + j * 13) % 5000) + 1)) / 7, 1 + (j % 3))
      );
      const cible = Math.round(sommeLignes(lignes) * (80 + (i % 41)) ) / 100;
      const r = repartirAjustement(lignes, cible);
      expect(sommeLignes(r.lignes)).toBe(Math.round(cible * 100) / 100);
    }
  });
});

describe("modes d'ajustement", () => {
  it("pourcentage, euros et cible HT convergent vers la même cible", () => {
    expect(cibleDepuisMode(200, "pourcentage", 10)).toBe(220);
    expect(cibleDepuisMode(200, "euros", 20)).toBe(220);
    expect(cibleDepuisMode(200, "cible_ht", 220)).toBe(220);
  });

  it("estAjustable exclut titres, lignes verrouillées et lignes à 0", () => {
    expect(estAjustable(ligne(100))).toBe(true);
    expect(estAjustable(ligne(100, 1, { verrouillee: true }))).toBe(false);
    expect(estAjustable(ligne(0))).toBe(false);
    expect(estAjustable(titre())).toBe(false);
  });
});

describe("cohérence HT / TVA / TTC après ajustement", () => {
  it("régression : les totaux utilisent le prix_total de ligne, pas quantité × PU 4 déc.", () => {
    // PU 4 décimales (ligne ajustée) : 18 × 21,9533 = 395,1594 ≠ 395,16
    const l = ligne(395.16, 18, { prix_unitaire: 21.9533, ajustee: true });
    const totaux = calculerTotaux([l], 0, "euros");
    expect(totaux.totalHT).toBe(395.16);
    const verif = verifierCoherence([l], 0, "euros");
    expect(verif.ok).toBe(true);
  });

  it("les totaux affichés correspondent exactement aux lignes, multi-taux + remise", () => {
    const lignes = [
      ligne(123.45, 3, { tva_rate: 10 }),
      ligne(678.9, 2, { tva_rate: 20 }),
      ligne(45.67, 1, { tva_rate: 5.5 }),
    ];
    const r = repartirAjustement(lignes, 800.01);
    const verif = verifierCoherence(r.lignes, 25, "euros");
    expect(verif.ok).toBe(true);
    expect(verif.totalLignes).toBe(800.01);

    const totaux = calculerTotaux(r.lignes, 25, "euros");
    expect(totaux.totalHT).toBe(775.01); // 800,01 − 25
    expect(Math.round((totaux.totalHT + totaux.montantTVA) * 100) / 100).toBe(totaux.totalTTC);
  });
});
