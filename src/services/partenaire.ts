"use client";

/**
 * Portefeuille d'estimations du partenaire (architecte, agence immobilière,
 * maître d'œuvre…). Enregistre chaque estimation réalisée, sa diffusion aux
 * artisans, les consultations (vues) et les propositions reçues.
 *
 * Mode démo : localStorage. Production : tables partner_estimates /
 * estimate_views / artisan_proposals, RLS privée partenaire.
 */
import type { Quote, ValidationDoc } from "@/types";
import type { ClientContact } from "@/types/artisan";
import type {
  EstimationPartenaire,
  FinancierChantier,
  MessageEchange,
  ModePaiementClient,
  PieceJointe,
  PropositionArtisan,
  StatsPartenaire,
  StatutEstimation,
  StatutSuivi,
  SuiviDevis,
  TypeFactureClient,
  VueArtisan,
} from "@/types/partenaire";

const KEY = "pmt-estimations-partenaire";
const SEED_FLAG = "pmt-estimations-partenaire-seed";
/** Version du jeu de démonstration : bump ⇒ re-seed (sans écraser les vraies estimations). */
const SEED_VERSION = "5";
/** Comptes de démonstration (voir services/auth-client). */
const CLIENT_DEMO_EMAIL = "marie.durand@exemple.fr";
const PARTENAIRE_DEMO_EMAIL = "partenaire@exemple.fr";

const round2 = (n: number) => Math.round(n * 100) / 100;
const newId = (p: string) => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const nowIso = () => new Date().toISOString();

/* --------------------------------- Magasin --------------------------------- */

/**
 * Normalise une estimation lue (champs ajoutés par des versions ultérieures).
 * Migre les anciens messages non cloisonnés : `artisanNom` déduit (message
 * artisan → son auteur ; message partenaire → artisan retenu / 1re proposition).
 */
function normaliser(e: EstimationPartenaire): EstimationPartenaire {
  const messages = (e.messages ?? []).map((m) => {
    if (m.artisanNom) return m;
    const fil = m.auteur === "artisan"
      ? m.auteurNom
      : e.suivi?.artisanNom ?? e.propositions?.[0]?.artisanNom ?? m.auteurNom;
    return { ...m, artisanNom: fil };
  });
  return {
    ...e,
    vues: e.vues ?? [],
    propositions: e.propositions ?? [],
    suivi: e.suivi ?? null,
    messages,
    facturation: e.facturation ?? { factures: [], avoirs: [] },
  };
}

function lire(): EstimationPartenaire[] {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? "[]") as EstimationPartenaire[]).map(normaliser);
  } catch {
    return [];
  }
}

function ecrire(list: EstimationPartenaire[]) {
  localStorage.setItem(KEY, JSON.stringify(list));
}

export function listerEstimations(): EstimationPartenaire[] {
  amorcerDemo();
  return lire().sort((a, b) => b.creeLe.localeCompare(a.creeLe));
}

export function getEstimation(id: string): EstimationPartenaire | null {
  amorcerDemo();
  return lire().find((e) => e.id === id) ?? null;
}

export function supprimerEstimation(id: string): EstimationPartenaire[] {
  ecrire(lire().filter((e) => e.id !== id));
  return listerEstimations();
}

export function changerStatutEstimation(id: string, statut: StatutEstimation): EstimationPartenaire | null {
  const list = lire();
  const e = list.find((x) => x.id === id);
  if (!e) return null;
  e.statut = statut;
  ecrire(list);
  return e;
}

/* ------------------------------ Enregistrement ------------------------------ */

/** Champs explicites (le nom de projet vient du wizard, pas toujours du Quote). */
export interface EnregistrerParams {
  nomProjet: string;
  clientNom?: string;
  ville?: string;
  client?: ClientContact | null;
  /** Email du compte propriétaire (client connecté) — rattache l'estimation. */
  ownerEmail?: string;
  quote: Quote;
  validationDoc?: ValidationDoc | null;
}

/**
 * Enregistre une estimation dans le portefeuille partenaire. Rejoue sans
 * doublon : si une estimation porte déjà ce numéro de devis, elle est mise à
 * jour (synthèse) en conservant vues et propositions déjà reçues.
 */
export function enregistrerEstimation(params: EnregistrerParams): EstimationPartenaire {
  const { nomProjet, quote, validationDoc } = params;
  const list = lire();

  const metiers = quote.groupsByMetier?.map((g) => g.label) ?? [];
  const ville = params.ville || quote.project?.site_address?.city || quote.project?.billing_address?.city || "";
  const clientNom =
    params.clientNom ||
    [quote.project?.contact?.firstName, quote.project?.contact?.lastName].filter(Boolean).join(" ") ||
    "";

  const existante = list.find((e) => e.numero === quote.number);
  const base: EstimationPartenaire = existante ?? {
    id: newId("est"),
    numero: quote.number,
    nomProjet: nomProjet || "Projet sans nom",
    client: params.client ?? null,
    clientNom,
    ville,
    metiers,
    nbLignes: quote.lines?.length ?? 0,
    totalHt: round2(quote.totals?.totalHt ?? 0),
    totalTtc: round2(quote.totals?.totalTtc ?? 0),
    joursEstimes: Math.max(1, Math.round(validationDoc?.estimatedDays ?? 0)),
    creeLe: nowIso(),
    statut: "brouillon",
    vues: [],
    propositions: [],
    suivi: null,
    messages: [],
    ownerEmail: params.ownerEmail,
    facturation: { factures: [], avoirs: [] },
  };

  // Mise à jour de la synthèse (les vues/propositions restent).
  const maj: EstimationPartenaire = {
    ...base,
    nomProjet: nomProjet || base.nomProjet,
    client: params.client ?? base.client,
    clientNom: clientNom || base.clientNom,
    ville: ville || base.ville,
    ownerEmail: params.ownerEmail ?? base.ownerEmail,
    metiers: metiers.length ? metiers : base.metiers,
    nbLignes: quote.lines?.length ?? base.nbLignes,
    totalHt: round2(quote.totals?.totalHt ?? base.totalHt),
    totalTtc: round2(quote.totals?.totalTtc ?? base.totalTtc),
    joursEstimes: Math.max(1, Math.round(validationDoc?.estimatedDays ?? base.joursEstimes)),
  };

  const next = existante ? list.map((e) => (e.id === maj.id ? maj : e)) : [maj, ...list];
  ecrire(next);
  return maj;
}

