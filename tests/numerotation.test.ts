/**
 * Tests de la numérotation hiérarchique des lignes (titres en chiffres
 * romains, sous-titres I.1, ouvrages I.1.a) et du déplacement de lignes
 * (glisser-déposer → renumérotation automatique).
 */
import { describe, expect, it } from "vitest";
import { deplacerLigne, ligneTitre, ligneVide, numerotationLignes } from "@/calculateur/artisan";
import type { LigneDevisArtisan } from "@/types/artisan";

const titre = (d: string) => ({ ...ligneTitre("titre", d) });
const sousTitre = (d: string) => ({ ...ligneTitre("sous-titre", d) });
const ouvrage = (d: string): LigneDevisArtisan => ({ ...ligneVide(10), designation: d });

describe("numérotation hiérarchique", () => {
  it("titres en romains, sous-titres I.1, ouvrages I.1.a", () => {
    const lignes = [
      titre("Plomberie"),        // I
      sousTitre("Dépose"),       // I.1
      ouvrage("Retrait WC"),     // I.1.a
      ouvrage("Retrait lavabo"), // I.1.b
      sousTitre("Installation"), // I.2
      ouvrage("Pose douche"),    // I.2.a
      titre("Peinture"),         // II
      ouvrage("Première couche"),// II.a (pas de sous-titre)
    ];
    const n = numerotationLignes(lignes);
    expect(n.get(lignes[0].id)).toBe("I");
    expect(n.get(lignes[1].id)).toBe("I.1");
    expect(n.get(lignes[2].id)).toBe("I.1.a");
    expect(n.get(lignes[3].id)).toBe("I.1.b");
    expect(n.get(lignes[4].id)).toBe("I.2");
    expect(n.get(lignes[5].id)).toBe("I.2.a");
    expect(n.get(lignes[6].id)).toBe("II");
    expect(n.get(lignes[7].id)).toBe("II.a");
  });

  it("ouvrages sans titre : numérotation simple 1, 2…", () => {
    const lignes = [ouvrage("A"), ouvrage("B")];
    const n = numerotationLignes(lignes);
    expect(n.get(lignes[0].id)).toBe("1");
    expect(n.get(lignes[1].id)).toBe("2");
  });

  it("plus de 26 ouvrages : aa, ab…", () => {
    const lignes = [titre("T"), ...Array.from({ length: 28 }, (_, i) => ouvrage(`O${i}`))];
    const n = numerotationLignes(lignes);
    expect(n.get(lignes[26].id)).toBe("I.z");
    expect(n.get(lignes[27].id)).toBe("I.aa");
    expect(n.get(lignes[28].id)).toBe("I.ab");
  });

  it("plus de 10 titres : XI, XII…", () => {
    const lignes = Array.from({ length: 12 }, (_, i) => titre(`T${i}`));
    const n = numerotationLignes(lignes);
    expect(n.get(lignes[10].id)).toBe("XI");
    expect(n.get(lignes[11].id)).toBe("XII");
  });
});

describe("déplacement de lignes (drag & drop)", () => {
  it("déplace et renumérote", () => {
    const lignes = [titre("A"), ouvrage("x"), titre("B"), ouvrage("y")];
    // Déplace l'ouvrage y (index 3) sous le titre A (index 1)
    const next = deplacerLigne(lignes, 3, 1);
    expect(next.map((l) => l.designation)).toEqual(["A", "y", "x", "B"]);
    const n = numerotationLignes(next);
    expect(n.get(next[1].id)).toBe("I.a"); // y désormais sous A
    expect(n.get(next[2].id)).toBe("I.b");
  });

  it("indices invalides : liste inchangée", () => {
    const lignes = [ouvrage("x")];
    expect(deplacerLigne(lignes, 0, 0)).toBe(lignes);
    expect(deplacerLigne(lignes, -1, 0)).toBe(lignes);
  });
});
