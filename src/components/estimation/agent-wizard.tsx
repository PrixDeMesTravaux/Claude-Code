"use client";

/**
 * Parcours d'estimation piloté par les agents IA.
 *  Projet → Pièces & descriptions → Assistant (Chef de chantier) →
 *  Vos travaux (propositions des agents métiers, ajout bibliothèque) → Coordonnées → Devis.
 *
 * Le client a l'impression de discuter avec un assistant : il décrit, l'agent
 * détecte les métiers, pose les questions utiles, propose des ouvrages justifiés
 * que le client valide. Aucun calcul/dimension/coefficient affiché côté client.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft, ArrowRight, Bot, CheckCircle2, FileText, Home, Loader2, LogIn,
  Plus, Search, Sparkles, Trash2, Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import { FieldError, Input, Label, Select, Textarea } from "@/components/ui/input";
import { roomTypes } from "@/services/catalogue";
import { rechercherOuvrages, getPublicOuvrage } from "@/services/bibliotheque-publique";
import { computeRoomMetrics } from "@/calculateur/metrage";
import { browserLogger } from "@/agents/core/context";
import { createContext as createAgentContext } from "@/agents/core/context";
import { analyzeProject, cureTravaux, estimate, proposeWorks } from "@/agents/pipeline";
import { enregistrerEstimation } from "@/services/partenaire";
import {
  deconnecter, espacePourType, nomCompletCompte, TYPE_LABEL, sessionCourante, type CompteClient,
} from "@/services/auth-client";
import { AuthForm } from "@/components/auth/auth-form";
import { QUOTE_KEY } from "@/hooks/use-estimation";
import { cn, formatEur, formatQty } from "@/lib/utils";
import type { AgentProject, AgentRoom, ChefOutput, TradeSelection, TravauxOutput } from "@/agents/stages/contracts";
import type { EstimateResult } from "@/agents/pipeline";

const STEPS = ["Projet", "Pièces & descriptions", "Assistant", "Vos travaux", "Coordonnées", "Rapport", "Devis"];

interface PoolItem {
  key: string; // roomId|ouvrageId
  roomId: string;
  ouvrageId: string;
  metier: string;
  phase: string | null;
  ordre: number;
  designation: string;
  descriptionSimple: string;
  justification: string;
  recommended: boolean;
  manual: boolean;
}
const keyOf = (roomId: string, ouvrageId: string) => `${roomId}|${ouvrageId}`;

const PHASE_RANK: Record<string, number> = { "Travaux préparatoires": 0, Ouvrages: 1, Finitions: 2 };
const phaseRank = (p: string | null) => (p && p in PHASE_RANK ? PHASE_RANK[p] : 3);
const phaseLabel = (p: string | null) => (p && p.trim() ? p : "Autres prestations");

let rc = 0;
const newRoom = (): AgentRoom => ({
  id: `room-${Date.now()}-${rc++}`,
  name: `Pièce ${rc}`,
  type: "salle-de-bain",
  length: 0,
  width: 0,
  height: 2.5,
  openings: [],
  description: "",
});

export function AgentEstimationWizard() {
  const router = useRouter();
  const ctx = useMemo(() => createAgentContext({ logger: typeof window !== "undefined" ? browserLogger() : undefined }), []);

  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [project, setProject] = useState<AgentProject>({
    nature: "renovation",
    profil: "particulier",
    supply: "fourniture_pose",
    dwellingOver2Years: true,
  });
  const [contact, setContact] = useState({ firstName: "", lastName: "", email: "", phone: "" });
  const [rooms, setRooms] = useState<AgentRoom[]>([newRoom()]);
  const [answers, setAnswers] = useState<Record<string, string>>({});

  const [chef, setChef] = useState<ChefOutput | null>(null);
  const [curation, setCuration] = useState<TravauxOutput | null>(null);
  const [pool, setPool] = useState<PoolItem[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [estimateRes, setEstimateRes] = useState<EstimateResult | null>(null);

  const [busy, setBusy] = useState<null | "analyse" | "propose" | "estimate" | "generate">(null);
  const [error, setError] = useState<string | null>(null);
  const [libOpen, setLibOpen] = useState<{ roomId: string } | null>(null);
  const [compte, setCompte] = useState<CompteClient | null>(null);

  // Restaure la session client si l'utilisateur est déjà connecté.
  useEffect(() => {
    const c = sessionCourante();
    if (c) {
      setCompte(c);
      setContact((ct) => ({
        firstName: ct.firstName || c.prenom,
        lastName: ct.lastName || c.nom,
        email: ct.email || c.email,
        phone: ct.phone || c.telephone || "",
      }));
    }
  }, []);

  const updateRoom = (id: string, patch: Partial<AgentRoom>) =>
    setRooms((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  /* ----------------------------- Agents : actions ----------------------------- */

  const runAnalyse = useCallback(async () => {
    setBusy("analyse");
    setError(null);
    try {
      const out = await analyzeProject({ project, rooms, answers }, ctx);
      setChef(out);
    } catch {
      setError("Analyse impossible — réessayez.");
    } finally {
      setBusy(null);
    }
  }, [project, rooms, answers, ctx]);

  const recompute = useCallback(
    async (sel: Set<string>, currentPool: PoolItem[]) => {
      const selections = currentPool
        .filter((p) => sel.has(p.key))
        .map((p) => ({ roomId: p.roomId, ouvrageId: p.ouvrageId, metier: p.metier }));
      if (selections.length === 0) {
        setEstimateRes(null);
        return;
      }
      setBusy("estimate");
      try {
        setEstimateRes(await estimate(project, rooms, selections, ctx));
      } finally {
        setBusy(null);
      }
    },
    [project, rooms, ctx]
  );

  const runPropose = useCallback(async () => {
    if (!chef) return;
    setBusy("propose");
    setError(null);
    try {
      const proposals = await proposeWorks(project, rooms, chef, ctx);
      // Agent travaux : filtre les précochés selon la demande réelle du client
      // (coche/décoche, questions, cohérence marché). Jamais de création.
      const cure = await cureTravaux(project, rooms, proposals, answers, ctx);
      setCuration(cure);
      const items: PoolItem[] = proposals.map((p: TradeSelection) => ({
        key: keyOf(p.roomId, p.ouvrageId),
        roomId: p.roomId,
        ouvrageId: p.ouvrageId,
        metier: p.metier,
        phase: p.phase,
        ordre: p.ordre,
        designation: p.designation,
        descriptionSimple: p.descriptionSimple,
        justification: p.justification,
        recommended: p.recommended,
        manual: false,
      }));
      // dédoublonnage par clé
      const uniq = new Map(items.map((i) => [i.key, i]));
      const finalPool = [...uniq.values()];
      // Précochage = décision de l'agent travaux (plus les « recommended » bruts).
      const sel = new Set(cure.selections.filter((s) => s.checked).map((s) => keyOf(s.roomId, s.ouvrageId)));
      setPool(finalPool);
      setSelected(sel);
      // Questions HAUTES sans réponse → on reste sur l'assistant (étape 4 bloquée).
      const bloquantes = cure.questions.filter((q) => q.importance === "haute" && !(answers[q.field] ?? "").trim());
      if (bloquantes.length === 0) setStep(3);
      await recompute(sel, finalPool);
    } finally {
      setBusy(null);
    }
  }, [chef, project, rooms, answers, ctx, recompute]);

  const toggle = (key: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      recompute(next, pool);
      return next;
    });
  };

  const addFromLibrary = (roomId: string, ouvrageId: string) => {
    const o = getPublicOuvrage(ouvrageId);
    if (!o) return;
    const key = keyOf(roomId, ouvrageId);
    setPool((prev) => {
      if (prev.some((p) => p.key === key)) return prev;
      const item: PoolItem = {
        key, roomId, ouvrageId, metier: o.metier, phase: o.phase, ordre: o.ordre, designation: o.designation,
        descriptionSimple: o.descriptionSimple, justification: "Ajouté manuellement depuis la bibliothèque", recommended: true, manual: true,
      };
      const next = [...prev, item];
      setSelected((s) => {
        const ns = new Set(s).add(key);
        recompute(ns, next);
        return ns;
      });
      return next;
    });
    setLibOpen(null);
  };

  const removeItem = (key: string) => {
    setPool((prev) => prev.filter((p) => p.key !== key));
    setSelected((s) => {
      const ns = new Set(s);
      ns.delete(key);
      const nextPool = pool.filter((p) => p.key !== key);
      recompute(ns, nextPool);
      return ns;
    });
  };

  const generate = async () => {
    setBusy("generate");
    try {
      const selections = pool.filter((p) => selected.has(p.key)).map((p) => ({ roomId: p.roomId, ouvrageId: p.ouvrageId, metier: p.metier }));
      const res = estimateRes ?? (await estimate(project, rooms, selections, ctx));
      sessionStorage.setItem(QUOTE_KEY, JSON.stringify({ quote: res.devis.quote, validationDoc: res.devis.validationDoc }));
      // Portefeuille partenaire : chaque estimation réalisée est archivée avec
      // son nom de projet et ses coordonnées client (suivi + tableau de bord).
      try {
        enregistrerEstimation({
          nomProjet: name,
          clientNom: [contact.firstName, contact.lastName].filter(Boolean).join(" "),
          ownerEmail: compte?.email ?? (contact.email.trim() || undefined),
          quote: res.devis.quote,
          validationDoc: res.devis.validationDoc,
        });
      } catch {
        // archivage non bloquant pour la génération du devis
      }
      router.push("/devis");
    } catch {
      setBusy(null);
      setError("Génération impossible — réessayez.");
    }
  };

  /* --------------------------------- Navigation --------------------------------- */

  const canNext = () => {
    if (step === 0) return name.trim().length > 0;
    if (step === 1) return rooms.every((r) => r.length > 0 && r.width > 0 && r.height > 0);
    return true;
  };
  const next = () => setStep((s) => Math.min(s + 1, STEPS.length - 1));
  const prev = () => setStep((s) => Math.max(s - 1, 0));

  const selectedCount = selected.size;
  const roomName = (id: string) => rooms.find((r) => r.id === id)?.name ?? "Pièce";
  /** Motif de coche/décoche décidé par l'agent travaux, par ouvrage. */
  const curReasons = useMemo(
    () => new Map((curation?.selections ?? []).map((s) => [keyOf(s.roomId, s.ouvrageId), s.reason])),
    [curation]
  );

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      {/* Progression */}
      <ol className="no-print mb-8 flex flex-wrap items-center gap-2 text-xs">
        {STEPS.map((label, i) => (
          <li key={label} className="flex items-center gap-2">
            <span className={cn("flex h-6 w-6 items-center justify-center rounded-full font-bold",
              i < step ? "bg-emerald-500 text-white" : i === step ? "bg-brand-700 text-white" : "bg-slate-200 text-slate-500")}>
              {i < step ? <CheckCircle2 className="h-3.5 w-3.5" /> : i + 1}
            </span>
            <span className={cn(i === step ? "font-semibold text-brand-800" : "text-slate-500")}>{label}</span>
            {i < STEPS.length - 1 && <span className="h-px w-4 bg-slate-200" />}
          </li>
        ))}
      </ol>

      {/* ÉTAPE 0 — Projet */}
      {step === 0 && (
        <Card><CardContent className="space-y-5 p-6">
          <div>
            <Label>Nom du projet</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex : Rénovation salle de bain" />
            {!name.trim() && <FieldError>Donnez un nom à votre projet.</FieldError>}
          </div>
          <div>
            <Label>Nature des travaux</Label>
            <div className="grid gap-2 sm:grid-cols-3">
              {(["renovation", "construction", "extension"] as const).map((v) => (
                <ChoiceBtn key={v} active={project.nature === v} onClick={() => setProject({ ...project, nature: v })}
                  label={{ renovation: "Rénovation", construction: "Construction neuve", extension: "Extension" }[v]} />
              ))}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Profil</Label>
              <Select value={project.profil} onChange={(e) => setProject({ ...project, profil: e.target.value as AgentProject["profil"] })}>
                <option value="particulier">Particulier</option>
                <option value="entreprise">Entreprise</option>
                <option value="collectivite">Collectivité</option>
              </Select>
            </div>
            <div>
              <Label>Prestation</Label>
              <Select value={project.supply} onChange={(e) => setProject({ ...project, supply: e.target.value as AgentProject["supply"] })}>
                <option value="fourniture_pose">Fourniture + pose</option>
                <option value="pose_seule">Pose uniquement</option>
              </Select>
            </div>
          </div>
          {project.nature === "renovation" && project.profil === "particulier" && (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" className="h-4 w-4 accent-brand-700" checked={!!project.dwellingOver2Years}
                onChange={(e) => setProject({ ...project, dwellingOver2Years: e.target.checked })} />
              Logement achevé depuis plus de 2 ans (TVA 10 %)
            </label>
          )}
        </CardContent></Card>
      )}

      {/* ÉTAPE 1 — Pièces & descriptions libres */}
      {step === 1 && (
        <div className="space-y-4">
          {rooms.map((room) => {
            const m = room.length > 0 && room.width > 0 ? computeRoomMetrics(room) : null;
            return (
              <Card key={room.id}><CardContent className="p-5">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div><Label>Nom</Label><Input value={room.name} onChange={(e) => updateRoom(room.id, { name: e.target.value })} /></div>
                  <div><Label>Type de pièce</Label>
                    <Select value={room.type} onChange={(e) => updateRoom(room.id, { type: e.target.value })}>
                      {roomTypes.map((rt) => <option key={rt.id} value={rt.id}>{rt.label}</option>)}
                    </Select>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-3">
                  {(["length", "width", "height"] as const).map((f) => (
                    <div key={f}><Label className="text-xs">{{ length: "Longueur", width: "Largeur", height: "Hauteur" }[f]} (m)</Label>
                      <Input type="number" step={0.01} min={0} value={room[f] || ""} onChange={(e) => updateRoom(room.id, { [f]: parseFloat(e.target.value) || 0 })} />
                    </div>
                  ))}
                </div>
                <div className="mt-3">
                  <Label className="flex items-center gap-1.5"><Sparkles className="h-3.5 w-3.5 text-brand-700" /> Décrivez les travaux souhaités (langage libre)</Label>
                  <Textarea className="min-h-20" placeholder="Ex : refaire le carrelage du sol, repeindre les murs, remplacer le lavabo et le WC…"
                    value={room.description ?? ""} onChange={(e) => updateRoom(room.id, { description: e.target.value })} />
                </div>
                {m && (
                  <p className="mt-2 text-xs text-slate-400">Sol {formatQty(m.surface_floor)} m² · murs {formatQty(m.surface_walls)} m² · périmètre {formatQty(m.perimeter)} ml</p>
                )}
                {rooms.length > 1 && (
                  <button className="mt-2 text-xs text-slate-400 hover:text-red-600" onClick={() => setRooms((rs) => rs.filter((r) => r.id !== room.id))}>
                    <Trash2 className="mr-1 inline h-3.5 w-3.5" />Supprimer la pièce
                  </button>
                )}
              </CardContent></Card>
            );
          })}
          <Button variant="secondary" className="w-full" onClick={() => setRooms((rs) => [...rs, newRoom()])}>
            <Plus className="h-4 w-4" /> Ajouter une pièce
          </Button>
        </div>
      )}

      {/* ÉTAPE 2 — Assistant Chef de chantier */}
      {step === 2 && (
        <Card><CardContent className="p-6">
          <p className="flex items-center gap-2 text-lg font-semibold text-slate-900"><Bot className="h-5 w-5 text-brand-700" /> Votre assistant chantier</p>
          {!chef ? (
            <>
              <p className="mt-2 text-sm text-slate-600">Je vais lire vos descriptions, repérer les métiers concernés et vous poser uniquement les questions utiles.</p>
              <Button className="mt-4" onClick={runAnalyse} disabled={busy === "analyse"}>
                {busy === "analyse" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} Analyser mon projet
              </Button>
            </>
          ) : (
            <div className="mt-4 space-y-4">
              <div>
                <p className="text-sm font-medium text-slate-700">Métiers détectés</p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {chef.metiersDetectes.length === 0 && <span className="text-sm text-slate-400">Aucun — précisez les travaux.</span>}
                  {chef.metiersDetectes.map((m) => <Badge key={m}><Wrench className="mr-1 h-3 w-3" />{m.replace(/_/g, " ")}</Badge>)}
                </div>
              </div>
              {chef.incoherences.length > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                  {chef.incoherences.map((x, i) => <p key={i}>⚠ {x}</p>)}
                </div>
              )}
              {chef.questions.length > 0 && (
                <div className="space-y-3">
                  <p className="text-sm font-medium text-slate-700">Quelques précisions{chef.questions.some((q) => q.importance === "haute") ? " (nécessaires)" : " (optionnelles)"}</p>
                  {chef.questions.map((q) => (
                    <div key={q.id}>
                      <Label className="text-sm">{q.text}{q.importance === "haute" && <span className="text-red-600"> *</span>}</Label>
                      <Input value={answers[q.field] ?? ""} onChange={(e) => setAnswers((a) => ({ ...a, [q.field]: e.target.value }))} />
                    </div>
                  ))}
                  <Button variant="outline" size="sm" onClick={runAnalyse} disabled={busy === "analyse"}>
                    {busy === "analyse" ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Reprendre l'analyse
                  </Button>
                </div>
              )}
              {curation && curation.questions.length > 0 && (
                <div className="rounded-lg border border-brand-200 bg-brand-50/50 p-3">
                  <p className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                    <Bot className="h-4 w-4 text-brand-700" /> L&apos;agent travaux affine votre sélection
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Certains ouvrages proposés ne sont pas clairement demandés — répondez pour éviter un devis gonflé.
                  </p>
                  <div className="mt-2 space-y-3">
                    {curation.questions.map((q) => (
                      <div key={q.id}>
                        <Label className="text-sm">{q.text}{q.importance === "haute" && <span className="text-red-600"> *</span>}</Label>
                        <Input placeholder="oui / non / précisez…" value={answers[q.field] ?? ""}
                          onChange={(e) => setAnswers((a) => ({ ...a, [q.field]: e.target.value }))} />
                      </div>
                    ))}
                  </div>
                  <Button className="mt-3" size="sm" onClick={runPropose} disabled={busy === "propose"}>
                    {busy === "propose" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} Affiner la sélection
                  </Button>
                </div>
              )}
              <Button onClick={runPropose} disabled={busy === "propose" || chef.metiersDetectes.length === 0} variant="accent">
                {busy === "propose" ? <Loader2 className="h-5 w-5 animate-spin" /> : <ArrowRight className="h-5 w-5" />} Proposer les travaux
              </Button>
            </div>
          )}
          {error && <FieldError>{error}</FieldError>}
        </CardContent></Card>
      )}

      {/* ÉTAPE 3 — Vos travaux (recap client : pièce/métier/ouvrage/desc) */}
      {step === 3 && (
        <div className="space-y-4">
          <p className="text-sm text-slate-600">Voici les travaux proposés par les agents métiers, filtrés par l&apos;agent travaux selon votre demande : seuls les ouvrages demandés sont cochés. Cochez/décochez, ajoutez ou retirez — l&apos;estimation se met à jour.</p>
          {curation && (curation.notes.length > 0 || curation.questions.length > 0) && (
            <Card className="border-brand-200 bg-brand-50/40"><CardContent className="p-4">
              <p className="flex items-center gap-2 text-sm font-semibold text-slate-800"><Bot className="h-4 w-4 text-brand-700" /> Agent travaux — cohérence de la sélection</p>
              {curation.notes.length > 0 && (
                <ul className="mt-2 space-y-1 text-sm text-slate-600">{curation.notes.map((n, i) => <li key={i}>• {n}</li>)}</ul>
              )}
              {curation.questions.length > 0 && (
                <div className="mt-2 space-y-2">
                  {curation.questions.map((q) => (
                    <div key={q.id}>
                      <Label className="text-xs">{q.text}</Label>
                      <Input placeholder="oui / non / précisez…" value={answers[q.field] ?? ""}
                        onChange={(e) => setAnswers((a) => ({ ...a, [q.field]: e.target.value }))} />
                    </div>
                  ))}
                  <Button size="sm" variant="outline" onClick={runPropose} disabled={busy === "propose"}>
                    {busy === "propose" ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Affiner la sélection
                  </Button>
                </div>
              )}
            </CardContent></Card>
          )}
          {estimateRes && estimateRes.metreur.precisions.length > 0 && (
            <Card className="border-amber-200 bg-amber-50/60"><CardContent className="p-4">
              <p className="flex items-center gap-2 text-sm font-semibold text-amber-900"><Bot className="h-4 w-4" /> Le métreur demande quelques précisions</p>
              <ul className="mt-2 space-y-1 text-sm text-amber-900">
                {estimateRes.metreur.precisions.map((p) => (
                  <li key={p.ouvrageId}>• {p.question} <span className="text-amber-700/70">({p.reason})</span></li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-amber-700">Ces lignes sont estimées par hypothèse et marquées « à confirmer » — l'artisan ajustera.</p>
            </CardContent></Card>
          )}
          {rooms.filter((r) => pool.some((p) => p.roomId === r.id)).map((room) => {
            const items = pool.filter((p) => p.roomId === room.id);
            const byMetier = [...new Set(items.map((i) => i.metier))];
            return (
              <Card key={room.id}><CardContent className="p-5">
                <p className="flex items-center justify-between font-semibold text-slate-900">
                  <span className="flex items-center gap-2"><Home className="h-4 w-4 text-brand-700" /> {room.name}</span>
                  <Button size="sm" variant="outline" onClick={() => setLibOpen({ roomId: room.id })}><Plus className="h-3.5 w-3.5" /> Ajouter</Button>
                </p>
                {byMetier.map((metier) => {
                  const metierItems = items.filter((i) => i.metier === metier);
                  const phases = [...new Set(metierItems.map((i) => phaseLabel(i.phase)))].sort(
                    (a, b) => phaseRank(a === "Autres prestations" ? null : a) - phaseRank(b === "Autres prestations" ? null : b)
                  );
                  return (
                    <div key={metier} className="mt-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-brand-700">{metier.replace(/_/g, " ")}</p>
                      {phases.map((ph) => (
                        <div key={ph} className="mt-1.5">
                          {/* Étape d'exécution (phase), dans l'ordre logique des travaux. */}
                          <p className="pl-2 text-[11px] font-medium uppercase tracking-wide text-slate-400">{ph}</p>
                          <div className="mt-0.5 space-y-1">
                            {metierItems
                              .filter((i) => phaseLabel(i.phase) === ph)
                              .sort((a, b) => a.ordre - b.ordre)
                              .map((i) => (
                                <div key={i.key} className={cn("flex items-start gap-2 rounded-lg p-2 text-sm", selected.has(i.key) ? "bg-brand-50/60" : "hover:bg-slate-50")}>
                                  <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-700" checked={selected.has(i.key)} onChange={() => toggle(i.key)} />
                                  <span className="flex-1">
                                    <span className="font-medium text-slate-800">{i.designation}</span>
                                    {i.manual && <Badge variant="neutral" className="ml-1.5">ajouté</Badge>}
                                    {!i.recommended && !i.manual && <Badge variant="warning" className="ml-1.5">à confirmer</Badge>}
                                    <span className="block text-xs text-slate-500">{i.descriptionSimple}</span>
                                    <span className="block text-[11px] italic text-slate-400">{curReasons.get(i.key) ?? i.justification}</span>
                                  </span>
                                  <button className="text-slate-300 hover:text-red-600" onClick={() => removeItem(i.key)} aria-label="Retirer"><Trash2 className="h-4 w-4" /></button>
                                </div>
                              ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </CardContent></Card>
            );
          })}
          {pool.length === 0 && <Card><CardContent className="p-6 text-sm text-slate-500">Aucune proposition — revenez à l'assistant.</CardContent></Card>}
        </div>
      )}

      {/* ÉTAPE 4 — Coordonnées + compte client */}
      {step === 4 && (
        <div className="space-y-4">
          <AuthPanel
            compte={compte}
            onAuth={(c) => {
              setCompte(c);
              setContact((ct) => ({
                firstName: ct.firstName || c.prenom,
                lastName: ct.lastName || c.nom,
                email: c.email,
                phone: ct.phone || c.telephone || "",
              }));
            }}
            onLogout={() => { deconnecter(); setCompte(null); }}
          />
          <Card><CardContent className="space-y-4 p-6">
            <p className="font-semibold text-slate-900">Vos coordonnées</p>
            <p className="text-sm text-slate-500">Visibles uniquement par les artisans que vous sélectionnerez.</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div><Label>Prénom</Label><Input value={contact.firstName} onChange={(e) => setContact({ ...contact, firstName: e.target.value })} /></div>
              <div><Label>Nom</Label><Input value={contact.lastName} onChange={(e) => setContact({ ...contact, lastName: e.target.value })} /></div>
              <div><Label>Email</Label><Input type="email" value={contact.email} onChange={(e) => setContact({ ...contact, email: e.target.value })} /></div>
              <div><Label>Téléphone</Label><Input value={contact.phone} onChange={(e) => setContact({ ...contact, phone: e.target.value })} /></div>
            </div>
          </CardContent></Card>
        </div>
      )}

      {/* ÉTAPE 5 — Rapport complet (avant génération du devis) */}
      {step === 5 && (
        <div className="space-y-4">
          <Card><CardContent className="p-6">
            <p className="text-lg font-bold text-slate-900">Rapport d'estimation — {name || "projet"}</p>
            <div className="mt-2 flex flex-wrap gap-2 text-xs">
              <Badge>{{ renovation: "Rénovation", construction: "Construction neuve", extension: "Extension" }[project.nature]}</Badge>
              <Badge variant="neutral">{{ particulier: "Particulier", entreprise: "Entreprise", collectivite: "Collectivité" }[project.profil]}</Badge>
              <Badge variant="neutral">{project.supply === "fourniture_pose" ? "Fourniture + pose" : "Pose seule"}</Badge>
              {chef && <Badge variant="neutral">{chef.metiersDetectes.length} corps d'état</Badge>}
            </div>
          </CardContent></Card>

          {rooms.map((room) => {
            const m = room.length > 0 && room.width > 0 ? computeRoomMetrics(room) : null;
            const items = pool.filter((p) => p.roomId === room.id && selected.has(p.key));
            const metiers = [...new Set(items.map((i) => i.metier))];
            const typeLabel = roomTypes.find((rt) => rt.id === room.type)?.label ?? room.type;
            return (
              <Card key={room.id}><CardContent className="p-5">
                <p className="flex items-center gap-2 font-semibold text-slate-900"><Home className="h-4 w-4 text-brand-700" /> {room.name} <span className="text-sm font-normal text-slate-400">· {typeLabel}</span></p>
                {/* Dimensions + métriques */}
                <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 text-xs text-slate-600 sm:grid-cols-4">
                  <span>L × l × H : <strong>{room.length} × {room.width} × {room.height} m</strong></span>
                  {m && <span>Sol : <strong>{formatQty(m.surface_floor)} m²</strong></span>}
                  {m && <span>Murs : <strong>{formatQty(m.surface_walls)} m²</strong></span>}
                  {m && <span>Plafond : <strong>{formatQty(m.surface_ceiling)} m²</strong></span>}
                  {m && <span>Périmètre : <strong>{formatQty(m.perimeter)} ml</strong></span>}
                  {m && <span>Volume : <strong>{formatQty(m.volume)} m³</strong></span>}
                </div>
                {/* Travaux décrits (depuis la description libre) */}
                {room.description && (
                  <p className="mt-2 text-sm text-slate-600"><span className="font-medium text-slate-700">Travaux décrits :</span> {room.description}</p>
                )}
                {/* Normes applicables (Matrice Capibat) */}
                {(() => {
                  const n = estimateRes?.metreur.normes.find((x) => x.roomId === room.id);
                  if (!n) return null;
                  return (
                    <p className="mt-2 rounded bg-slate-50 p-2 text-xs text-slate-600">
                      <span className="font-medium text-slate-700">Normes :</span>{" "}
                      élec {n.prisesMin} prises min · {n.spots} spot(s){n.rj45 ? ` · ${n.rj45} RJ45` : ""}{n.circuitDedie ? " · circuit dédié" : ""}
                      {n.puissanceChauffageKw ? ` · chauffage ≈ ${n.puissanceChauffageKw} kW` : ""}
                      {n.vmc !== "aucune" ? ` · VMC ${n.vmc}` : ""}
                      {n.coefficient !== 1 ? ` · complexité ×${n.coefficient}` : ""}
                    </p>
                  );
                })()}
                {/* Travaux retenus par métier → phase */}
                <div className="mt-3 space-y-2">
                  {metiers.map((metier) => {
                    const mi = items.filter((i) => i.metier === metier);
                    const phases = [...new Set(mi.map((i) => phaseLabel(i.phase)))].sort(
                      (a, b) => phaseRank(a === "Autres prestations" ? null : a) - phaseRank(b === "Autres prestations" ? null : b)
                    );
                    return (
                      <div key={metier}>
                        <p className="text-xs font-semibold uppercase tracking-wide text-brand-700">{metier.replace(/_/g, " ")} <span className="font-normal text-slate-400">({mi.length})</span></p>
                        {phases.map((ph) => (
                          <p key={ph} className="pl-2 text-xs text-slate-500">
                            <span className="text-slate-400">{ph} :</span>{" "}
                            {mi.filter((i) => phaseLabel(i.phase) === ph).sort((a, b) => a.ordre - b.ordre).map((i) => i.designation).join(" · ")}
                          </p>
                        ))}
                      </div>
                    );
                  })}
                  {metiers.length === 0 && <p className="text-sm text-slate-400">Aucun ouvrage retenu pour cette pièce.</p>}
                </div>
              </CardContent></Card>
            );
          })}

          {/* Précisions en attente (questions routées au chef, non résolues) */}
          {estimateRes && estimateRes.metreur.precisions.length > 0 && (
            <Card className="border-amber-200 bg-amber-50/60"><CardContent className="p-4 text-sm text-amber-900">
              <p className="font-semibold">Précisions à confirmer avec l'artisan ({estimateRes.metreur.precisions.length})</p>
              <ul className="mt-1 space-y-0.5">{estimateRes.metreur.precisions.map((p) => <li key={p.ouvrageId}>• {p.question}</li>)}</ul>
            </CardContent></Card>
          )}
          {estimateRes && (estimateRes.metreur.doublonsFonctionnels.length > 0 || estimateRes.metreur.ecartes.length > 0) && (
            <Card><CardContent className="p-4 text-xs text-slate-500">
              {estimateRes.metreur.doublonsFonctionnels.length > 0 && <p>Répétitions retirées : {estimateRes.metreur.doublonsFonctionnels.join(" ; ")}</p>}
              {estimateRes.metreur.ecartes.length > 0 && <p className="mt-1">Écartés : {estimateRes.metreur.ecartes.join(" ; ")}</p>}
            </CardContent></Card>
          )}

          {estimateRes && (
            <Card className="border-brand-200 bg-brand-50/40"><CardContent className="flex flex-wrap items-center justify-between gap-2 p-4">
              <span className="text-sm text-slate-600">Total estimé · {estimateRes.devis.lignes.length} lignes</span>
              <span className="text-2xl font-extrabold text-brand-800">{formatEur(estimateRes.devis.totals.totalTtc)} <span className="text-sm font-medium">TTC</span></span>
            </CardContent></Card>
          )}
        </div>
      )}

      {/* ÉTAPE 6 — Devis */}
      {step === 6 && (
        <Card className="border-emerald-200 bg-emerald-50/40"><CardContent className="p-6">
          <p className="font-semibold text-emerald-900">Votre estimation est prête</p>
          {estimateRes ? (
            <>
              <p className="mt-2 text-3xl font-extrabold text-emerald-800">{formatEur(estimateRes.devis.totals.totalTtc)} <span className="text-sm font-medium">TTC</span></p>
              <p className="mt-1 text-sm text-emerald-700">{estimateRes.devis.lignes.length} lignes · HT {formatEur(estimateRes.devis.totals.totalHt)}</p>
              {estimateRes.devis.tvaAlert && <p className="mt-2 rounded bg-amber-50 p-2 text-xs text-amber-800">Note artisan : {estimateRes.devis.tvaAlert}</p>}
            </>
          ) : <p className="mt-2 text-sm text-slate-500">Sélectionnez des travaux à l'étape précédente.</p>}
          <Button className="mt-4" variant="accent" size="lg" onClick={generate} disabled={busy === "generate" || !estimateRes}>
            {busy === "generate" ? <Loader2 className="h-5 w-5 animate-spin" /> : <FileText className="h-5 w-5" />} Générer mon devis
          </Button>
        </CardContent></Card>
      )}

      {/* Navigation + total live */}
      <div className="mt-8 flex items-center justify-between">
        <Button variant="ghost" onClick={prev} disabled={step === 0}><ArrowLeft className="h-4 w-4" /> Retour</Button>
        <div className="flex items-center gap-4">
          {step >= 3 && estimateRes && (
            <span className="text-sm text-slate-600">Total estimé : <strong className="text-brand-800">{formatEur(estimateRes.devis.totals.totalTtc)} TTC</strong>{busy === "estimate" && <Loader2 className="ml-1 inline h-3 w-3 animate-spin" />}</span>
          )}
          {step === 2 ? null : step < STEPS.length - 1 ? (
            <Button onClick={next} disabled={!canNext()} size="lg">Continuer <ArrowRight className="h-4 w-4" /></Button>
          ) : null}
        </div>
      </div>

      {step === 3 && <p className="mt-2 text-right text-xs text-slate-400">{selectedCount} ouvrage(s) retenu(s)</p>}

      {/* Bibliothèque publique */}
      <Dialog open={libOpen !== null} onClose={() => setLibOpen(null)} title="Ajouter un ouvrage" className="max-w-2xl">
        {libOpen && <LibrarySearch onPick={(ouvrageId) => addFromLibrary(libOpen.roomId, ouvrageId)} room={roomName(libOpen.roomId)} />}
      </Dialog>
    </div>
  );
}

/**
 * Panneau compte à l'étape coordonnées : se connecter ou créer un compte.
 * Concerne tous les profils (particulier, entreprise, collectivité). Le compte
 * permet de suivre estimations, chantiers, factures et paiements dans l'espace client.
 */
function AuthPanel({
  compte, onAuth, onLogout,
}: {
  compte: CompteClient | null;
  onAuth: (c: CompteClient) => void;
  onLogout: () => void;
}) {
  if (compte) {
    return (
      <Card className="border-emerald-200 bg-emerald-50/50"><CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
        <p className="flex items-center gap-2 text-sm text-emerald-900">
          <CheckCircle2 className="h-4 w-4" /> Connecté en tant que <strong>{nomCompletCompte(compte)}</strong>
          <Badge variant="neutral">{TYPE_LABEL[compte.type]}</Badge>
        </p>
        <div className="flex items-center gap-2">
          <a href={espacePourType(compte.type)} className="text-xs text-brand-700 underline">Mon espace</a>
          <Button size="sm" variant="ghost" onClick={onLogout}>Se déconnecter</Button>
        </div>
      </CardContent></Card>
    );
  }

  return (
    <Card className="border-brand-200 bg-brand-50/40"><CardContent className="p-5">
      <p className="flex items-center gap-2 font-semibold text-slate-900">
        <LogIn className="h-4 w-4 text-brand-700" /> Suivez votre projet dans votre espace
      </p>
      <p className="mt-1 mb-3 text-sm text-slate-500">
        Connectez-vous (Google ou email) ou créez un compte — vous retrouverez vos estimations, le suivi de chantier et vos factures. Facultatif : vous pouvez continuer sans compte.
      </p>
      <AuthForm defaultType="client" onAuthenticated={onAuth} />
    </CardContent></Card>
  );
}

function ChoiceBtn({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick}
      className={cn("rounded-lg border p-3 text-sm font-medium", active ? "border-brand-700 bg-brand-50 text-brand-900 ring-1 ring-brand-700" : "border-slate-200 text-slate-700 hover:border-brand-300")}>
      {label}
    </button>
  );
}

function LibrarySearch({ room, onPick }: { room: string; onPick: (id: string) => void }) {
  const [q, setQ] = useState("");
  const results = useMemo(() => rechercherOuvrages(q, undefined, 30), [q]);
  return (
    <div>
      <p className="mb-2 text-sm text-slate-500">Pièce : {room}. Recherchez dans la bibliothèque (tous métiers).</p>
      <div className="relative">
        <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
        <Input className="pl-9" placeholder="Ex : carrelage, prise, peinture…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      </div>
      <div className="mt-3 max-h-80 space-y-1 overflow-auto">
        {results.map((o) => (
          <div key={o.id} className="flex items-start justify-between gap-3 rounded-lg border border-slate-100 p-2 hover:bg-slate-50">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-800">{o.designation}</p>
              <p className="text-xs text-slate-400">{o.metierLabel} · {o.phase} {o.prixIndicatifHt != null && `· ${formatEur(o.prixIndicatifHt)}/${o.unite}`}</p>
            </div>
            <Button size="sm" variant="secondary" onClick={() => onPick(o.id)}><Plus className="h-3.5 w-3.5" /></Button>
          </div>
        ))}
        {results.length === 0 && <p className="py-6 text-center text-sm text-slate-400">Aucun ouvrage.</p>}
      </div>
    </div>
  );
}
