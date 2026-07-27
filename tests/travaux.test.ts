/**
 * Agent Travaux — curation des précochés entre les agents métiers et l'étape
 * « Vos travaux » : match fort avec la demande, questions client, cohérence
 * marché. Il coche/décoche UNIQUEMENT parmi les propositions (aucune création).
 */
import { describe, expect, it } from "vitest";
import { createContext } from "@/agents/core/context";
import { travaux } from "@/agents/stages/travaux";
import { analyzeProject, proposeWorks, runFullEstimation } from "@/agents/pipeline";
import type { AgentProject, AgentRoom, TradeSelection } from "@/agents/stages/contracts";

const project: AgentProject = {
  nature: "renovation",
  profil: "particulier",
  supply: "fourniture_pose",
  dwellingOver2Years: true,
};

const sdb = (description: string): AgentRoom => ({
  id: "r1",
  name: "Salle de bain",
  type: "salle-de-bain",
  length: 2.5,
  width: 2,
  height: 2.5,
  openings: [],
  description,
});

async function propose(description: string): Promise<{ rooms: AgentRoom[]; proposals: TradeSelection[] }> {
  const ctx = createContext();
  const rooms = [sdb(description)];
  const chef = await analyzeProject({ project, rooms }, ctx);
  const proposals = await proposeWorks(project, rooms, chef, ctx);
  return { rooms, proposals };
}

describe("Agent Travaux — périmètre", () => {
  it("ne crée aucun ouvrage : chaque décision référence une proposition", async () => {
    const { rooms, proposals } = await propose("Refaire le carrelage du sol et repeindre les murs, remplacer le lavabo");
    const ctx = createContext();
    const out = await travaux.run({ project, rooms, proposals }, ctx);
    const ids = new Set(proposals.map((p) => `${p.roomId}|${p.ouvrageId}`));
    expect(out.selections.length).toBeGreaterThan(0);
    expect(out.selections.every((s) => ids.has(`${s.roomId}|${s.ouvrageId}`))).toBe(true);
    // Chaque décision est motivée.
    expect(out.selections.every((s) => s.reason.length > 0)).toBe(true);
  });

  it("match FORT : « repeindre les murs » coche la peinture, décoche le reste", async () => {
    const { rooms, proposals } = await propose("Repeindre les murs");
    const ctx = createContext();
    const out = await travaux.run({ project, rooms, proposals }, ctx);
    const checked = out.selections.filter((s) => s.checked);
    expect(checked.length).toBeGreaterThan(0);
    // Au moins une ligne peinture murs cochée.
    const desig = (id: string) => proposals.find((p) => p.ouvrageId === id)?.designation ?? "";
    expect(checked.some((s) => s.metier === "peinture" && /peintur/i.test(desig(s.ouvrageId)))).toBe(true);
  });
});

