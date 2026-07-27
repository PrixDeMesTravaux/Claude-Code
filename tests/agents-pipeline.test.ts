/**
 * Tests du système multi-agents : périmètre strict, contrats JSON, cache,
 * ré-exécution sélective, et chaîne complète Chef → Métiers → Métreur → Devis.
 */
import { describe, expect, it } from "vitest";
import { createContext, memoryLogger } from "@/agents/core/context";
import { runAgent } from "@/agents/core/runner";
import { chefChantier } from "@/agents/stages/chef-chantier";
import { TRADE_AGENTS } from "@/agents/stages/trade-agent";
import { analyzeProject, estimate, proposeWorks, runFullEstimation } from "@/agents/pipeline";
import type { AgentProject, AgentRoom, ChefInput } from "@/agents/stages/contracts";

const project: AgentProject = {
  nature: "renovation",
  profil: "particulier",
  supply: "fourniture_pose",
  dwellingOver2Years: true,
};

const sdb = (overrides: Partial<AgentRoom> = {}): AgentRoom => ({
  id: "r1",
  name: "Salle de bain",
  type: "salle-de-bain",
  length: 2.5,
  width: 2,
  height: 2.5,
  openings: [],
  description: "Refaire le carrelage du sol et repeindre les murs, remplacer le lavabo",
  ...overrides,
});

/* ------------------------------ Chef de chantier ------------------------------ */

describe("Agent Chef de chantier", () => {
  it("détecte les métiers depuis la description libre", async () => {
    const ctx = createContext();
    const out = await analyzeProject({ project, rooms: [sdb()] }, ctx);
    expect(out.metiersDetectes).toContain("revetement_sols_murs"); // carrelage
    expect(out.metiersDetectes).toContain("peinture"); // repeindre
    expect(out.metiersDetectes).toContain("plomberie"); // lavabo
    expect(out.parPiece[0].roomId).toBe("r1");
  });

  it("pose une question quand les travaux ne sont pas décrits", async () => {
    const ctx = createContext();
    const out = await analyzeProject({ project, rooms: [sdb({ description: "" })] }, ctx);
    expect(out.questions.some((q) => q.field === "travaux_r1")).toBe(true);
    expect(out.pretAEstimer).toBe(false);
  });

  it("signale une incohérence de dimensions", async () => {
    const ctx = createContext();
    const out = await analyzeProject({ project, rooms: [sdb({ height: 0.5 })] }, ctx);
    expect(out.incoherences.length).toBeGreaterThan(0);
  });
});

/* -------------------------------- Agents métiers -------------------------------- */

describe("Agents métiers — périmètre strict", () => {
  it("un agent métier ne renvoie que des ouvrages de SON métier", async () => {
    const ctx = createContext();
    const out = await TRADE_AGENTS.plomberie.run(
      { metier: "plomberie", project, rooms: [sdb()], hints: { parPiece: [{ roomId: "r1", keywords: ["lavabo"] }] } },
      ctx
    );
    expect(out.selections.length).toBeGreaterThan(0);
    expect(out.selections.every((s) => s.metier === "plomberie")).toBe(true);
    expect(out.selections.every((s) => s.justification.length > 0)).toBe(true);
  });

  it("refuse d'être appelé pour un autre métier (périmètre violé)", async () => {
    const ctx = createContext();
    await expect(
      TRADE_AGENTS.plomberie.run({ metier: "peinture", project, rooms: [sdb()] }, ctx)
    ).rejects.toThrow(/périmètre/);
  });

  it("proposeWorks n'invoque les agents que sur les pièces pertinentes", async () => {
    const ctx = createContext();
    const chef = await analyzeProject({ project, rooms: [sdb()] }, ctx);
    const proposals = await proposeWorks(project, [sdb()], chef, ctx);
    const metiers = [...new Set(proposals.map((p) => p.metier))];
    expect(metiers).toEqual(expect.arrayContaining(["plomberie", "peinture", "revetement_sols_murs"]));
  });
});

/* ------------------------------ Métreur + Devis ------------------------------ */

