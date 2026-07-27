"use client";

/**
 * Authentification applicative (démo) — TROIS types de comptes, strictement
 * séparés : Client, Artisan, Partenaire.
 *  - inscription : l'utilisateur choisit son type ; le formulaire s'adapte ;
 *  - connexion : email + mot de passe (unique, quel que soit le type) ;
 *  - après connexion : redirection automatique vers l'espace du type.
 *
 * Mode démo : localStorage. Le mot de passe n'est PAS stocké en clair (hachage
 * léger non cryptographique, démonstration uniquement). Production : Supabase
 * Auth + colonne `role` sur `profiles`, RLS par utilisateur, et protection
 * serveur des routes (voir src/proxy.ts).
 */

import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

export { isSupabaseConfigured };

/** Les trois types de comptes de la plateforme (pas d'admin pour le moment). */
export type TypeCompte = "client" | "artisan" | "partenaire";

/** Fournisseurs d'identité sociale supportés (OAuth en production). */
export type FournisseurSocial = "google" | "microsoft" | "apple";

/** Types « professionnels » : le nom d'entreprise est requis à l'inscription. */
export const TYPES_PRO: TypeCompte[] = ["artisan", "partenaire"];
export const estTypePro = (t: TypeCompte) => TYPES_PRO.includes(t);

export interface CompteClient {
  id: string;
  email: string;
  prenom: string;
  nom: string;
  type: TypeCompte;
  /** Raison sociale (artisan / partenaire). */
  entreprise?: string;
  telephone?: string;
  creeLe: string;
}

const COMPTES_KEY = "pmt-comptes-client";
const SESSION_KEY = "pmt-session-client";
const SEED_KEY = "pmt-comptes-client-seed-v2";

const nowIso = () => new Date().toISOString();
const normEmail = (e: string) => e.trim().toLowerCase();