describe("Agent Travaux — questions avant l'étape 4", () => {
  it("plafond non mentionné → ligne décochée + question ; « oui » → cochée", async () => {
    const { rooms, proposals } = await propose("Repeindre les murs");
    const plafond = proposals.filter((p) => /plafond/i.test(p.designation));
    if (plafond.length === 0) return; // pas de proposition plafond dans ce jeu
    const ctx = createContext();

    const avant = await travaux.run({ project, rooms, proposals }, ctx);
    for (const p of plafond) {
      expect(avant.selections.find((s) => s.ouvrageId === p.ouvrageId)?.checked).toBe(false);
    }
    expect(avant.questions.some((q) => q.field === "tvx_plafond_r1")).toBe(true);

    const apres = await travaux.run({ project, rooms, proposals, answers: { tvx_plafond_r1: "oui" } }, ctx);
    for (const p of plafond) {
      expect(apres.selections.find((s) => s.ouvrageId === p.ouvrageId)?.checked).toBe(true);
    }
    expect(apres.questions.some((q) => q.field === "tvx_plafond_r1")).toBe(false);
  });

  it("dépose visant la demande, sans « remplacer » → question HAUTE ; non → exclue, oui → cochée", async () => {
    // « poser un nouveau lavabo » : la dépose du lavabo existant est ambiguë.
    const { rooms, proposals } = await propose("Poser un nouveau lavabo");
    const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    const depose = proposals.filter(
      (p) => /depose|arrachage|retrait|demont/.test(norm(p.designation)) && /lavabo|vasque/.test(norm(`${p.designation} ${p.descriptionSimple}`))
    );
    if (depose.length === 0) return;
    const ctx = createContext();

    const avant = await travaux.run({ project, rooms, proposals }, ctx);
    const q = avant.questions.find((x) => x.field === "tvx_depose_r1");
    expect(q).toBeDefined();
    expect(q!.importance).toBe("haute");
    for (const p of depose) {
      expect(avant.selections.find((s) => s.ouvrageId === p.ouvrageId)?.checked).toBe(false);
    }
    // Une SEULE question dépose même si plusieurs lignes concernées.
    expect(avant.questions.filter((x) => x.field === "tvx_depose_r1").length).toBe(1);

    const non = await travaux.run({ project, rooms, proposals, answers: { tvx_depose_r1: "non" } }, ctx);
    for (const p of depose) {
      expect(non.selections.find((s) => s.ouvrageId === p.ouvrageId)?.checked).toBe(false);
    }
    expect(non.questions.some((x) => x.field === "tvx_depose_r1")).toBe(false);

    const oui = await travaux.run({ project, rooms, proposals, answers: { tvx_depose_r1: "oui" } }, ctx);
    expect(depose.some((p) => oui.selections.find((s) => s.ouvrageId === p.ouvrageId)?.checked)).toBe(true);
  });

  it("« remplacer le lavabo » → dépose du lavabo incluse SANS question, déposes hors sujet exclues", async () => {
    const { rooms, proposals } = await propose("Remplacer le lavabo et le WC");
    const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    const ctx = createContext();
    const out = await travaux.run({ project, rooms, proposals }, ctx);
    expect(out.questions.some((x) => x.field === "tvx_depose_r1")).toBe(false);
    const deposeLavabo = proposals.filter(
      (p) => /depose|arrachage|retrait|demont/.test(norm(p.designation)) && /lavabo|vasque/.test(norm(`${p.designation} ${p.descriptionSimple}`))
    );
    for (const p of deposeLavabo) {
      expect(out.selections.find((s) => s.ouvrageId === p.ouvrageId)?.checked).toBe(true);
    }
    // Dépose baignoire (jamais demandée) → décochée.
    const deposeBaignoire = proposals.filter(
      (p) => /depose|arrachage|retrait|demont/.test(norm(p.designation)) && /baignoire/.test(norm(`${p.designation} ${p.descriptionSimple}`)) && !/lavabo|wc|toilette/.test(norm(`${p.designation} ${p.descriptionSimple}`))
    );
    for (const p of deposeBaignoire) {
      expect(out.selections.find((s) => s.ouvrageId === p.ouvrageId)?.checked).toBe(false);
    }
  });

  it("dépose demandée explicitement → cochée sans question", async () => {
    const { rooms, proposals } = await propose("Déposer l'ancien carrelage puis refaire le carrelage du sol");
    const depose = proposals.filter((p) => /depose|dépose|arrachage|retrait/i.test(p.designation));
    if (depose.length === 0) return;
    const ctx = createContext();
    const out = await travaux.run({ project, rooms, proposals }, ctx);
    expect(out.questions.some((x) => x.field === "tvx_depose_r1")).toBe(false);
    expect(depose.some((p) => out.selections.find((s) => s.ouvrageId === p.ouvrageId)?.checked)).toBe(true);
  });
});

describe("Agent Travaux — préparatoires / finitions", () => {
  it("les prépa/finitions d'un ouvrage NON demandé sont décochées avec motif", async () => {
    const { rooms, proposals } = await propose("Remplacer le lavabo");
    const ctx = createContext();
    const out = await travaux.run({ project, rooms, proposals }, ctx);
    const prep = out.selections.filter((s) => {
      const p = proposals.find((x) => x.ouvrageId === s.ouvrageId);
      return (p?.phase === "Travaux préparatoires" || p?.phase === "Finitions") && !s.checked;
    });
    // Toute prépa/finition décochée porte un motif explicite.
    for (const s of prep) expect(s.reason).toMatch(/non demandé|non mentionné|attente|exclu/i);
  });
});

describe("Agent Travaux — intégration pipeline", () => {
  it("runFullEstimation passe par la curation : selected = cochés uniquement", async () => {
    const rooms = [sdb("Refaire le carrelage du sol et repeindre les murs, remplacer le lavabo")];
    const full = await runFullEstimation({ project, rooms });
    expect(full.curation).not.toBeNull();
    const cochees = full.curation!.selections.filter((s) => s.checked);
    expect(full.selected.length).toBe(cochees.length);
    expect(full.selected.length).toBeLessThanOrEqual(full.proposals.length);
    // Estimation calculée sur les cochés.
    expect(full.estimate?.devis.totals.totalTtc).toBeGreaterThan(0);
  });

  it("la curation retire des précochés par rapport aux « recommended » bruts quand la demande est étroite", async () => {
    const rooms = [sdb("Repeindre les murs")];
    const full = await runFullEstimation({ project, rooms });
    const bruts = full.proposals.filter((p) => p.recommended).length;
    expect(full.selected.length).toBeLessThanOrEqual(bruts);
  });
});
