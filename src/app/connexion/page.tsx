"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { AuthForm } from "@/components/auth/auth-form";
import { espacePourType } from "@/services/auth-client";

function ConnexionForm() {
  const next = useSearchParams().get("next");

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <h1 className="text-center text-2xl font-bold text-slate-900">Connexion</h1>
      <p className="mt-1 text-center text-sm text-slate-500">
        Client, artisan ou partenaire — accédez à votre espace en quelques secondes.
      </p>

      <Card className="mt-6">
        <CardContent className="p-6">
          <AuthForm
            onAuthenticated={(c) => {
              // Un utilisateur ne peut atteindre via `next` qu'un espace de SON type.
              const dest = c ? espacePourType(c.type) : "/";
              const cible = next && next.startsWith(dest) ? next : dest;
              // Navigation dure : garantit le rechargement de la session côté serveur (proxy).
              window.location.assign(cible);
            }}
          />
          <div className="mt-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-500">
            <p className="font-medium text-slate-600">Comptes de démonstration (mot de passe : demo1234)</p>
            <p className="mt-1">Client : <strong>marie.durand@exemple.fr</strong></p>
            <p>Artisan : <strong>artisan@exemple.fr</strong></p>
            <p>Partenaire : <strong>partenaire@exemple.fr</strong></p>
          </div>
          <p className="mt-3 text-center text-sm text-slate-500">
            Pas encore de projet ?{" "}
            <Link href="/estimation" className="font-medium text-brand-700 hover:underline">Estimer mes travaux</Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

export default function ConnexionPage() {
  return (
    <Suspense>
      <ConnexionForm />
    </Suspense>
  );
}