/* -------------------------------- Diffusion -------------------------------- */

/** Artisans fictifs pour la démo (mise en relation simulée). */
const ARTISANS_DEMO = [
  { nom: "Rénov'Habitat 57", metier: "revetement_sols_murs", ville: "Metz" },
  { nom: "Atelier Peinture Moselle", metier: "peinture", ville: "Woippy" },
  { nom: "SARL Plomberie Lorraine", metier: "plomberie", ville: "Montigny-lès-Metz" },
  { nom: "Élec Pro Services", metier: "electricite", ville: "Metz" },
  { nom: "Bâti Confort", metier: "platrerie_isolation", ville: "Thionville" },
  { nom: "Multi-Travaux Est", metier: "revetement_sols_murs", ville: "Amnéville" },
];

const metierLabel = (m: string) => m.replace(/_/g, " ");

/**
 * Diffuse une estimation aux artisans : passe le statut à « diffusée » et
 * simule les premières consultations (vues) des artisans dont le métier
 * correspond aux corps d'état du projet.
 */
export function diffuserEstimation(id: string): EstimationPartenaire | null {
  const list = lire();
  const e = list.find((x) => x.id === id);
  if (!e) return null;
  if (e.statut === "brouillon") e.statut = "diffusee";

  const metiersProjet = new Set(e.metiers.map((m) => m.toLowerCase()));
  const candidats = ARTISANS_DEMO.filter(
    (a) => metiersProjet.size === 0 || metiersProjet.has(metierLabel(a.metier)) || metiersProjet.has(a.metier)
  );
  const pool = candidats.length ? candidats : ARTISANS_DEMO;

  // Vues : 2 à 4 artisans consultent la demande.
  const nbVues = Math.min(pool.length, 2 + (Math.abs(hash(e.numero)) % 3));
  const dejaVus = new Set(e.vues.map((v) => v.artisanNom));
  for (const a of pool.slice(0, nbVues)) {
    if (dejaVus.has(a.nom)) continue;
    e.vues.push({
      id: newId("vue"),
      artisanNom: a.nom,
      metier: a.metier,
      ville: a.ville,
      vueLe: nowIso(),
    });
  }
  ecrire(list);
  return e;
}

/**
 * Simule la réception d'une proposition chiffrée d'un artisan ayant consulté la
 * demande (démo : montant proche du devis plateforme ±15 %). Utilisable depuis
 * l'UID pour « recevoir » une proposition et illustrer le suivi.
 */
export function simulerProposition(id: string): EstimationPartenaire | null {
  const list = lire();
  const e = list.find((x) => x.id === id);
  if (!e) return null;

  // Priorité aux artisans ayant déjà consulté la demande et pas encore répondu.
  const vue = e.vues.find((v) => !e.propositions.some((p) => p.artisanNom === v.artisanNom));
  const fallback = ARTISANS_DEMO[Math.abs(hash(e.numero + e.propositions.length)) % ARTISANS_DEMO.length];
  const artisan = vue
    ? { nom: vue.artisanNom, metier: vue.metier, ville: vue.ville }
    : { nom: fallback.nom, metier: fallback.metier, ville: fallback.ville };

  const variation = 0.85 + (Math.abs(hash(e.numero + artisan.nom)) % 30) / 100; // 0,85–1,15
  const montant = round2(e.totalTtc * variation);

  e.propositions.push({
    id: newId("prop"),
    artisanNom: artisan.nom,
    metier: artisan.metier,
    ville: artisan.ville,
    montantTtc: montant,
    delaiJours: e.joursEstimes + (Math.abs(hash(artisan.metier)) % 10),
    recuLe: nowIso(),
    statut: "recue",
    notation: 4 + (Math.abs(hash(artisan.ville)) % 2 ? 0.5 : 0),
  });
  if (e.statut === "diffusee") e.statut = "propositions";
  ecrire(list);
  return e;
}

/**
 * Retenir / écarter une proposition. Retenir engage le devis : crée le suivi
 * avec l'artisan et amorce le fil d'échange.
 */
