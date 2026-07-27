"use client";

/**
 * Espace artisan — Phase 1 MVP.
 * Demandes reçues (pré-chiffrées), acceptation → brouillon de devis modifiable.
 * Mode démo : les demandes diffusées depuis /devis apparaissent ici (localStorage).
 * Production : table request_quotes filtrée par RLS (métier + zone + statut vérifié).
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { Building2, CalendarDays, FileText, FolderOpen, Inbox, LayoutDashboard, Library, Receipt, ScanLine, Settings, Users, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DemandesPartenaires } from "@/components/artisan/demandes-partenaires";
import { formatEur, formatQty } from "@/lib/utils";
import { devisDepuisDemande } from "@/services/devis-artisan";
import { sauvegarderDocument, sauvegarderValidationDoc } from "@/services/documents-artisan";
import { archiverDocument } from "@/services/documents";
import { journaliser } from "@/services/historique";
import type { Quote, ValidationDoc } from "@/types";

const DEMANDES_KEY = "pmt-demandes";

interface Demande {
  quote: Quote;
  validationDoc: ValidationDoc;
  sentAt: string;
  status: string;
}

export default function EspaceArtisanPage() {
  const [demandes, setDemandes] = useState<Demande[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      setDemandes(JSON.parse(localStorage.getItem(DEMANDES_KEY) ?? "[]"));
    } catch {
      // données locales corrompues
    }
    setLoaded(true);
  }, []);

  const accept = (d: Demande) => {
    // Le devis plateforme devient un brouillon recalculable dans l'éditeur :
    // pièces du projet importées, lignes avec contexte de calcul complet
    // (pièces concernées, surfaces, fourniture selon type_forfait).
    const devis = devisDepuisDemande(d.quote);
    sauvegarderDocument(devis);
    if (d.validationDoc) sauvegarderValidationDoc(devis.id, d.validationDoc);
    // Archivage automatique dans la GED + première entrée d'historique.
    archiverDocument({
      nom: `Devis ${devis.numero} — ${devis.titre_projet}`,
      type: "devis",
      statut: "genere",
      client: devis.client_nom ?? "",
      chantier: devis.titre_projet,
      reference: devis.numero,
    });
    journaliser(devis.id, {
      action: "creation",
      detail: `Brouillon créé depuis le devis plateforme ${d.quote.number} (${formatEur(d.quote.totals.totalTtc)} TTC)`,
    });
    window.location.href = `/espace-artisan/editeur?doc=${devis.id}`;
  };

  const refuse = (i: number) => {
    const next = demandes.filter((_, j) => j !== i);
    setDemandes(next);
    localStorage.setItem(DEMANDES_KEY, JSON.stringify(next));
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Espace artisan</h1>
          <p className="text-sm text-slate-600">Demandes pré-chiffrées, devis, bibliothèque et agenda.</p>
        </div>
        <Badge variant="success">Compte vérifié — démo</Badge>
      </div>

      {/* Navigation modules */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { icon: LayoutDashboard, title: "Tableau de bord", desc: "CA, encaissements, banque, dépenses", href: "/espace-artisan/tableau-de-bord" },
          { icon: Inbox, title: "Demandes reçues", desc: `${demandes.length} en attente`, href: "#demandes" },
          { icon: Building2, title: "Demandes partenaires", desc: "Architectes, agences, gestionnaires", href: "#demandes-partenaires" },
          { icon: FileText, title: "Mes devis", desc: "Brouillons, envoyés, signés", href: "/espace-artisan/devis" },
          { icon: Receipt, title: "Mes factures", desc: "Acomptes, situations, avoirs, paiements", href: "/espace-artisan/factures" },
          { icon: ScanLine, title: "Scanner", desc: "Facturettes → dépenses · cartes → clients", href: "/espace-artisan/scanner" },
          { icon: Users, title: "Mes clients", desc: "Coordonnées reprises sur les documents", href: "/espace-artisan/clients" },
          { icon: Library, title: "Bibliothèque", desc: "Vos articles et ouvrages", href: "/espace-artisan/bibliotheque" },
          { icon: FolderOpen, title: "Mes documents", desc: "GED : archivage, recherche, dépôt", href: "/espace-artisan/documents" },
        ].map((m) => (
          <Link key={m.title} href={m.href}>
            <Card className="h-full transition hover:border-brand-600 hover:shadow-md">
              <CardContent className="flex items-center gap-3 p-4">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                  <m.icon className="h-5 w-5" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-slate-900">{m.title}</span>
                  <span className="block text-xs text-slate-500">{m.desc}</span>
                </span>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      {/* Demandes */}
      <h2 id="demandes" className="mt-10 text-lg font-bold text-slate-900">
        Demandes reçues
      </h2>
      {!loaded ? null : demandes.length === 0 ? (
        <Card className="mt-4">
          <CardContent className="p-8 text-center text-sm text-slate-500">
            <Inbox className="mx-auto mb-3 h-8 w-8 text-slate-300" />
            Aucune demande pour le moment.
            <span className="mt-1 block">
              Astuce démo : faites une <Link href="/estimation" className="text-brand-700 underline">estimation</Link> puis
              « Diffuser aux artisans » — la demande apparaîtra ici.
            </span>
          </CardContent>
        </Card>
      ) : (
        <div className="mt-4 space-y-4">
          {demandes.map((d, i) => (
            <Card key={i}>
              <CardContent className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900">{d.quote.project.project_name || "Projet sans nom"}</p>
                    <p className="mt-0.5 text-sm text-slate-500">
                      {d.quote.project.site_address?.city || "Ville non précisée"} ·{" "}
                      {d.quote.groupsByMetier.map((g) => g.label).join(", ")} ·{" "}
                      {d.quote.project.supply_install === "fourniture_pose" ? "Fourniture & pose" : "Pose seule"}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2 text-sm">
                      <Badge>Devis plateforme : {formatEur(d.quote.totals.totalTtc)} TTC</Badge>
                      <Badge variant="neutral">{formatQty(d.validationDoc.estimatedDays)} j estimés</Badge>
                      {d.validationDoc.pointsToValidate.length > 0 && (
                        <Badge variant="warning">{d.validationDoc.pointsToValidate.length} point(s) à valider</Badge>
                      )}
                    </div>
                    <p className="mt-2 text-xs text-slate-400">
                      Coordonnées client masquées jusqu'à sélection par le client.
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button onClick={() => accept(d)}>Accepter et consulter</Button>
                    <Button variant="outline" onClick={() => refuse(i)}>Refuser</Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Demandes de partenaires (mise en relation partenaire ↔ artisan) */}
      <div id="demandes-partenaires" className="mt-10 flex items-center justify-between">
        <h2 className="text-lg font-bold text-slate-900">Demandes de partenaires</h2>
        <Badge variant="neutral">architectes · agences · gestionnaires</Badge>
      </div>
      <p className="mt-1 text-sm text-slate-500">
        Consultez, chiffrez et échangez : vos réponses remontent en direct dans l'espace du partenaire.
      </p>
      <div className="mt-4">
        <DemandesPartenaires />
      </div>

      {/* Bibliothèque (aperçu) */}
      <h2 id="bibliotheque" className="mt-10 text-lg font-bold text-slate-900">Bibliothèque d'articles</h2>
      <Card className="mt-4">
        <CardHeader>
          <CardTitle className="text-sm">Vos propres ouvrages, même logique de calcul que la base plateforme</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-slate-600">
          Chaque article porte : libellé, métier, unité, prix de vente HT, coût d'achat, marge,
          données de calcul (1 par pièce, surface murs, périmètre…), unité de calcul fourniture,
          type de forfait, temps de pose, coût main-d'œuvre, TVA, actif/inactif.
          <Link href="/espace-artisan/bibliotheque" className="mt-3 block">
            <Button variant="secondary" size="sm">Ouvrir la bibliothèque</Button>
          </Link>
        </CardContent>
      </Card>

      {/* Agenda + abonnement (placeholders structurés) */}
      <div className="mt-10 grid gap-4 lg:grid-cols-2">
        <Card id="agenda">
          <CardHeader><CardTitle className="flex items-center gap-2 text-sm"><CalendarDays className="h-4 w-4" /> Agenda chantier</CardTitle></CardHeader>
          <CardContent className="text-sm text-slate-600">
            Vue jour/semaine/mois, chantiers, jalons, tâches, intervenants. La durée estimée de
            chaque chantier provient du calcul des temps de pose.
            <span className="mt-2 block text-xs text-slate-400">Phase 2 — tables site_plans / calendar_events prêtes.</span>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2 text-sm"><Wallet className="h-4 w-4" /> Abonnement & commissions</CardTitle></CardHeader>
          <CardContent className="text-sm text-slate-600">
            Formule Découverte (démo). Commission uniquement sur chantier signé via la plateforme —
            vos estimations privées n'y sont jamais soumises.
            <span className="mt-2 block text-xs text-slate-400">Phase 3 — tables subscriptions / commissions prêtes.</span>
          </CardContent>
        </Card>
      </div>

      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        <Link href="/espace-artisan/parametres">
          <Card className="h-full transition hover:border-brand-600 hover:shadow-md">
            <CardContent className="flex items-center gap-3 p-4">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                <Settings className="h-5 w-5" />
              </span>
              <span>
                <span className="block text-sm font-semibold text-slate-900">Paramètres du compte</span>
                <span className="block text-xs text-slate-500">
                  Entreprise (logo, SIRET, adresse), connexions Gmail / banque / comptable
                </span>
              </span>
            </CardContent>
          </Card>
        </Link>
        <Link href="/espace-artisan/parametres">
          <Card className="h-full border-amber-200 bg-amber-50/40 transition hover:shadow-md">
            <CardContent className="flex items-center gap-3 p-4">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
                <Wallet className="h-5 w-5" />
              </span>
              <span>
                <span className="block text-sm font-semibold text-slate-900">Rappels comptables</span>
                <span className="block text-xs text-slate-600">
                  Justificatifs manquants sur vos mouvements bancaires et envoi mensuel au comptable
                </span>
              </span>
            </CardContent>
          </Card>
        </Link>
      </div>
    </div>
  );
}
