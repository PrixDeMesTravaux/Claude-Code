"use client";

/**
 * Consultation d'un document SANS entrer dans l'éditeur : rendu final
 * (modèle + charte de l'artisan), impression/PDF, envoi e-mail.
 */
import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Download, Pencil, Send } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SendEmailDialog } from "@/components/artisan/send-email-dialog";
import { DevisArtisanDocument } from "@/documents/devis-artisan-document";
import { calculerTotaux } from "@/calculateur/artisan";
import { getDocument, libelleKind } from "@/services/documents-artisan";
import { loadArtisanSettings, type ArtisanSettings } from "@/services/artisan-settings";
import { formatEur } from "@/lib/utils";
import type { DevisArtisan } from "@/types/artisan";

function ConsulterInner() {
  const params = useSearchParams();
  const [doc, setDoc] = useState<DevisArtisan | null>(null);
  const [settings, setSettings] = useState<ArtisanSettings | null>(null);
  const [showEmail, setShowEmail] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const id = params.get("doc");
    setDoc(id ? getDocument(id) : null);
    setSettings(loadArtisanSettings());
    setLoaded(true);
  }, [params]);

  const totaux = useMemo(
    () => (doc ? calculerTotaux(doc.lignes, doc.remise, doc.type_remise) : null),
    [doc]
  );

  if (!loaded) return null;
  if (!doc || !totaux || !settings) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <p className="text-lg font-semibold text-slate-900">Document introuvable</p>
        <Link href="/espace-artisan/devis" className="mt-4 inline-block">
          <Button variant="outline">Mes devis</Button>
        </Link>
      </div>
    );
  }

  const kind = doc.kind ?? "devis";

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link
          href={kind === "facture" || kind === "avoir" ? "/espace-artisan/factures" : "/espace-artisan/devis"}
          className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-700"
        >
          <ArrowLeft className="h-4 w-4" /> Retour à la liste
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="neutral">{libelleKind(kind)} · {doc.statut}</Badge>
          <Button variant="outline" size="sm" onClick={() => setShowEmail(true)}>
            <Send className="h-4 w-4" /> Envoyer
          </Button>
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Download className="h-4 w-4" /> PDF
          </Button>
          <Link href={`/espace-artisan/editeur?doc=${doc.id}`}>
            <Button size="sm"><Pencil className="h-4 w-4" /> Modifier</Button>
          </Link>
        </div>
      </div>

      <div className="mt-4">
        <DevisArtisanDocument devis={doc} totaux={totaux} settings={settings} />
      </div>

      <SendEmailDialog
        open={showEmail}
        onClose={() => setShowEmail(false)}
        defaultTo={doc.client?.email ?? ""}
        defaultSubject={`${libelleKind(kind)} ${doc.numero} — ${doc.titre_projet}`}
        defaultBody={`Bonjour,\n\nVeuillez trouver ci-joint notre ${libelleKind(kind).toLowerCase()} ${doc.numero}${doc.masquer_prix ? "" : ` (${formatEur(totaux.totalTTC)} TTC)`}.\n\nCordialement,\n${settings.entreprise.nom}`}
      />
    </div>
  );
}

export default function ConsulterPage() {
  return (
    <Suspense>
      <ConsulterInner />
    </Suspense>
  );
}