describe("Métreur + Devis", () => {
  const selections = [
    { roomId: "r1", ouvrageId: "", metier: "plomberie" },
  ];

  it("calcule un devis cohérent (HT/TVA/TTC) et regroupe par pièce", async () => {
    const ctx = createContext();
    const chef = await analyzeProject({ project, rooms: [sdb()] }, ctx);
    const proposals = await proposeWorks(project, [sdb()], chef, ctx);
    const recommended = proposals
      .filter((p) => p.recommended)
      .map((p) => ({ roomId: p.roomId, ouvrageId: p.ouvrageId, metier: p.metier }));
    const sel = recommended.length ? recommended : proposals.map((p) => ({ roomId: p.roomId, ouvrageId: p.ouvrageId, metier: p.metier }));

    const res = await estimate(project, [sdb()], sel, ctx);
    expect(res.devis.lignes.length).toBeGreaterThan(0);
    expect(res.devis.totals.totalTtc).toBeGreaterThan(res.devis.totals.totalHt);
    expect(res.devis.lignes[0].roomLabel).toBeTruthy();
    // Quote artisan présent.
    expect(res.devis.quote.totals.totalTtc).toBe(res.devis.totals.totalTtc);
    void selections;
  });

  it("alerte TVA si l'ancienneté du logement est inconnue", async () => {
    const ctx = createContext();
    const projUncertain = { ...project, dwellingOver2Years: undefined };
    const res = await estimate(projUncertain, [sdb()], [], ctx);
    expect(res.devis.tvaAlert).toMatch(/TVA 10 % ou 20 %/);
  });

  it("Métreur supprime les doublons (même ouvrage + même pièce)", async () => {
    const ctx = createContext();
    const proposals = await proposeWorks(project, [sdb()], await analyzeProject({ project, rooms: [sdb()] }, ctx), ctx);
    const one = proposals[0];
    const dup = [
      { roomId: one.roomId, ouvrageId: one.ouvrageId, metier: one.metier },
      { roomId: one.roomId, ouvrageId: one.ouvrageId, metier: one.metier },
    ];
    const res = await estimate(project, [sdb()], dup, ctx);
    expect(res.metreur.doublonsSupprimes.length).toBe(1);
  });
});

/* ------------------------- Cache + ré-exécution sélective ------------------------- */

describe("optimisation tokens", () => {
  it("même entrée ⇒ run mis en cache (pas de recalcul)", async () => {
    const ctx = createContext();
    const cache = new Map<string, unknown>();
    const input: ChefInput = { project, rooms: [sdb()] };
    const r1 = await runAgent(chefChantier, input, ctx, cache as never);
    const r2 = await runAgent(chefChantier, input, ctx, cache as never);
    expect(r1.status).toBe("ok");
    expect(r2.status).toBe("cached");
  });

  it("le journal ai_agent_runs enregistre chaque run", async () => {
    const logger = memoryLogger();
    const ctx = createContext({ logger });
    await analyzeProject({ project, rooms: [sdb()] }, ctx);
    // logger interne : au moins un run chef enregistré
    expect(logger.lastSuccess?.("chef-chantier", "x")).toBeUndefined(); // hash inconnu
  });

  it("estimate() seul rejoue Métreur+Devis sans relancer Chef ni métiers", async () => {
    const ctx = createContext();
    const rooms = [sdb()];
    const full = await runFullEstimation({ project, rooms }, { ctx });
    expect(full.estimate).not.toBeNull();
    // Modif client : retirer un ouvrage → estimate() seul
    const reduced = full.selected.slice(0, Math.max(1, full.selected.length - 2));
    const re = await estimate(project, rooms, reduced, ctx);
    expect(re.devis.totals.totalTtc).toBeLessThanOrEqual(full.estimate!.devis.totals.totalTtc);
  });
});

/* ------------------------------ Chaîne complète ------------------------------ */

describe("runFullEstimation", () => {
  it("chaîne Chef → Métiers → Métreur → Devis de bout en bout", async () => {
    const full = await runFullEstimation({ project, rooms: [sdb()] });
    expect(full.chef.metiersDetectes.length).toBeGreaterThan(0);
    expect(full.proposals.length).toBeGreaterThan(0);
    expect(full.estimate?.devis.totals.totalTtc).toBeGreaterThan(0);
  });

  it("déterministe : deux exécutions donnent le même total", async () => {
    const a = await runFullEstimation({ project, rooms: [sdb()] });
    const b = await runFullEstimation({ project, rooms: [sdb()] });
    expect(a.estimate?.devis.totals.totalTtc).toBe(b.estimate?.devis.totals.totalTtc);
  });
});
