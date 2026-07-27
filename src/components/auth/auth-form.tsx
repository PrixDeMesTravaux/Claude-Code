"use client";

/**
 * Formulaire d'authentification unifié — TROIS types de comptes.
 *  - inscription : choix explicite du type (Client / Artisan / Partenaire),
 *    le formulaire s'adapte (entreprise requise pour artisan / partenaire) ;
 *  - connexion : email + mot de passe (unique) ;
 *  - connexion sociale : Google / Microsoft / Apple.
 * La redirection après authentification est laissée à l'appelant
 * (voir espacePourType).
 *
 * Démo : services/auth-client (localStorage). Production : Supabase Auth.
 */
import { useState } from "react";
import { Building2, HardHat, Loader2, LogIn, UserPlus, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import {
  connecter, connexionSocialeDemo, estTypePro, FOURNISSEUR_LABEL, inscrire,
  type CompteClient, type FournisseurSocial, type TypeCompte,
} from "@/services/auth-client";

const FOURNISSEURS: FournisseurSocial[] = ["google", "microsoft", "apple"];

const TYPES: { value: TypeCompte; label: string; desc: string; icon: typeof UserRound }[] = [
  { value: "client", label: "Client", desc: "J'ai un projet de travaux", icon: UserRound },
  { value: "artisan", label: "Artisan", desc: "Je réalise des travaux", icon: HardHat },
  { value: "partenaire", label: "Partenaire", desc: "Agence, architecte, syndic…", icon: Building2 },
];

/** Pastille colorée par fournisseur (pas d'icône de marque dans lucide). */
const PASTILLE: Record<FournisseurSocial, string> = {
  google: "bg-white text-[#4285F4] ring-1 ring-slate-200",
  microsoft: "bg-white text-[#00A4EF] ring-1 ring-slate-200",
  apple: "bg-black text-white",
};

export function AuthForm({
  defaultType = "client",
  lockType = false,
  onAuthenticated,
}: {
  defaultType?: TypeCompte;
  /** Verrouille le type (contexte imposé) — masque le sélecteur. */
  lockType?: boolean;
  onAuthenticated: (c: CompteClient) => void;
}) {
  const [mode, setMode] = useState<"connexion" | "inscription">("connexion");
  const [type, setType] = useState<TypeCompte>(defaultType);
  const [email, setEmail] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [prenom, setPrenom] = useState("");
  const [nom, setNom] = useState("");
  const [entreprise, setEntreprise] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<FournisseurSocial | null>(null);

  const pro = estTypePro(type);

  const social = async (f: FournisseurSocial) => {
    setErr(null);
    if (isSupabaseConfigured()) {
      setBusy(f);
      const supabase = createClient()!;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: f === "microsoft" ? "azure" : f,
        options: { redirectTo: typeof window !== "undefined" ? `${window.location.origin}/espace-${type}` : undefined },
      });
      setBusy(null);
      if (error) setErr("Connexion impossible avec ce fournisseur.");
      return; // redirection OAuth prise en charge par Supabase
    }
    const res = connexionSocialeDemo(f, mode === "inscription" ? type : "client");
    if (res.ok) onAuthenticated(res.compte);
  };

  const valider = () => {
    setErr(null);
    const res =
      mode === "connexion"
        ? connecter(email, motDePasse)
        : inscrire({ email, motDePasse, prenom, nom, type, entreprise: pro ? entreprise : undefined });
    if (!res.ok) { setErr(res.error); return; }
    onAuthenticated(res.compte);
  };

  return (
    <div>
      {/* Connexion sociale */}
      <div className="space-y-2">
        {FOURNISSEURS.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => social(f)}
            disabled={busy === f}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <span className={`flex h-5 w-5 items-center justify-center rounded-full text-xs font-bold ${PASTILLE[f]}`}>
              {f === "apple" ? "" : FOURNISSEUR_LABEL[f][0]}
            </span>
            {busy === f ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Continuer avec {FOURNISSEUR_LABEL[f]}
          </button>
        ))}
      </div>

      <div className="my-4 flex items-center gap-3 text-xs text-slate-400">
        <span className="h-px flex-1 bg-slate-200" /> ou <span className="h-px flex-1 bg-slate-200" />
      </div>

      {/* Connexion / inscription */}
      <div className="mb-3 inline-flex w-full rounded-lg border border-slate-200 p-0.5 text-sm">
        <button type="button" className={`flex-1 rounded-md px-3 py-1.5 ${mode === "connexion" ? "bg-white font-medium text-brand-800 shadow-sm" : "text-slate-500"}`} onClick={() => setMode("connexion")}>Se connecter</button>
        <button type="button" className={`flex-1 rounded-md px-3 py-1.5 ${mode === "inscription" ? "bg-white font-medium text-brand-800 shadow-sm" : "text-slate-500"}`} onClick={() => setMode("inscription")}>Créer un compte</button>
      </div>

      <div className="space-y-3">
        {mode === "inscription" && (
          <>
            {!lockType && (
              <div>
                <Label>Type de compte</Label>
                <div className="mt-1 grid grid-cols-3 gap-2">
                  {TYPES.map((t) => (
                    <button
                      key={t.value}
                      type="button"
                      onClick={() => setType(t.value)}
                      className={cn(
                        "flex flex-col items-center gap-1 rounded-lg border p-2 text-center text-xs",
                        type === t.value ? "border-brand-600 bg-brand-50 text-brand-900 ring-1 ring-brand-600" : "border-slate-200 text-slate-600 hover:border-brand-300"
                      )}
                    >
                      <t.icon className="h-4 w-4" />
                      <span className="font-medium">{t.label}</span>
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-xs text-slate-400">{TYPES.find((t) => t.value === type)?.desc}</p>
              </div>
            )}
            {pro && (
              <div>
                <Label>Nom de l&apos;entreprise{type === "partenaire" ? " / organisation" : ""}</Label>
                <Input value={entreprise} onChange={(e) => setEntreprise(e.target.value)} placeholder={type === "partenaire" ? "Ex : Agence Immo Metz" : "Ex : Rénov'Habitat 57"} />
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <div><Label>Prénom</Label><Input value={prenom} onChange={(e) => setPrenom(e.target.value)} /></div>
              <div><Label>Nom</Label><Input value={nom} onChange={(e) => setNom(e.target.value)} /></div>
            </div>
          </>
        )}
        <div><Label>Email</Label><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div><Label>Mot de passe</Label><Input type="password" value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)} /></div>
        {err && <FieldError>{err}</FieldError>}
        <Button className="w-full" onClick={valider}>
          {mode === "connexion" ? <LogIn className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
          {mode === "connexion" ? "Se connecter" : `Créer mon compte ${TYPES.find((t) => t.value === type)?.label ?? ""}`}
        </Button>
      </div>
    </div>
  );
}
