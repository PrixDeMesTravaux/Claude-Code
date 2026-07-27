/**
 * Ordre d'exécution des travaux (métier → phase → ordre) et précisions
 * demandées par l'agent métreur sur les lignes ambiguës.
 */
import { describe, expect, it } from "vitest";
import { ouvrages } from "@/services/catalogue";
import { buildQuoteFromSelections } from "@/agents/stages/quote-builder";
import { metreur } from "@/agents/stages/metreur";
import { createContext } from "@/agents/core/context";
import { marketMedian, marketStatus } from "@/agents/stages/market";
import type { AgentProject, AgentRoom } from "@/agents/stages/contracts";

const project: AgentProject = { nature: "renovation", profil: "particulier", supply: "fourniture_pose", dwellingOver2Years: true };
const room: AgentRoom = { id: "r1", name: "Pièce", type: "salle-de-bain", length: 3, width: 2.5, height: 2.5, openings: [] };

describe("ordre d'exécution", () => {
  it("les lignes d'une phase sont triées par ordre d'exécution croissant", () => {
    const peinture = ouvrages.filter((o) => o.metier === "peinture" && o.prix_unitaire_ht).slice(0, 12);
    const selections = peinture.map((o) => ({ roomId: "r1", ouvrageId: o.id, metier: "peinture" }));
    const { quote } = buildQuoteFromSelections(project, [room], selections);
    const grp = quote.groupsByMetierPhase.find((g) => g.metier === "peinture");
    expect(grp).toBeDefined();
    for (const phase of grp!.phases) {
      const ordres = phase.lines.map((l) => l.ordre);
      const sorted = [...ordres].sort((a, b) => a - b);
      expect(ordres).toEqual(sorted);
    }
  });

  it("les phases suivent préparatoires → ouvrages → finitions", () => {
    const peinture = ouvrages.filter((o) => o.metier === "peinture" && o.prix_unitaire_ht);
    const byPhase = new Map<string, string>();
    for (const o of peinture) if (o.phase && !byPhase.has(o.phase)) byPhase.set(o.phase, o.id);
    const selections = [...byPhase.values()].map((id) => ({ roomId: "r1", ouvrageId: id, metier: "peinture" }));
    const { quote } = buildQuoteFromSelections(project, [room], selections);
    const grp = quote.groupsByMetierPhase.find((g) => g.metier === "peinture");
    const order = ["Travaux préparatoires", "Ouvrages", "Finitions"];
    const seen = grp!.phases.map((p) => p.phase).filter((p) => order.includes(p));
    expect(seen).toEqual(order.filter((o) => seen.includes(o)));
  });
});

describe("normes + coefficient (Matrice Capibat)", () => {
  it("le coefficient de complexité pièce majore le prix de pose (SDB ×1,3)", () => {
    const o = ouvrages.find((x) => x.metier === "peinture" && x.prix_unitaire_ht && x.donnees_calcul.base === "surface_murs")!;
    const sel = [{ roomId: "r1", ouvrageId: o.id, metier: "peinture" }];
    const chambre: AgentRoom = { ...room, type: "chambre" };
    const sdb: AgentRoom = { ...room, type: "salle-de-bain" };
    const lineChambre = buildQuoteFromSelections(project, [chambre], sel).quote.lines.find((l) => l.ouvrageId === o.id)!;
    const lineSdb = buildQuoteFromSelections(project, [sdb], sel).quote.lines.find((l) => l.ouvrageId === o.id)!;
    // Même géométrie (murs identiques) ⇒ poseHt SDB = poseHt chambre × 1,3.
    expect(lineSdb.poseHt).toBeCloseTo(lineChambre.poseHt * 1.3, 1);
  });

  it("normes exposées par pièce (prises min, spots, VMC)", async () => {
    const { normeElec, prisesRequises, vmcNiveau, puissanceChauffageKw } = await import("@/services/normes");
    expect(normeElec("cuisine")).toBeDefined();
    expect(prisesRequises("cuisine", 12)).toBeGreaterThanOrEqual(6);
    expect(vmcNiveau("cuisine")).toBe("obligatoire");
    expect(puissanceChauffageKw("salon-sejour", 75, "elec")).toBeGreaterThan(0);
  });

  it("métreur : VMC obligatoire non couverte ⇒ précision, et normes par pièce", async () => {
    const o = ouvrages.find((x) => x.metier === "peinture" && x.prix_unitaire_ht)!;
    const ctx = createContext();
    const cuisine: AgentRoom = { ...room, id: "c1", type: "cuisine" };
    const out = await metreur.run(
      { project, rooms: [cuisine], selections: [{ roomId: "c1", ouvrageId: o.id, metier: "peinture" }] },
      ctx
    );
    expect(out.normes.find((n) => n.roomId === "c1")?.vmc).toBe("obligatoire");
    expect(out.precisions.some((p) => /VMC/i.test(p.reason))).toBe(true);
  });
});

