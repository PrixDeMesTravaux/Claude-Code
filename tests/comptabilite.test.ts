/**
 * Tests de la comptabilité d'activité : chiffre d'affaires avec avoirs
 * déduits, encaissements, reste à encaisser, statistiques devis et
 * rapprochement bancaire automatique des dépenses.
 */
import { describe, expect, it } from "vitest";
import {
  chiffreAffaires,
  depensesPeriode,
  encaissements,
  rapprocherDepense,
  resteAEncaisser,
  statsDevis,
  totalAvoirs,
  ttcDocument,
} from "@/services/comptabilite";
import type { Transaction } from "@/services/artisan-settings";
import type { DevisArtisan, DocKind, DocStatut, LigneDevisArtisan, Paiement } from "@/types/artisan";

let n = 0;
const ligne = (total: number, tva = 10): LigneDevisArtisan => ({
  id: `l${n++}`,
  type: "ligne",
  designation: "L",
  quantite: 1,
  unite: "u",
  prix_unitaire: total,
  prix_total: total,
  tva_rate: tva,
  pieces_concernees: [],
  types_surface: [],
  inclure_fourniture: false,
});

function doc(
  kind: DocKind,
  statut: DocStatut,
  totalHT: number,
  date: string,
  paiements: Paiement[] = []
): DevisArtisan {
  return {
    id: `d${n++}`,
    kind,
    numero: `N${n}`,
    titre_projet: "P",
    date_emission: date,
    statut,
    pieces: [],
    lignes: [ligne(totalHT)],
    remise: 0,
    type_remise: "euros",
    tva_rate_defaut: 10,
    paiements,
  };
}

const pay = (montant: number, date: string): Paiement => ({
  id: `p${n++}`,
  date,
  montant,
  mode: "virement",
});

describe("chiffre d'affaires (avoirs déduits)", () => {
  const docs = [
    doc("facture", "envoye", 1000, "2026-06-05"), // TTC 1100
    doc("facture", "signe", 500, "2026-06-20"), // TTC 550
    doc("avoir", "envoye", -200, "2026-06-25"), // TTC -220 (édité depuis la section factures)
    doc("facture", "envoye", 800, "2026-03-10"), // autre mois — TTC 880
    doc("facture", "brouillon", 9999, "2026-06-01"), // brouillon : exclu
    doc("devis", "signe", 7777, "2026-06-01"), // devis : exclu du CA
  ];

  it("CA du mois = factures − avoirs, hors brouillons et devis", () => {
    expect(chiffreAffaires(docs, 2026, 5)).toBe(1100 + 550 - 220); // juin (mois index 5)
  });

  it("CA de l'année cumule tous les mois", () => {
    expect(chiffreAffaires(docs, 2026)).toBe(1100 + 550 - 220 + 880);
  });

  it("total des avoirs suivi en valeur absolue", () => {
    expect(totalAvoirs(docs, 2026, 5)).toBe(220);
  });

  it("ttcDocument d'un avoir est négatif", () => {
    expect(ttcDocument(doc("avoir", "envoye", -200, "2026-06-25"))).toBe(-220);
  });
});

describe("encaissements et reste à encaisser", () => {
  const docs = [
    doc("facture", "envoye", 1000, "2026-06-05", [pay(500, "2026-06-10"), pay(300, "2026-07-02")]),
    doc("facture", "signe", 500, "2026-06-20", [pay(550, "2026-06-22")]),
    doc("avoir", "envoye", -200, "2026-06-25"),
  ];

  it("encaissements du mois = paiements datés du mois", () => {
    expect(encaissements(docs, 2026, 5)).toBe(500 + 550); // juin
    expect(encaissements(docs, 2026, 6)).toBe(300); // juillet
  });

  it("reste à encaisser = TTC − payé, avoirs déduits", () => {
    // (1100 − 800) + (550 − 550) + (−220 − 0) = 80
    expect(resteAEncaisser(docs)).toBe(80);
  });
});

describe("statistiques devis", () => {
  it("en cours, signés et taux de signature", () => {
    const docs = [
      doc("devis", "envoye", 1, "2026-06-01"),
      doc("devis", "accepte", 1, "2026-06-01"),
      doc("devis", "signe", 1, "2026-06-01"),
      doc("devis", "signe", 1, "2026-06-01"),
      doc("devis", "brouillon", 1, "2026-06-01"),
    ];
    const s = statsDevis(docs);
    expect(s.enCours).toBe(2);
    expect(s.signes).toBe(2);
    expect(s.tauxSignature).toBe(50); // 2 signés / 4 émis
  });
});

describe("rapprochement bancaire automatique", () => {
  const transactions: Transaction[] = [
    { id: "t1", date: "2026-06-04", libelle: "Leroy Merlin", montant: -486.2, justificatif: null },
    { id: "t2", date: "2026-06-06", libelle: "Carburant", montant: -92.4, justificatif: null },
    { id: "t3", date: "2026-06-09", libelle: "Client", montant: 3870, justificatif: null },
    { id: "t4", date: "2026-06-02", libelle: "Déjà justifié", montant: -50, justificatif: "x.pdf" },
  ];

  it("rapproche au montant exact", () => {
    const r = rapprocherDepense({ montant_ttc: 486.2 }, transactions);
    expect(r.transaction?.id).toBe("t1");
    expect(r.critere).toBe("montant_exact");
  });

  it("rapproche au montant proche (±1 €)", () => {
    const r = rapprocherDepense({ montant_ttc: 92 }, transactions);
    expect(r.transaction?.id).toBe("t2");
    expect(r.critere).toBe("montant_proche");
  });

  it("ignore les crédits et les mouvements déjà justifiés", () => {
    expect(rapprocherDepense({ montant_ttc: 3870 }, transactions).transaction).toBeNull();
    expect(rapprocherDepense({ montant_ttc: 50 }, transactions).transaction).toBeNull();
  });

  it("aucune correspondance : pas de rapprochement", () => {
    expect(rapprocherDepense({ montant_ttc: 12.34 }, transactions).transaction).toBeNull();
  });
});

describe("dépenses par période", () => {
  it("somme les dépenses du mois", () => {
    const deps = [
      { id: "a", date: "2026-06-05", fournisseur: "", libelle: "", montant_ttc: 100, tva: 20, categorie: "", source: "ocr" as const },
      { id: "b", date: "2026-06-20", fournisseur: "", libelle: "", montant_ttc: 50, tva: 20, categorie: "", source: "manuel" as const },
      { id: "c", date: "2026-05-01", fournisseur: "", libelle: "", montant_ttc: 999, tva: 20, categorie: "", source: "ocr" as const },
    ];
    expect(depensesPeriode(deps, 2026, 5)).toBe(150);
  });
});
