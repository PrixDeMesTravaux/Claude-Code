"use client";

/**
 * État du parcours d'estimation multi-étapes.
 * Le brouillon est persisté en sessionStorage ; le résultat (devis + document
 * interne) est stocké pour la page /devis. À terme : persistance Supabase
 * (tables projects / rooms / quotes) via les services.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import type { ProjectInput, RoomInput } from "@/types";
import { generateQuote } from "@/calculateur";
import { agentOrchestre, makeContext } from "@/agents";
import { scenarios } from "@/services/catalogue";

const DRAFT_KEY = "pmt-estimation-draft";
export const QUOTE_KEY = "pmt-quote-result";

export const emptyProject = (): ProjectInput => ({
  project_name: "",
  work_nature: "renovation",
  client_profile: "particulier",
  supply_install: "fourniture_pose",
  dwelling_over_2_years: true,
  energy_improvement: false,
  billing_address: {},
  site_address: {},
  rooms: [],
  attachments: [],
  description: "",
  contact: {},
});

let roomCounter = 0;
export const newRoom = (type = "chambre", name = ""): RoomInput => ({
  id: `room-${Date.now()}-${roomCounter++}`,
  name,
  type,
  length: 0,
  width: 0,
  height: 2.5,
  openings: [],
  works: [],
});

export function useEstimation() {
  const [project, setProject] = useState<ProjectInput>(emptyProject);
  const [step, setStep] = useState(0);
  const [hydrated, setHydrated] = useState(false);

  // Restauration du brouillon
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(DRAFT_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved.project) setProject(saved.project);
        if (typeof saved.step === "number") setStep(saved.step);
      }
    } catch {
      // brouillon corrompu : on repart de zéro
    }
    setHydrated(true);
  }, []);

  // Sauvegarde du brouillon
  useEffect(() => {
    if (!hydrated) return;
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ project, step }));
  }, [project, step, hydrated]);

  const update = useCallback((patch: Partial<ProjectInput>) => {
    setProject((p) => ({ ...p, ...patch }));
  }, []);

  const updateRoom = useCallback((id: string, patch: Partial<RoomInput>) => {
    setProject((p) => ({
      ...p,
      rooms: p.rooms.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    }));
  }, []);

  const addRoom = useCallback((room: RoomInput) => {
    setProject((p) => ({ ...p, rooms: [...p.rooms, room] }));
  }, []);

  const removeRoom = useCallback((id: string) => {
    setProject((p) => ({ ...p, rooms: p.rooms.filter((r) => r.id !== id) }));
  }, []);

  /** Estimation temps réel (< 1 s) recalculée à chaque modification (§7.7). */
  const livePreview = useMemo(() => {
    const hasOuvrages = (r: (typeof project.rooms)[number]) =>
      (r.works as (string | { ouvrageIds?: string[] })[]).some((w) =>
        typeof w === "string" ? true : (w.ouvrageIds?.length ?? 0) > 0
      );
    const validRooms = project.rooms.filter(
      (r) => r.length > 0 && r.width > 0 && r.height > 0 && hasOuvrages(r)
    );
    if (validRooms.length === 0) return null;
    try {
      return generateQuote({ ...project, rooms: validRooms }, { scenarios });
    } catch {
      return null;
    }
  }, [project]);

  /**
   * Génération finale via le pipeline d'agents : orchestrateur → agents
   * métiers (sélection des ouvrages) → agent métreur (structure + calcul +
   * présélections) → agent validation (document interne).
   */
  const finalize = useCallback(async () => {
    const result = await agentOrchestre.run(project, makeContext());
    sessionStorage.setItem(QUOTE_KEY, JSON.stringify(result));
    sessionStorage.removeItem(DRAFT_KEY);
    return result;
  }, [project]);

  const reset = useCallback(() => {
    sessionStorage.removeItem(DRAFT_KEY);
    setProject(emptyProject());
    setStep(0);
  }, []);

  return {
    project,
    step,
    setStep,
    update,
    updateRoom,
    addRoom,
    removeRoom,
    livePreview,
    finalize,
    reset,
    hydrated,
  };
}
