"use client";

/**
 * Page de restitution du devis instantané :
 *  - devis client au nom de la plateforme (imprimable / export PDF)
 *  - document interne de validation (aperçu démo — côté production il est
 *    réservé aux artisans et à l'admin via RLS)
 *  - diffusion de la demande aux artisans.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { Download, Eye, EyeOff, RefreshCw, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DevisPlateforme } from "@/documents/devis-plateforme";
import { DocumentInterne } from "@/documents/document-interne";
import { QUOTE_KEY } from "@/hooks/use-estimation";
import { diffuserEstimation, enregistrerEstimation } from "@/services/partenaire";
import type { Quote, ValidationDoc } from "@/types";

const DEMANDES_KEY = "pmt-demandes";

export default function DevisPage() {
  const [result, setResult] = useState<{ quote: Quote; validationDoc: ValidationDoc } | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [showInternal, setShowInternal] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(QUOTE_KEY);
      if (raw) setResult(JSON.parse(raw));
    } catch {
      // résultat illisible
    }
    setLoaded(true);
  }, []);

  const diffuse = () => {
    if (!result) return;
    // Démo locale : enregistre la demande pour l'espace artisan.
    // Production : insertion `requests` + matching artisans (métier, zone, statut).
    const existing = JSON.parse(localStorage.getItem(DEMANDES_KEY) ?? "[]");
    localStorage.setItem(
      DEMANDES_KEY,
      JSON.stringify([
        ...existing,
        { ...result, sentAt: new Date().toISOString(), status: "diffusee" },
      ])
    );
    // Portefeuille partenaire : marque l'estimation « diffusée » et simule les
    // premières consultations des artisans (suivi côté espace partenaire).
    try {
      const est = enregistrerEstimation({
        nomProjet: result.quote.project?.project_name || "Projet",
        quote: result.quote,
        validationDoc: result.validationDoc,
      });
      diffuserEstimation(est.id);
    } catch {
      // suivi partenaire non bloquant
    }
    setSent(true);
  };

  if (!loaded) return null;

  if (!result) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <p className="text-lg font-semibold text-slate-900">Aucun devis en cours</p>
        <p className="mt-2 text-sm text-slate-600">
          Commencez par décrire votre projet pour obtenir votre estimation instantanée.
        </p>
        <Link href="/estimation" className="mt-6 inline-block">
          <Button size="lg">Estimer mes travaux</Button>
        </Link>
      </div>
    );
  }

  const { quote, validationDoc } = result;

  return (
    <div className="bg-slate-50 py-8">
      <div className="mx-auto max-w-4xl px-4 sm:px-6">
        {/* Actions */}
        <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Votre devis est prêt</h1>
            <p className="text-sm text-slate-600">
              Émis au nom de PrixDeMesTravaux.fr — devis n° {quote.number}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => window.print()}>
              <Download className="h-4 w-4" /> Télécharger en PDF
            </Button>
            <Button variant="outline" onClick={() => setShowInternal(!showInternal)}>
              {showInternal ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              Document interne
            </Button>
            {sent ? (
              <Link href="/espace-artisan">
                <Button variant="secondary">Voir côté artisan (démo)</Button>
              </Link>
            ) : (
              <Button variant="accent" onClick={diffuse}>
                <Send className="h-4 w-4" /> Diffuser aux artisans
              </Button>
            )}
          </div>
        </div>

        {sent && (
          <Card className="no-print mb-6 border-emerald-200 bg-emerald-50">
            <CardContent className="p-4 text-sm text-emerald-900">
              <strong>Demande diffusée.</strong> Les artisans qualifiés de votre zone (métiers :{" "}
              {quote.groupsByMetier.map((g) => g.label).join(", ")}) vont recevoir votre projet
              pré-chiffré. Vous pourrez comparer leurs réponses et sélectionner jusqu'à 3 artisans —
              vos coordonnées ne sont débloquées qu'à ce moment-là.
            </CardContent>
          </Card>
        )}

        {/* Avertissements points manuels */}
        {quote.warnings.length > 0 && (
          <Card className="no-print mb-6 border-amber-200 bg-amber-50">
            <CardContent className="p-4 text-sm text-amber-900">
              <ul className="list-inside list-disc space-y-1">
                {quote.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}

        {showInternal ? (
          <DocumentInterne doc={validationDoc} />
        ) : (
          <DevisPlateforme quote={quote} />
        )}

        <div className="no-print mt-8 text-center">
          <Link href="/estimation" className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-brand-700">
            <RefreshCw className="h-4 w-4" /> Faire une nouvelle estimation
          </Link>
        </div>
      </div>
    </div>
  );
}