describe("surface « et/ou sols » — support tranché par la désignation (RG-CALC-01b)", () => {
  // Pièce 18 m² : 6 × 3 × 2,5 m, sans ouverture → sol 18, murs 45, sol+murs 63.
  const piece18: AgentRoom = { id: "p18", name: "Pièce 18 m²", type: "chambre", length: 6, width: 3, height: 2.5, openings: [] };
  const byDesignation = (re: RegExp) => ouvrages.find((o) => re.test(o.designation ?? "") && o.donnees_calcul.base === "surface_sol_murs");

  it("« Pose de carrelage au sol » : quantité = surface SOL (18 m², pas 75)", () => {
    const o = byDesignation(/carrelage au sol/i);
    if (!o) return;
    const sel = [{ roomId: "p18", ouvrageId: o.id, metier: o.metier }];
    const line = buildQuoteFromSelections(project, [piece18], sel).quote.lines.find((l) => l.ouvrageId === o.id)!;
    expect(line.quantity).toBeCloseTo(18, 1);
    expect(line.calcBasis.pose.base).toBe("surface_sol");
  });

  it("« Pose de faïence/carrelage mural » : quantité = surface MURS (45 m²)", () => {
    const o = byDesignation(/mural/i);
    if (!o) return;
    const sel = [{ roomId: "p18", ouvrageId: o.id, metier: o.metier }];
    const line = buildQuoteFromSelections(project, [piece18], sel).quote.lines.find((l) => l.ouvrageId === o.id)!;
    expect(line.quantity).toBeCloseTo(45, 1);
    expect(line.calcBasis.pose.base).toBe("surface_murs");
  });

  it("désignation réellement ambiguë (« Arrachage du revêtement existant ») : sol + murs + précision métreur", async () => {
    const o = byDesignation(/arrachage du revetement|arrachage du revêtement/i);
    if (!o) return;
    const sel = [{ roomId: "p18", ouvrageId: o.id, metier: o.metier }];
    const line = buildQuoteFromSelections(project, [piece18], sel).quote.lines.find((l) => l.ouvrageId === o.id)!;
    expect(line.quantity).toBeCloseTo(63, 1);
    const out = await metreur.run({ project, rooms: [piece18], selections: sel }, createContext());
    expect(out.precisions.some((p) => p.ouvrageId === o.id && /ambigu/i.test(p.reason))).toBe(true);
  });

  it("« murs et/ou plafonds » : lambris muraux → murs (45), vernis de sol → sol (18), ponçage → ambigu (63 + précision)", async () => {
    const byMp = (re: RegExp) => ouvrages.find((o) => re.test(o.designation ?? "") && o.donnees_calcul.base === "surface_murs_plafond");
    const cases: [RegExp, number | null][] = [
      [/lambris.*murales/i, 45],
      [/vernis de sol/i, 18],
      [/poncage general|ponçage général/i, 63],
    ];
    for (const [re, expected] of cases) {
      const o = byMp(re);
      if (!o || (!o.prix_unitaire_ht && !o.prix_fourniture_unitaire)) continue;
      const sel = [{ roomId: "p18", ouvrageId: o.id, metier: o.metier }];
      const line = buildQuoteFromSelections(project, [piece18], sel).quote.lines.find((l) => l.ouvrageId === o.id);
      if (!line) continue;
      expect(line.quantity, o.designation ?? "").toBeCloseTo(expected!, 1);
    }
    // Ligne restée ambiguë → précision métreur « murs, plafonds, ou les deux ? »
    const amb = byMp(/poncage general|ponçage général/i);
    if (amb && amb.prix_unitaire_ht) {
      const out = await metreur.run({ project, rooms: [piece18], selections: [{ roomId: "p18", ouvrageId: amb.id, metier: amb.metier }] }, createContext());
      expect(out.precisions.some((p) => p.ouvrageId === amb.id && /murs et\/ou plafonds/i.test(p.reason))).toBe(true);
    }
  });

  it("le métreur ne demande PLUS « sol ou murs ? » quand la désignation tranche", async () => {
    const o = byDesignation(/carrelage au sol/i);
    if (!o) return;
    const sel = [{ roomId: "p18", ouvrageId: o.id, metier: o.metier }];
    const out = await metreur.run({ project, rooms: [piece18], selections: sel }, createContext());
    expect(out.precisions.some((p) => p.ouvrageId === o.id && /ambigu/i.test(p.reason))).toBe(false);
  });
});