export function statuerProposition(
  estimationId: string,
  propositionId: string,
  statut: PropositionArtisan["statut"]
): EstimationPartenaire | null {
  const list = lire();
  const e = list.find((x) => x.id === estimationId);
  if (!e) return null;
  e.propositions = e.propositions.map((p) => (p.id === propositionId ? { ...p, statut } : p));

  if (statut === "retenue") {
    const p = e.propositions.find((x) => x.id === propositionId);
    if (p) {
      e.statut = "cloturee";
      e.suivi = {
        artisanNom: p.artisanNom,
        metier: p.metier,
        ville: p.ville,
        montantTtc: p.montantTtc,
        statut: "accepte",
        historique: [{ statut: "propose", le: p.recuLe }, { statut: "accepte", le: nowIso(), note: "Proposition retenue par le partenaire." }],
        majLe: nowIso(),
      };
      // Message système d'ouverture du fil (cloisonné à l'artisan retenu).
      e.messages.push({
        id: newId("msg"),
        auteur: "partenaire",
        auteurNom: "Vous",
        artisanNom: p.artisanNom,
        texte: `Bonjour ${p.artisanNom}, nous retenons votre proposition (${round2(p.montantTtc)} € TTC). Pouvez-vous nous transmettre le devis détaillé ?`,
        pieces: [],
        envoyeLe: nowIso(),
        lu: true,
      });
    }
  }
  ecrire(list);
  return e;
}

/* ----------------------------- Suivi du devis ------------------------------ */

const ORDRE_SUIVI: StatutSuivi[] = ["propose", "devis_envoye", "accepte", "en_cours", "termine"];

/** Change le statut de suivi du devis engagé (avec historique). */
export function changerStatutSuivi(
  estimationId: string,
  statut: StatutSuivi,
  note?: string
): EstimationPartenaire | null {
  const list = lire();
  const e = list.find((x) => x.id === estimationId);
  if (!e || !e.suivi) return null;
  e.suivi.statut = statut;
  e.suivi.majLe = nowIso();
  e.suivi.historique.push({ statut, le: nowIso(), note });
  ecrire(list);
  return e;
}

export const SUIVI_LABEL: Record<StatutSuivi, string> = {
  propose: "Proposition retenue",
  devis_envoye: "Devis envoyé",
  accepte: "Accepté",
  en_cours: "Travaux en cours",
  termine: "Terminé",
  annule: "Annulé",
};

/** Prochaine étape logique du suivi (null si terminé/annulé). */
export function prochaineEtapeSuivi(statut: StatutSuivi): StatutSuivi | null {
  if (statut === "annule" || statut === "termine") return null;
  const i = ORDRE_SUIVI.indexOf(statut);
  return i >= 0 && i < ORDRE_SUIVI.length - 1 ? ORDRE_SUIVI[i + 1] : null;
}

/* --------------------------- Échanges (messagerie) -------------------------- */
/*
 * Les fils sont CLOISONNÉS par artisan : chaque message porte `artisanNom`.
 * Le partenaire choisit avec quel artisan il échange ; un artisan ne voit que
 * son propre fil (aucune fuite d'une conversation à l'autre).
 */

/** Artisans avec qui un fil existe (proposition reçue ou message échangé). */
export function conversationsEstimation(e: EstimationPartenaire): string[] {
  const noms = new Set<string>();
  for (const p of e.propositions) noms.add(p.artisanNom);
  for (const m of e.messages) noms.add(m.artisanNom);
  // L'artisan retenu en tête, puis ordre alphabétique.
  return [...noms].sort((a, b) => {
    if (a === e.suivi?.artisanNom) return -1;
    if (b === e.suivi?.artisanNom) return 1;
    return a.localeCompare(b);
  });
}

/** Messages du fil avec UN artisan précis. */
export function filArtisan(e: EstimationPartenaire, artisanNom: string): MessageEchange[] {
  return e.messages.filter((m) => m.artisanNom === artisanNom);
}

/** Non-lus (côté partenaire) par artisan. */
export function nonLusParArtisan(e: EstimationPartenaire, artisanNom: string): number {
  return e.messages.filter((m) => m.artisanNom === artisanNom && m.auteur === "artisan" && !m.lu).length;
}

/** Envoie un message du partenaire vers UN artisan (fil cloisonné). */
export function envoyerMessage(
  estimationId: string,
  artisanNom: string,
  texte: string,
  pieces: PieceJointe[] = []
): EstimationPartenaire | null {
  const list = lire();
  const e = list.find((x) => x.id === estimationId);
  if (!e || !artisanNom) return null;
  if (!texte.trim() && pieces.length === 0) return e;
  e.messages.push({
    id: newId("msg"),
    auteur: "partenaire",
    auteurNom: "Vous",
    artisanNom,
    texte: texte.trim(),
    pieces,
    envoyeLe: nowIso(),
    lu: true,
  });
  ecrire(list);
  return e;
}

/** Marque comme lus les messages artisan d'UN fil (ou de tous si non précisé). */
export function marquerMessagesLus(estimationId: string, artisanNom?: string): EstimationPartenaire | null {
  const list = lire();
  const e = list.find((x) => x.id === estimationId);
  if (!e) return null;
  e.messages = e.messages.map((m) =>
    m.auteur === "artisan" && (!artisanNom || m.artisanNom === artisanNom) ? { ...m, lu: true } : m
  );
  ecrire(list);
  return e;
}

const REPONSES_ARTISAN = [
  "Bien reçu, je vous envoie le devis détaillé aujourd'hui.",
  "Merci pour votre retour. Je peux démarrer la semaine prochaine.",
  "Je vous joins le planning d'intervention.",
  "C'est noté, je passe faire un métré de vérification.",
  "Parfait, je vous transmets l'attestation d'assurance décennale.",
];

