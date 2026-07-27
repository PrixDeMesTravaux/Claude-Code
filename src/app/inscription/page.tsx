"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Building2, HardHat, Loader2, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { FieldError, Input, Label } from "@/components/ui/input";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import type { UserRole } from "@/types";

const ROLES: { value: UserRole; label: string; desc: string; icon: typeof User }[] = [
  { value: "client", label: "Client", desc: "J'ai un projet de travaux", icon: User },
  { value: "artisan", label: "Artisan", desc: "Je réalise des travaux", icon: HardHat },
  { value: "partenaire", label: "Partenaire", desc: "Agence, architecte, syndic…", icon: Building2 },
];

function InscriptionForm() {
  const router = useRouter();
  const params = useSearchParams();
  const initialRole = (params.get("role") as UserRole) || "client";
  const [role, setRole] = useState<UserRole>(
    ROLES.some((r) => r.value === initialRole) ? initialRole : "client"
  );
  const [form, setForm] = useState({ email: "", password: "", firstName: "", lastName: "" });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isSupabaseConfigured()) {
      router.push(role === "artisan" ? "/espace-artisan" : role === "partenaire" ? "/espace-partenaire" : "/espace-client");
      return;
    }
    setLoading(true);
    const supabase = createClient()!;
    const { data, error } = await supabase.auth.signUp({
      email: form.email,
      password: form.password,
      options: { data: { role, first_name: form.firstName, last_name: form.lastName } },
    });
    if (error || !data.user) {
      setLoading(false);
      setError(error?.message ?? "Inscription impossible.");
      return;
    }
    // Création du profil applicatif (RLS : insert sur son propre id)
    await supabase.from("profiles").insert({
      id: data.user.id,
      role,
      email: form.email,
      first_name: form.firstName,
      last_name: form.lastName,
    });
    setLoading(false);
    router.push(role === "artisan" ? "/espace-artisan" : role === "partenaire" ? "/espace-partenaire" : "/espace-client");
    router.refresh();
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <h1 className="text-center text-2xl font-bold text-slate-900">Créer un compte</h1>
      <Card className="mt-8">
        <CardContent className="p-6">
          <div className="mb-5 grid grid-cols-3 gap-2">
            {ROLES.map((r) => (
              <button
                key={r.value}
                type="button"
                onClick={() => setRole(r.value)}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-xl border p-3 text-center text-xs",
                  role === r.value
                    ? "border-brand-700 bg-brand-50 ring-1 ring-brand-700"
                    : "border-slate-200 hover:border-brand-300"
                )}
              >
                <r.icon className="h-5 w-5 text-brand-700" />
                <span className="font-semibold text-slate-800">{r.label}</span>
                <span className="text-slate-500">{r.desc}</span>
              </button>
            ))}
          </div>
          <form onSubmit={submit} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Prénom</Label>
                <Input value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
              </div>
              <div>
                <Label>Nom</Label>
                <Input value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} />
              </div>
            </div>
            <div>
              <Label>Email</Label>
              <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required={isSupabaseConfigured()} />
            </div>
            <div>
              <Label>Mot de passe</Label>
              <Input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required={isSupabaseConfigured()} minLength={8} />
            </div>
            <FieldError>{error}</FieldError>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading && <Loader2 className="h-4 w-4 animate-spin" />} Créer mon compte
            </Button>
          </form>
          <p className="mt-4 text-center text-sm text-slate-500">
            Déjà inscrit ?{" "}
            <Link href="/connexion" className="font-medium text-brand-700 hover:underline">
              Se connecter
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

export default function InscriptionPage() {
  return (
    <Suspense>
      <InscriptionForm />
    </Suspense>
  );
}