describe("métreur — précisions (n'invente rien)", () => {
  it("demande une précision pour un ouvrage à base de calcul « marche »", async () => {
    const marche = ouvrages.find((o) => o.donnees_calcul.base === "marche");
    if (!marche) return; // base absente du jeu de données
    const ctx = createContext();
    const out = await metreur.run(
      { project, rooms: [room], selections: [{ roomId: "r1", ouvrageId: marche.id, metier: marche.metier }] },
      ctx
    );
    const p = out.precisions.find((x) => x.ouvrageId === marche.id);
    expect(p).toBeDefined();
    expect(p!.reason).toMatch(/marches/i);
  });

  it("écarte les ouvrages non chiffrables (prix manquant) et le signale", async () => {
    const sansPrix = ouvrages.find((o) => o.prix_unitaire_ht === null && (o.prix_fourniture_unitaire ?? 0) === 0);
    if (!sansPrix) return;
    const ctx = createContext();
    const out = await metreur.run(
      { project, rooms: [room], selections: [{ roomId: "r1", ouvrageId: sansPrix.id, metier: sansPrix.metier }] },
      ctx
    );
    // soit écarté, soit précision « prix »
    const flagged =
      out.ecartes.length > 0 || out.precisions.some((p) => /prix/i.test(p.reason));
    expect(flagged).toBe(true);
  });

  it("flag marché : prix très au-dessus / en-dessous de la médiane", () => {
    const ref = ouvrages.find((o) => o.prix_unitaire_ht && o.prix_unitaire_ht > 0)!;
    const med = marketMedian(ref.metier, ref.unite_calcul);
    expect(med).toBeGreaterThan(0);
    expect(marketStatus(ref.metier, ref.unite_calcul, med! * 10)).toBe("haut");
    expect(marketStatus(ref.metier, ref.unite_calcul, med! * 0.1)).toBe("bas");
    expect(marketStatus(ref.metier, ref.unite_calcul, med!)).toBe("ok");
  });

  it("chaque ligne mesurée porte un statut marché", async () => {
    const o = ouvrages.find((x) => x.metier === "peinture" && x.prix_unitaire_ht)!;
    const ctx = createContext();
    const out = await metreur.run(
      { project, rooms: [room], selections: [{ roomId: "r1", ouvrageId: o.id, metier: "peinture" }] },
      ctx
    );
    expect(out.measured.length).toBeGreaterThan(0);
    expect(["ok", "haut", "bas", "inconnu"]).toContain(out.measured[0].marketStatus);
  });

  it("détecte les doublons (même ouvrage + même pièce)", async () => {
    const o = ouvrages.find((x) => x.metier === "plomberie" && x.prix_unitaire_ht)!;
    const ctx = createContext();
    const out = await metreur.run(
      {
        project,
        rooms: [room],
        selections: [
          { roomId: "r1", ouvrageId: o.id, metier: "plomberie" },
          { roomId: "r1", ouvrageId: o.id, metier: "plomberie" },
        ],
      },
      ctx
    );
    expect(out.doublonsSupprimes.length).toBe(1);
  });
});