/**
 * Simule une réponse de l'artisan (démo) — texte + pièce jointe occasionnelle.
 * Cloisonné : la réponse arrive dans le fil de l'artisan concerné (`artisanNom`
 * fourni, sinon l'artisan retenu ou la 1re proposition).
 */
export function simulerReponseArtisan(estimationId: string, artisanNom?: string, texte?: string): EstimationPartenaire | null {
  const list = lire();
  const e = list.find((x) => x.id === estimationId);
  if (!e) return null;
  const nom = artisanNom ?? e.suivi?.artisanNom ?? e.propositions[0]?.artisanNom ?? "L'artisan";
  const idx = Math.abs(hash(e.numero + e.messages.length)) % REPONSES_ARTISAN.length;
  const auto = REPONSES_ARTISAN[idx];
  const joindreDevis = /devis/i.test(auto);
  e.messages.push({
    id: newId("msg"),
    auteur: "artisan",
    auteurNom: nom,
    artisanNom: nom,
    texte: texte?.trim() || auto,
    pieces: joindreDevis
      ? [{ id: newId("pj"), nom: `Devis ${nom}.pdf`, type: "devis", taille: "148 Ko" }]
      : /planning|assurance/i.test(auto)
        ? [{ id: newId("pj"), nom: /assurance/i.test(auto) ? "Attestation décennale.pdf" : "Planning chantier.pdf", type: "document", taille: "92 Ko" }]
        : [],
    envoyeLe: nowIso(),
    lu: false,
  });
  // Si l'artisan RETENU envoie son devis, faire avancer le suivi.
  if (joindreDevis && e.suivi && e.suivi.artisanNom === nom && e.suivi.statut === "propose") {
    e.suivi.statut = "devis_envoye";
    e.suivi.majLe = nowIso();
    e.suivi.historique.push({ statut: "devis_envoye", le: nowIso(), note: "Devis reçu de l'artisan." });
  }
  ecrire(list);
  return e;
}

/* ---------------- Passerelle côté ARTISAN (mise en relation réelle) ---------------- */
/*
 * En production, l'artisan lit `request_quotes` (RLS métier + zone) et écrit
 * dans `estimate_views` / `artisan_proposals` / `estimate_messages` ; le
 * partenaire relit ces tables. En démo, les deux espaces partagent le même
 * localStorage : ces fonctions écrivent directement sur l'estimation ciblée
 * (par numéro de devis) pour matérialiser l'échange bidirectionnel.
 */

/** Identité de l'artisan qui répond (une réponse par artisan). */
export interface ArtisanIdentite {
  nom: string;
  metier: string;
  ville: string;
}

/** Demandes visibles par les artisans (diffusées par les partenaires). */
export function estimationsDiffusees(): EstimationPartenaire[] {
  amorcerDemo();
  return lire()
    .filter((e) => e.statut !== "brouillon")
    .sort((a, b) => b.creeLe.localeCompare(a.creeLe));
}

function trouverParNumero(list: EstimationPartenaire[], numero: string) {
  return list.find((e) => e.numero === numero);
}

/** L'artisan consulte une demande → enregistre une vue (dédupliquée). */
export function enregistrerVueArtisan(numero: string, a: ArtisanIdentite): EstimationPartenaire | null {
  const list = lire();
  const e = trouverParNumero(list, numero);
  if (!e) return null;
  if (!e.vues.some((v) => v.artisanNom === a.nom)) {
    e.vues.push({ id: newId("vue"), artisanNom: a.nom, metier: a.metier, ville: a.ville, vueLe: nowIso() });
    ecrire(list);
  }
  return e;
}

/** L'artisan envoie une proposition chiffrée → remonte côté partenaire. */
export function enregistrerPropositionArtisan(
  numero: string,
  a: ArtisanIdentite,
  p: { montantTtc: number; delaiJours: number; note?: string }
): EstimationPartenaire | null {
  const list = lire();
  const e = trouverParNumero(list, numero);
  if (!e) return null;
  // Une vue implicite si l'artisan répond sans avoir « consulté ».
  if (!e.vues.some((v) => v.artisanNom === a.nom)) {
    e.vues.push({ id: newId("vue"), artisanNom: a.nom, metier: a.metier, ville: a.ville, vueLe: nowIso() });
  }
  const existante = e.propositions.find((x) => x.artisanNom === a.nom && x.statut === "recue");
  if (existante) {
    existante.montantTtc = round2(p.montantTtc);
    existante.delaiJours = p.delaiJours;
    existante.note = p.note;
    existante.recuLe = nowIso();
  } else {
    e.propositions.push({
      id: newId("prop"),
      artisanNom: a.nom,
      metier: a.metier,
      ville: a.ville,
      montantTtc: round2(p.montantTtc),
      delaiJours: p.delaiJours,
      note: p.note,
      recuLe: nowIso(),
      statut: "recue",
    });
  }
  if (e.statut === "diffusee") e.statut = "propositions";
  ecrire(list);
  return e;
}