/** Hachage léger (FNV-1a) — DÉMO uniquement, pas de sécurité réelle. */
function hashDemo(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

interface CompteStocke extends CompteClient {
  /** Empreinte du mot de passe (démo). */
  mdp: string;
  /** Ancien champ (versions précédentes) — migré vers `type`. */
  profil?: string;
}

/** Migration : d'anciens comptes portaient `profil` (5 valeurs) au lieu de `type`. */
function typeDepuisProfil(profil?: string): TypeCompte {
  if (profil === "artisan") return "artisan";
  if (profil === "partenaire") return "partenaire";
  return "client"; // particulier / entreprise / collectivite → client
}

function normaliser(c: CompteStocke): CompteStocke {
  if (!c.type) return { ...c, type: typeDepuisProfil(c.profil) };
  return c;
}

function lire(): CompteStocke[] {
  try {
    return (JSON.parse(localStorage.getItem(COMPTES_KEY) ?? "[]") as CompteStocke[]).map(normaliser);
  } catch {
    return [];
  }
}
function ecrire(list: CompteStocke[]) {
  localStorage.setItem(COMPTES_KEY, JSON.stringify(list));
}

const sansMdp = (c: CompteStocke): CompteClient => {
  const { mdp: _m, profil: _p, ...pub } = c;
  void _m; void _p;
  return pub;
};

/* --------------------------------- Comptes --------------------------------- */

export interface InscriptionParams {
  email: string;
  prenom: string;
  nom: string;
  type: TypeCompte;
  motDePasse: string;
  telephone?: string;
  entreprise?: string;
}

export type AuthResult = { ok: true; compte: CompteClient } | { ok: false; error: string };

export function inscrire(p: InscriptionParams): AuthResult {
  amorcer();
  const email = normEmail(p.email);
  if (!email || !p.motDePasse) return { ok: false, error: "Email et mot de passe requis." };
  if (p.motDePasse.length < 6) return { ok: false, error: "Mot de passe : 6 caractères minimum." };
  if (estTypePro(p.type) && !p.entreprise?.trim()) {
    return { ok: false, error: "Le nom de l'entreprise est requis pour ce type de compte." };
  }
  const list = lire();
  if (list.some((c) => c.email === email)) return { ok: false, error: "Un compte existe déjà pour cet email." };
  const compte: CompteStocke = {
    id: `cli-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    email,
    prenom: p.prenom.trim(),
    nom: p.nom.trim(),
    type: p.type,
    telephone: p.telephone?.trim(),
    entreprise: p.entreprise?.trim(),
    creeLe: nowIso(),
    mdp: hashDemo(p.motDePasse),
  };
  ecrire([compte, ...list]);
  localStorage.setItem(SESSION_KEY, compte.email);
  return { ok: true, compte: sansMdp(compte) };
}

export function connecter(email: string, motDePasse: string): AuthResult {
  amorcer();
  const c = lire().find((x) => x.email === normEmail(email));
  if (!c || c.mdp !== hashDemo(motDePasse)) return { ok: false, error: "Email ou mot de passe incorrect." };
  localStorage.setItem(SESSION_KEY, c.email);
  return { ok: true, compte: sansMdp(c) };
}

export function deconnecter() {
  localStorage.removeItem(SESSION_KEY);
}

export function sessionCourante(): CompteClient | null {
  amorcer();
  const email = localStorage.getItem(SESSION_KEY);
  if (!email) return null;
  const c = lire().find((x) => x.email === email);
  return c ? sansMdp(c) : null;
}

export function getCompteParEmail(email: string): CompteClient | null {
  const c = lire().find((x) => x.email === normEmail(email));
  return c ? sansMdp(c) : null;
}

export const nomCompletCompte = (c: CompteClient | null) =>
  c ? [c.prenom, c.nom].filter(Boolean).join(" ") || c.entreprise || c.email : "";

export const TYPE_LABEL: Record<TypeCompte, string> = {
  client: "Client",
  artisan: "Artisan",
  partenaire: "Partenaire",
};

/** Espace de destination selon le type (redirection après connexion). */
export function espacePourType(type: TypeCompte): string {
  return { client: "/espace-client", artisan: "/espace-artisan", partenaire: "/espace-partenaire" }[type];
}

/* ----------------------------- Connexion sociale ----------------------------- */

export const FOURNISSEUR_LABEL: Record<FournisseurSocial, string> = {
  google: "Google",
  microsoft: "Microsoft",
  apple: "Apple",
};

/**
 * Connexion / inscription sociale (DÉMO).
 * Production : Supabase Auth `signInWithOAuth({ provider })` (redirection OAuth
 * réelle). En démo, aucun identifiant n'est saisi : on crée/ouvre un compte de
 * démonstration rattaché au fournisseur et au type choisi.
 */
export function connexionSocialeDemo(fournisseur: FournisseurSocial, type: TypeCompte = "client"): AuthResult {
  amorcer();
  const email = `${fournisseur}-${type}@demo-social.fr`;
  const list = lire();
  const existant = list.find((c) => c.email === email);
  if (existant) {
    localStorage.setItem(SESSION_KEY, existant.email);
    return { ok: true, compte: sansMdp(existant) };
  }
  const compte: CompteStocke = {
    id: `cli-${fournisseur}-${Date.now().toString(36)}`,
    email,
    prenom: "Compte",
    nom: FOURNISSEUR_LABEL[fournisseur],
    type,
    entreprise: estTypePro(type) ? `${FOURNISSEUR_LABEL[fournisseur]} (démo)` : undefined,
    creeLe: nowIso(),
    mdp: hashDemo(`${fournisseur}-social`),
  };
  ecrire([compte, ...list]);
  localStorage.setItem(SESSION_KEY, compte.email);
  return { ok: true, compte: sansMdp(compte) };
}

/* --------------------------------- Démo ------------------------------------ */

/** Comptes de démonstration (un par type) — mot de passe : demo1234. */
export const CLIENT_DEMO_EMAIL = "marie.durand@exemple.fr";
export const ARTISAN_DEMO_EMAIL = "artisan@exemple.fr";
export const PARTENAIRE_DEMO_EMAIL = "partenaire@exemple.fr";

export const COMPTES_DEMO: { email: string; motDePasse: string; type: TypeCompte }[] = [
  { email: CLIENT_DEMO_EMAIL, motDePasse: "demo1234", type: "client" },
  { email: ARTISAN_DEMO_EMAIL, motDePasse: "demo1234", type: "artisan" },
  { email: PARTENAIRE_DEMO_EMAIL, motDePasse: "demo1234", type: "partenaire" },
];

function amorcer() {
  if (typeof window === "undefined") return;
  if (localStorage.getItem(SEED_KEY)) return;
  const list = lire();
  const demo: CompteStocke[] = [
    { id: "cli-demo-marie", email: CLIENT_DEMO_EMAIL, prenom: "Marie", nom: "Durand", type: "client", telephone: "06 12 34 56 78", creeLe: nowIso(), mdp: hashDemo("demo1234") },
    { id: "art-demo", email: ARTISAN_DEMO_EMAIL, prenom: "Paul", nom: "Bernard", type: "artisan", entreprise: "Rénov'Habitat 57", telephone: "06 22 33 44 55", creeLe: nowIso(), mdp: hashDemo("demo1234") },
    { id: "par-demo", email: PARTENAIRE_DEMO_EMAIL, prenom: "Sophie", nom: "Lemaire", type: "partenaire", entreprise: "Agence Immo Metz Centre", telephone: "03 87 00 00 00", creeLe: nowIso(), mdp: hashDemo("demo1234") },
  ];
  const parEmail = new Map(list.map((c) => [c.email, c]));
  for (const d of demo) if (!parEmail.has(d.email)) parEmail.set(d.email, d);
  ecrire([...parEmail.values()]);
  localStorage.setItem(SEED_KEY, "1");
}

/* ============================================================================
 * API UNIFIÉE (async) — Supabase Auth si configuré, sinon démo localStorage.
 * Les composants passent par ces fonctions (via le AuthProvider) ; ils n'ont
 * pas à savoir quel backend est actif.
 * ========================================================================== */

const roleVersType = (role?: string): TypeCompte =>
  role === "artisan" || role === "partenaire" ? role : "client";

/** Mappe un utilisateur Supabase (profil + éventuelle entreprise) en CompteClient. */
/** Ref du projet Supabase déduite de l'URL (https://<ref>.supabase.co). */
function projetRef(): string {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").hostname.split(".")[0];
  } catch {
    return "";
  }
}

/**
 * Lit la session Supabase directement depuis le cookie (base64 → JSON → JWT),
 * SANS passer par supabase-js — dont getSession/getUser peuvent se bloquer dans
 * certains navigateurs embarqués. Purement local (aucune requête réseau). La
 * protection réelle des données reste assurée par la RLS + le proxy serveur.
 */
function decodeSessionSupabase(): CompteClient | null {
  if (typeof document === "undefined") return null;
  const name = `sb-${projetRef()}-auth-token`;
  const cookies = document.cookie.split(";").map((c) => c.trim());
  // Cookie unique ou fragmenté (.0, .1, …).
  let value = cookies.find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);
  if (!value) {
    const chunks: string[] = [];
    for (let i = 0; ; i++) {
      const part = cookies.find((c) => c.startsWith(`${name}.${i}=`));
      if (!part) break;
      chunks.push(part.slice(`${name}.${i}=`.length));
    }
    if (chunks.length) value = chunks.join("");
  }
  if (!value) return null;
  try {
    let v = decodeURIComponent(value);
    if (v.startsWith("base64-")) v = atob(v.slice(7));
    const parsed = JSON.parse(v);
    const accessToken: string = Array.isArray(parsed) ? parsed[0] : parsed.access_token;
    if (!accessToken) return null;
    const payload = JSON.parse(atob(accessToken.split(".")[1]));
    if (payload.exp && payload.exp * 1000 < Date.now()) return null; // expiré
    const meta = (payload.user_metadata ?? {}) as Record<string, string>;
    return {
      id: payload.sub,
      email: payload.email ?? meta.email ?? "",
      prenom: meta.first_name ?? "",
      nom: meta.last_name ?? "",
      type: roleVersType(meta.role),
      entreprise: meta.company || undefined,
      telephone: meta.phone || undefined,
      creeLe: nowIso(),
    };
  } catch {
    return null;
  }
}

/** Construit un CompteClient depuis un objet user Supabase (réponse d'auth). */
function compteDepuisUser(user: { id: string; email?: string; created_at?: string; user_metadata?: Record<string, unknown> }): CompteClient {
  const meta = (user.user_metadata ?? {}) as Record<string, string>;
  return {
    id: user.id,
    email: user.email ?? meta.email ?? "",
    prenom: meta.first_name ?? "",
    nom: meta.last_name ?? "",
    type: roleVersType(meta.role),
    entreprise: meta.company || undefined,
    telephone: meta.phone || undefined,
    creeLe: user.created_at ?? nowIso(),
  };
}

async function mapUtilisateurSupabase(): Promise<CompteClient | null> {
  return decodeSessionSupabase();
}

/** Compte courant (async) — Supabase ou démo. */
export async function currentAccount(): Promise<CompteClient | null> {
  if (isSupabaseConfigured()) return mapUtilisateurSupabase();
  return sessionCourante();
}

/** Connexion email + mot de passe (async) — Supabase ou démo. */
export async function signIn(email: string, motDePasse: string): Promise<AuthResult> {
  if (isSupabaseConfigured()) {
    const supabase = createClient()!;
    const { data, error } = await supabase.auth.signInWithPassword({ email: normEmail(email), password: motDePasse });
    if (error || !data.user) return { ok: false, error: "Email ou mot de passe incorrect." };
    return { ok: true, compte: compteDepuisUser(data.user) };
  }
  return connecter(email, motDePasse);
}

/** Inscription (async) — Supabase (profil créé par trigger) ou démo. */
export async function register(p: InscriptionParams): Promise<AuthResult> {
  if (isSupabaseConfigured()) {
    if (estTypePro(p.type) && !p.entreprise?.trim()) {
      return { ok: false, error: "Le nom de l'entreprise est requis pour ce type de compte." };
    }
    const supabase = createClient()!;
    const { data, error } = await supabase.auth.signUp({
      email: normEmail(p.email),
      password: p.motDePasse,
      options: {
        data: {
          role: p.type,
          first_name: p.prenom,
          last_name: p.nom,
          phone: p.telephone ?? "",
          company: p.entreprise ?? "",
        },
      },
    });
    if (error || !data.user) return { ok: false, error: error?.message ?? "Inscription impossible." };
    // Ligne métier (artisan/partenaire) — possible seulement si session active
    // (confirmation email désactivée). Sinon créée à la première connexion.
    if (estTypePro(p.type) && data.session) {
      const table = p.type === "artisan" ? "artisans" : "partners";
      await supabase.from(table).insert({ profile_id: data.user.id, company_name: p.entreprise });
    }
    const compte = compteDepuisUser(data.user);
    return { ok: true, compte, needsConfirmation: !data.session } as AuthResult & { needsConfirmation?: boolean };
  }
  return inscrire(p);
}

/** Connexion sociale (async) — OAuth Supabase (redirection) ou démo. */
export async function signInProvider(
  fournisseur: FournisseurSocial,
  type: TypeCompte = "client"
): Promise<{ redirect: true } | AuthResult> {
  if (isSupabaseConfigured()) {
    const supabase = createClient()!;
    const provider = fournisseur === "microsoft" ? "azure" : fournisseur;
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: typeof window !== "undefined" ? `${window.location.origin}${espacePourType(type)}` : undefined },
    });
    if (error) return { ok: false, error: "Connexion impossible avec ce fournisseur." };
    return { redirect: true };
  }
  return connexionSocialeDemo(fournisseur, type);
}

/** Déconnexion (async) — Supabase ou démo. */
export async function signOut(): Promise<void> {
  if (isSupabaseConfigured()) {
    // Efface les cookies de session localement (fiable même si supabase-js se
    // bloque), puis demande la révocation côté Supabase sans attendre.
    if (typeof document !== "undefined") {
      const base = `sb-${projetRef()}-auth-token`;
      for (const suffix of ["", ".0", ".1", ".2", ".3"]) {
        document.cookie = `${base}${suffix}=; Max-Age=0; path=/`;
      }
    }
    try {
      createClient()?.auth.signOut().catch(() => {});
    } catch { /* non bloquant */ }
    return;
  }
  deconnecter();
}

/** S'abonne aux changements de session Supabase (no-op en démo). */
export function onAuthChange(cb: () => void): () => void {
  if (!isSupabaseConfigured()) return () => {};
  const supabase = createClient();
  const { data } = supabase!.auth.onAuthStateChange(() => cb());
  return () => data.subscription.unsubscribe();
}
