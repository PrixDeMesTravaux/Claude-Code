"use client";

/**
 * Fichier clients de l'artisan — coordonnées obligatoires reprises sur les
 * devis, factures, avoirs et bordereaux.
 */
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ClientsManager } from "@/components/artisan/clients-manager";

export default function ClientsArtisanPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Link href="/espace-artisan" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-700">
        <ArrowLeft className="h-4 w-4" /> Espace artisan
      </Link>
      <h1 className="mt-3 text-2xl font-bold text-slate-900">Mes clients</h1>
      <p className="text-sm text-slate-600">
        Les coordonnées clients sont obligatoires sur tous les documents générés.
      </p>
      <div className="mt-6">
        <ClientsManager role="artisan" />
      </div>
    </div>
  );
}