/** L'artisan écrit dans le fil d'échange (message non lu côté partenaire). */
export function envoyerMessageArtisan(
  numero: string,
  artisanNom: string,
  texte: string,
  pieces: PieceJointe[] = []
): EstimationPartenaire | null {
  const list = lire();
  const e = trouverParNumero(list, numero);
  if (!e) return null;
  if (!texte.trim() && pieces.length === 0) return e;
  e.messages.push({
    id: newId("msg"),
    auteur: "artisan",
    auteurNom: artisanNom,
    artisanNom,
    texte: texte.trim(),
    pieces,
    envoyeLe: nowIso(),
    lu: false,
  });
  ecrire(list);
  return e;
}

/** Réponse de l'artisan à une demande, du point de vue de CET artisan (fil cloisonné). */
export function reponseArtisan(e: EstimationPartenaire, nom: string) {
  const fil = e.messages.filter((m) => m.artisanNom === nom);
  return {
    vue: e.vues.some((v) => v.artisanNom === nom),
    proposition: e.propositions.find((p) => p.artisanNom === nom) ?? null,
    messages: fil.length,
    /** Messages du partenaire non encore lus par l'artisan (à venir : flag `luArtisan`). */
    duPartenaire: fil.filter((m) => m.auteur === "partenaire").length,
  };
}

/* ------------------------ Espace CLIENT (suivi + finances) ------------------------ */

/** Estimations rattachées à un compte client (par email). */
export function estimationsDuClient(email: string): EstimationPartenaire[] {
  amorcerDemo();
  const e = email.trim().toLowerCase();
  return lire()
    .filter((x) => (x.ownerEmail ?? "").toLowerCase() === e)
    .sort((a, b) => b.creeLe.localeCompare(a.creeLe));
}

/**
 * Estimations d'un PARTENAIRE (par email propriétaire). Cloisonnement :
 * un partenaire ne voit que ses propres estimations, jamais celles d'un
 * client ou d'un autre partenaire.
 */
export function estimationsDuPartenaire(email: string): EstimationPartenaire[] {
  amorcerDemo();
  const e = email.trim().toLowerCase();
  return lire()
    .filter((x) => (x.ownerEmail ?? "").toLowerCase() === e)
    .sort((a, b) => b.creeLe.localeCompare(a.creeLe));
}

/** Vérifie qu'une estimation appartient bien à cet email (garde d'accès détail). */
export function estimationAppartientA(est: EstimationPartenaire | null, email: string): boolean {
  return !!est && (est.ownerEmail ?? "").toLowerCase() === email.trim().toLowerCase();
}

/** Synthèse financière d'un chantier (factures − avoirs, payé, reste). */
export function financierChantier(est: EstimationPartenaire): FinancierChantier {
  const factures = est.facturation.factures;
  const factureTtc = round2(factures.reduce((s, f) => s + f.montantTtc, 0));
  const avoirsTtc = round2(est.facturation.avoirs.reduce((s, a) => s + a.montantTtc, 0));
  const payeTtc = round2(factures.filter((f) => f.statut === "payee").reduce((s, f) => s + f.montantTtc, 0));
  const dues = factures
    .filter((f) => f.statut !== "payee")
    .sort((a, b) => a.echeance.localeCompare(b.echeance));
  return {
    montantChantierTtc: est.suivi?.montantTtc ?? est.totalTtc,
    factureTtc,
    avoirsTtc,
    payeTtc,
    resteTtc: round2(factureTtc - avoirsTtc - payeTtc),
    prochaineEcheance: dues[0] ?? null,
  };
}

/**
 * Paiement en ligne (DÉMO) : marque la facture payée et enregistre le mode.
 * Aucune transaction réelle — production : intégration Stripe / PSP.
 */
export function payerFactureEnLigne(
  estimationId: string,
  factureId: string,
  mode: ModePaiementClient = "cb"
): EstimationPartenaire | null {
  const list = lire();
  const e = list.find((x) => x.id === estimationId);
  if (!e) return null;
  e.facturation.factures = e.facturation.factures.map((f) =>
    f.id === factureId && f.statut !== "payee" ? { ...f, statut: "payee", paiement: { le: nowIso(), mode } } : f
  );
  ecrire(list);
  return e;
}

export const FACTURE_TYPE_LABEL: Record<TypeFactureClient, string> = {
  acompte: "Acompte",
  situation: "Situation",
  solde: "Solde",
};

/* ---------------------------------- Stats ---------------------------------- */

export function statsPartenaire(list: EstimationPartenaire[]): StatsPartenaire {
  const diffusees = list.filter((e) => e.statut !== "brouillon");
  const propositions = list.flatMap((e) => e.propositions);
  const avecReponse = diffusees.filter((e) => e.propositions.length > 0);
  const suivis = list.map((e) => e.suivi).filter(Boolean) as SuiviDevis[];
  return {
    total: list.length,
    diffusees: diffusees.length,
    valeurTotaleTtc: round2(list.reduce((s, e) => s + e.totalTtc, 0)),
    vuesCumulees: list.reduce((s, e) => s + e.vues.length, 0),
    propositionsRecues: propositions.length,
    tauxReponse: diffusees.length ? Math.round((avecReponse.length / diffusees.length) * 100) : 0,
    propositionMoyenneTtc: propositions.length
      ? round2(propositions.reduce((s, p) => s + p.montantTtc, 0) / propositions.length)
      : 0,
    devisEnCours: suivis.filter((s) => ["devis_envoye", "accepte", "en_cours"].includes(s.statut)).length,
    chantiersTermines: suivis.filter((s) => s.statut === "termine").length,
    messagesNonLus: list.reduce((s, e) => s + e.messages.filter((m) => m.auteur === "artisan" && !m.lu).length, 0),
  };
}

export const STATUT_LABEL: Record<StatutEstimation, string> = {
  brouillon: "Brouillon",
  diffusee: "Diffusée",
  propositions: "Propositions reçues",
  cloturee: "Clôturée",
};

export const METIER_LABEL = metierLabel;

/* --------------------------------- Démo ----------------------------------- */

/** Petit hash stable (FNV-1a) pour des tirages déterministes en démo. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h | 0;
}

const daysAgo = (d: number) => new Date(Date.now() - d * 86400000).toISOString();
const inDays = (d: number) => new Date(Date.now() + d * 86400000).toISOString();

/**
 * Amorce des estimations de démonstration (agence immobilière, architecte,
 * gestionnaire locatif) illustrant tout le cycle : diffusion → propositions →
 * suivi du devis → échanges avec l'artisan. Re-seed versionné : bumper
 * SEED_VERSION met à jour la démo SANS écraser les vraies estimations.
 */
function amorcerDemo() {
  if (typeof window === "undefined") return;
  if (localStorage.getItem(SEED_FLAG) === SEED_VERSION) return;
  const reels = lire().filter((e) => !e.demo);
  ecrire([...seedDemo(), ...reels]);
  localStorage.setItem(SEED_FLAG, SEED_VERSION);
}

function seedDemo(): EstimationPartenaire[] {
  return [
    {
      id: "est-demo-1",
      numero: "EST-2026-0148",
      nomProjet: "Rénovation appartement locatif — rue Serpenoise",
      client: null,
      clientNom: "Agence Immo Metz Centre",
      ville: "Metz",
      metiers: ["peinture", "revetement sols murs", "plomberie"],
      nbLignes: 18,
      totalHt: 9420.5,
      totalTtc: 10362.55,
      joursEstimes: 9,
      creeLe: daysAgo(12),
      statut: "cloturee",
      ownerEmail: PARTENAIRE_DEMO_EMAIL,
      vues: [
        { id: "v1", artisanNom: "Rénov'Habitat 57", metier: "revetement_sols_murs", ville: "Metz", vueLe: daysAgo(11) },
        { id: "v2", artisanNom: "Atelier Peinture Moselle", metier: "peinture", ville: "Woippy", vueLe: daysAgo(11) },
        { id: "v3", artisanNom: "SARL Plomberie Lorraine", metier: "plomberie", ville: "Montigny-lès-Metz", vueLe: daysAgo(10) },
        { id: "v4", artisanNom: "Multi-Travaux Est", metier: "revetement_sols_murs", ville: "Amnéville", vueLe: daysAgo(9) },
      ],
      propositions: [
        { id: "p1", artisanNom: "Rénov'Habitat 57", metier: "revetement_sols_murs", ville: "Metz", montantTtc: 10180, delaiJours: 10, recuLe: daysAgo(9), statut: "retenue", note: "Intervention possible sous 3 semaines.", notation: 4.5 },
        { id: "p2", artisanNom: "Multi-Travaux Est", metier: "revetement_sols_murs", ville: "Amnéville", montantTtc: 11240, delaiJours: 8, recuLe: daysAgo(8), statut: "ecartee", note: "Fournitures haut de gamme incluses.", notation: 4 },
      ],
      suivi: {
        artisanNom: "Rénov'Habitat 57",
        metier: "revetement_sols_murs",
        ville: "Metz",
        montantTtc: 10180,
        statut: "en_cours",
        historique: [
          { statut: "propose", le: daysAgo(9) },
          { statut: "accepte", le: daysAgo(8), note: "Proposition retenue par le partenaire." },
          { statut: "devis_envoye", le: daysAgo(7), note: "Devis détaillé reçu de l'artisan." },
          { statut: "en_cours", le: daysAgo(3), note: "Chantier démarré." },
        ],
        majLe: daysAgo(3),
      },
      messages: [
        { id: "m1", auteur: "partenaire", auteurNom: "Vous", artisanNom: "Rénov'Habitat 57", texte: "Bonjour, nous retenons votre proposition. Pouvez-vous nous transmettre le devis détaillé et l'attestation d'assurance ?", pieces: [{ id: "pj1", nom: "Plan appartement.pdf", type: "plan", taille: "320 Ko" }], envoyeLe: daysAgo(8), lu: true },
        { id: "m2", auteur: "artisan", auteurNom: "Rénov'Habitat 57", artisanNom: "Rénov'Habitat 57", texte: "Bonjour, avec plaisir. Voici le devis détaillé et l'attestation décennale.", pieces: [{ id: "pj2", nom: "Devis Rénov'Habitat 57.pdf", type: "devis", taille: "148 Ko" }, { id: "pj3", nom: "Attestation décennale.pdf", type: "document", taille: "92 Ko" }], envoyeLe: daysAgo(7), lu: true },
        { id: "m3", auteur: "partenaire", auteurNom: "Vous", artisanNom: "Rénov'Habitat 57", texte: "Parfait, c'est validé côté client. Vous pouvez démarrer.", pieces: [], envoyeLe: daysAgo(4), lu: true },
        { id: "m4", auteur: "artisan", auteurNom: "Rénov'Habitat 57", artisanNom: "Rénov'Habitat 57", texte: "Chantier démarré ce matin. Je vous envoie des photos de l'avancement en fin de semaine.", pieces: [], envoyeLe: daysAgo(3), lu: false },
      ],
      facturation: { factures: [], avoirs: [] },
      demo: true,
    },
    {
      id: "est-demo-2",
      numero: "EST-2026-0151",
      nomProjet: "Maison client — extension & cuisine (avant-projet)",
      client: null,
      clientNom: "Atelier d'architecture Ludres",
      ville: "Nancy",
      metiers: ["electricite", "platrerie isolation", "peinture"],
      nbLignes: 24,
      totalHt: 17650,
      totalTtc: 19415,
      joursEstimes: 15,
      creeLe: daysAgo(2),
      statut: "propositions",
      ownerEmail: PARTENAIRE_DEMO_EMAIL,
      vues: [
        { id: "v5", artisanNom: "Élec Pro Services", metier: "electricite", ville: "Metz", vueLe: daysAgo(1) },
        { id: "v6", artisanNom: "Bâti Confort", metier: "platrerie_isolation", ville: "Thionville", vueLe: daysAgo(1) },
      ],
      propositions: [
        { id: "p3", artisanNom: "Élec Pro Services", metier: "electricite", ville: "Metz", montantTtc: 20100, delaiJours: 18, recuLe: daysAgo(1), statut: "recue", note: "Sous réserve d'un point technique sur le tableau.", notation: 4.5 },
        { id: "p3b", artisanNom: "Bâti Confort", metier: "platrerie_isolation", ville: "Thionville", montantTtc: 18850, delaiJours: 20, recuLe: daysAgo(1), statut: "recue", note: "Isolation renforcée comprise.", notation: 4 },
      ],
      suivi: null,
      // Deux conversations CLOISONNÉES : chaque artisan ne voit que la sienne.
      messages: [
        { id: "m5", auteur: "partenaire", auteurNom: "Vous", artisanNom: "Élec Pro Services", texte: "Bonjour, je vous joins les plans de l'extension. Pouvez-vous chiffrer la partie électrique ?", pieces: [{ id: "pj4", nom: "Plans extension.pdf", type: "plan", taille: "540 Ko" }], envoyeLe: daysAgo(1), lu: true },
        { id: "m6", auteur: "artisan", auteurNom: "Élec Pro Services", artisanNom: "Élec Pro Services", texte: "Bien reçu, je regarde ça et reviens vers vous rapidement.", pieces: [], envoyeLe: daysAgo(1), lu: false },
        { id: "m5b", auteur: "partenaire", auteurNom: "Vous", artisanNom: "Bâti Confort", texte: "Bonjour, pouvez-vous chiffrer la partie plâtrerie / isolation de l'extension ?", pieces: [{ id: "pj4b", nom: "Plans extension.pdf", type: "plan", taille: "540 Ko" }], envoyeLe: daysAgo(1), lu: true },
        { id: "m6b", auteur: "artisan", auteurNom: "Bâti Confort", artisanNom: "Bâti Confort", texte: "Bonjour, c'est noté. Je vous propose une isolation renforcée, voir ma proposition.", pieces: [], envoyeLe: daysAgo(1), lu: false },
      ],
      facturation: { factures: [], avoirs: [] },
      demo: true,
    },
    {
      id: "est-demo-3",
      numero: "EST-2026-0132",
      nomProjet: "Rafraîchissement studio — avant mise en location",
      client: null,
      clientNom: "Gestion Locative Moselle",
      ville: "Woippy",
      metiers: ["peinture", "revetement sols murs"],
      nbLignes: 11,
      totalHt: 4180,
      totalTtc: 4598,
      joursEstimes: 4,
      creeLe: daysAgo(30),
      statut: "cloturee",
      ownerEmail: PARTENAIRE_DEMO_EMAIL,
      vues: [
        { id: "v7", artisanNom: "Atelier Peinture Moselle", metier: "peinture", ville: "Woippy", vueLe: daysAgo(29) },
      ],
      propositions: [
        { id: "p4", artisanNom: "Atelier Peinture Moselle", metier: "peinture", ville: "Woippy", montantTtc: 4520, delaiJours: 5, recuLe: daysAgo(28), statut: "retenue", note: "Disponible immédiatement.", notation: 5 },
      ],
      suivi: {
        artisanNom: "Atelier Peinture Moselle",
        metier: "peinture",
        ville: "Woippy",
        montantTtc: 4520,
        statut: "termine",
        historique: [
          { statut: "propose", le: daysAgo(28) },
          { statut: "accepte", le: daysAgo(27) },
          { statut: "devis_envoye", le: daysAgo(26) },
          { statut: "en_cours", le: daysAgo(20) },
          { statut: "termine", le: daysAgo(14), note: "Chantier réceptionné, studio remis en location." },
        ],
        majLe: daysAgo(14),
      },
      messages: [
        { id: "m7", auteur: "partenaire", auteurNom: "Vous", artisanNom: "Atelier Peinture Moselle", texte: "Chantier terminé, merci ! Pouvez-vous m'envoyer la facture ?", pieces: [], envoyeLe: daysAgo(14), lu: true },
        { id: "m8", auteur: "artisan", auteurNom: "Atelier Peinture Moselle", artisanNom: "Atelier Peinture Moselle", texte: "Avec plaisir, voici la facture et quelques photos du studio fini.", pieces: [{ id: "pj5", nom: "Facture studio.pdf", type: "document", taille: "76 Ko" }, { id: "pj6", nom: "Photo studio fini.jpg", type: "photo", taille: "1,2 Mo" }], envoyeLe: daysAgo(14), lu: true },
      ],
      facturation: { factures: [], avoirs: [] },
      demo: true,
    },
    /* ---- Estimations rattachées au COMPTE CLIENT de démonstration (Marie Durand) ---- */
    {
      id: "est-client-1",
      numero: "EST-2026-0163",
      nomProjet: "Rénovation cuisine — appartement",
      client: null,
      clientNom: "Marie Durand",
      ville: "Metz",
      metiers: ["plomberie", "electricite", "peinture"],
      nbLignes: 16,
      totalHt: 12250,
      totalTtc: 13475,
      joursEstimes: 11,
      creeLe: daysAgo(20),
      statut: "cloturee",
      ownerEmail: CLIENT_DEMO_EMAIL,
      vues: [
        { id: "cv1", artisanNom: "Rénov'Habitat 57", metier: "plomberie", ville: "Metz", vueLe: daysAgo(19) },
        { id: "cv2", artisanNom: "Élec Pro Services", metier: "electricite", ville: "Metz", vueLe: daysAgo(19) },
      ],
      propositions: [
        { id: "cp1", artisanNom: "Rénov'Habitat 57", metier: "plomberie", ville: "Metz", montantTtc: 13200, delaiJours: 12, recuLe: daysAgo(18), statut: "retenue", note: "Cuisine clé en main.", notation: 4.5 },
      ],
      suivi: {
        artisanNom: "Rénov'Habitat 57",
        metier: "plomberie",
        ville: "Metz",
        montantTtc: 13200,
        statut: "en_cours",
        historique: [
          { statut: "propose", le: daysAgo(18) },
          { statut: "accepte", le: daysAgo(17) },
          { statut: "devis_envoye", le: daysAgo(16) },
          { statut: "en_cours", le: daysAgo(9), note: "Démolition et plomberie en cours." },
        ],
        majLe: daysAgo(9),
      },
      messages: [
        { id: "cm1", auteur: "artisan", auteurNom: "Rénov'Habitat 57", artisanNom: "Rénov'Habitat 57", texte: "Bonjour Mme Durand, nous commençons lundi. Voici le planning.", pieces: [{ id: "cpj1", nom: "Planning cuisine.pdf", type: "document", taille: "88 Ko" }], envoyeLe: daysAgo(10), lu: false },
      ],
      facturation: {
        factures: [
          { id: "f1", numero: "FAC-2026-0210", type: "acompte", libelle: "Acompte 30 % — démarrage", montantTtc: 3960, emiseLe: daysAgo(16), echeance: daysAgo(9), statut: "payee", paiement: { le: daysAgo(12), mode: "cb" } },
          { id: "f2", numero: "FAC-2026-0231", type: "situation", libelle: "Situation n°1 — 40 %", montantTtc: 5280, emiseLe: daysAgo(4), echeance: inDays(6), statut: "due" },
        ],
        avoirs: [],
      },
      demo: true,
    },
    {
      id: "est-client-2",
      numero: "EST-2026-0119",
      nomProjet: "Salle de bain — rez-de-chaussée",
      client: null,
      clientNom: "Marie Durand",
      ville: "Metz",
      metiers: ["plomberie", "revetement sols murs"],
      nbLignes: 13,
      totalHt: 6900,
      totalTtc: 7590,
      joursEstimes: 6,
      creeLe: daysAgo(60),
      statut: "cloturee",
      ownerEmail: CLIENT_DEMO_EMAIL,
      vues: [
        { id: "cv3", artisanNom: "SARL Plomberie Lorraine", metier: "plomberie", ville: "Montigny-lès-Metz", vueLe: daysAgo(59) },
      ],
      propositions: [
        { id: "cp2", artisanNom: "SARL Plomberie Lorraine", metier: "plomberie", ville: "Montigny-lès-Metz", montantTtc: 7480, delaiJours: 6, recuLe: daysAgo(58), statut: "retenue", note: "Douche à l'italienne comprise.", notation: 5 },
      ],
      suivi: {
        artisanNom: "SARL Plomberie Lorraine",
        metier: "plomberie",
        ville: "Montigny-lès-Metz",
        montantTtc: 7480,
        statut: "termine",
        historique: [
          { statut: "propose", le: daysAgo(58) },
          { statut: "accepte", le: daysAgo(57) },
          { statut: "en_cours", le: daysAgo(50) },
          { statut: "termine", le: daysAgo(44), note: "Salle de bain réceptionnée." },
        ],
        majLe: daysAgo(44),
      },
      messages: [],
      facturation: {
        factures: [
          { id: "f3", numero: "FAC-2026-0088", type: "acompte", libelle: "Acompte 40 %", montantTtc: 2992, emiseLe: daysAgo(56), echeance: daysAgo(50), statut: "payee", paiement: { le: daysAgo(55), mode: "virement" } },
          { id: "f4", numero: "FAC-2026-0140", type: "solde", libelle: "Solde après réception", montantTtc: 4488, emiseLe: daysAgo(44), echeance: daysAgo(30), statut: "payee", paiement: { le: daysAgo(40), mode: "cb" } },
        ],
        avoirs: [
          { id: "av1", numero: "AV-2026-0007", libelle: "Geste commercial — retard de livraison faïence", montantTtc: 90, emisLe: daysAgo(38) },
        ],
      },
      demo: true,
    },
  ];
}
