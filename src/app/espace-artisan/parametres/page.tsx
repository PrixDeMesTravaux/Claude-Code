"use client";

/**
 * Paramètres du compte artisan : identité entreprise (reprise sur les
 * documents), connexions (Gmail agenda, banque, comptable) et rappels de
 * justificatifs comptables.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Banknote,
  Building2,
  CalendarDays,
  CheckCircle2,
  Hash,
  LayoutTemplate,
  Mail,
  Palette,
  Paperclip,
  Save,
  Upload,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import {
  justificatifsManquants,
  loadArtisanSettings,
  loadTransactions,
  saveArtisanSettings,
  saveTransactions,
  type ArtisanSettings,
  type Transaction,
} from "@/services/artisan-settings";
import { formatEur } from "@/lib/utils";

export default function ParametresArtisanPage() {
  const [settings, setSettings] = useState<ArtisanSettings | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setSettings(loadArtisanSettings());
    setTransactions(loadTransactions());
  }, []);

  if (!settings) return null;

  const setEntreprise = (patch: Partial<ArtisanSettings["entreprise"]>) =>
    setSettings({ ...settings, entreprise: { ...settings.entreprise, ...patch } });
  const setConnexions = (patch: Partial<ArtisanSettings["connexions"]>) =>
    setSettings({ ...settings, connexions: { ...settings.connexions, ...patch } });
  const setBranding = (patch: Partial<ArtisanSettings["branding"]>) =>
    setSettings({ ...settings, branding: { ...settings.branding, ...patch } });

  const save = () => {
    saveArtisanSettings(settings);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  const manquants = justificatifsManquants(transactions);

  const attacherJustificatif = (id: string) => {
    const next = transactions.map((t) =>
      t.id === id ? { ...t, justificatif: `justificatif-${id}.pdf` } : t
    );
    setTransactions(next);
    saveTransactions(next);
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <Link href="/espace-artisan" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-700">
        <ArrowLeft className="h-4 w-4" /> Espace artisan
      </Link>

      <div className="mt-3 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">Paramètres du compte</h1>
        <Button onClick={save}>
          {saved ? <CheckCircle2 className="h-4 w-4" /> : <Save className="h-4 w-4" />}
          {saved ? "Enregistré" : "Enregistrer"}
        </Button>
      </div>

      {/* Entreprise */}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-brand-700" /> Mon entreprise
          </CardTitle>
          <p className="text-sm text-slate-500">
            Ces informations apparaissent sur vos devis et factures (en-tête, mentions obligatoires).
          </p>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label>Raison sociale</Label>
            <Input value={settings.entreprise.nom} onChange={(e) => setEntreprise({ nom: e.target.value })} />
          </div>
          <div>
            <Label>SIRET</Label>
            <Input value={settings.entreprise.siret} onChange={(e) => setEntreprise({ siret: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <Label>Adresse</Label>
            <Input value={settings.entreprise.adresse} onChange={(e) => setEntreprise({ adresse: e.target.value })} />
          </div>
          <div>
            <Label>Code postal</Label>
            <Input value={settings.entreprise.codePostal} onChange={(e) => setEntreprise({ codePostal: e.target.value })} />
          </div>
          <div>
            <Label>Ville</Label>
            <Input value={settings.entreprise.ville} onChange={(e) => setEntreprise({ ville: e.target.value })} />
          </div>
          <div>
            <Label>Téléphone</Label>
            <Input value={settings.entreprise.telephone} onChange={(e) => setEntreprise({ telephone: e.target.value })} />
          </div>
          <div>
            <Label>E-mail</Label>
            <Input type="email" value={settings.entreprise.email} onChange={(e) => setEntreprise({ email: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <Label>Logo</Label>
            <p className="mb-2 text-xs text-slate-500">
              Importez votre logo : il est affiché sur vos documents (devis, factures…) et sur la
              plateforme de mise en relation.
            </p>
            <div className="flex items-center gap-3">
              <label className="flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 hover:border-brand-600">
                <Upload className="h-4 w-4" /> Télécharger un logo
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    if (file.size > 800_000) {
                      alert("Image trop lourde (max 800 Ko) — réduisez-la avant import.");
                      return;
                    }
                    const reader = new FileReader();
                    reader.onload = () => setEntreprise({ logoUrl: String(reader.result) });
                    reader.readAsDataURL(file);
                    e.target.value = "";
                  }}
                />
              </label>
              <Input
                value={settings.entreprise.logoUrl.startsWith("data:") ? "(logo importé)" : settings.entreprise.logoUrl}
                placeholder="ou collez une URL https://…/logo.png"
                onChange={(e) => setEntreprise({ logoUrl: e.target.value })}
              />
              {settings.entreprise.logoUrl && (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={settings.entreprise.logoUrl} alt="Logo" className="h-10 w-10 rounded border border-slate-200 object-contain" />
                  <button
                    className="text-xs text-red-500 hover:underline"
                    onClick={() => setEntreprise({ logoUrl: "" })}
                  >
                    Retirer
                  </button>
                </>
              )}
            </div>
          </div>
          <div>
            <Label>Assurance décennale (n° de police)</Label>
            <Input value={settings.entreprise.assuranceDecennale} onChange={(e) => setEntreprise({ assuranceDecennale: e.target.value })} />
          </div>
          <div>
            <Label>RC Pro (n° de police)</Label>
            <Input value={settings.entreprise.rcPro} onChange={(e) => setEntreprise({ rcPro: e.target.value })} />
          </div>
        </CardContent>
      </Card>

      {/* Charte graphique */}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Palette className="h-5 w-5 text-brand-700" /> Identité visuelle des documents
          </CardTitle>
          <p className="text-sm text-slate-500">
            Logo, slogan, couleurs et police sont appliqués automatiquement à vos devis,
            factures et avoirs, sur le modèle de votre choix.
          </p>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label>Slogan</Label>
            <Input
              placeholder="Ex : L'artisanat de qualité depuis 1998"
              value={settings.branding.slogan}
              onChange={(e) => setBranding({ slogan: e.target.value })}
            />
          </div>
          <div>
            <Label>Couleur principale</Label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                className="h-10 w-14 cursor-pointer rounded-lg border border-slate-300"
                value={settings.branding.couleurPrimaire}
                onChange={(e) => setBranding({ couleurPrimaire: e.target.value })}
              />
              <Input
                value={settings.branding.couleurPrimaire}
                onChange={(e) => setBranding({ couleurPrimaire: e.target.value })}
              />
            </div>
          </div>
          <div>
            <Label>Couleur d'accent</Label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                className="h-10 w-14 cursor-pointer rounded-lg border border-slate-300"
                value={settings.branding.couleurAccent}
                onChange={(e) => setBranding({ couleurAccent: e.target.value })}
              />
              <Input
                value={settings.branding.couleurAccent}
                onChange={(e) => setBranding({ couleurAccent: e.target.value })}
              />
            </div>
          </div>
          <div>
            <Label>Police des documents</Label>
            <Select
              value={settings.branding.police}
              onChange={(e) => setBranding({ police: e.target.value as ArtisanSettings["branding"]["police"] })}
            >
              <option value="sans">Sans-serif (moderne)</option>
              <option value="serif">Serif (classique)</option>
            </Select>
          </div>
          <div>
            <Label>Modèle de document</Label>
            <Select
              value={settings.branding.modele}
              onChange={(e) => setBranding({ modele: e.target.value as ArtisanSettings["branding"]["modele"] })}
            >
              <option value="classique">Classique BTP</option>
              <option value="moderne">Moderne</option>
              <option value="premium">Premium</option>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Référencement des documents */}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Hash className="h-5 w-5 text-brand-700" /> Référencement des documents
          </CardTitle>
          <p className="text-sm text-slate-500">
            Un format par défaut est proposé ({"{PRÉFIXE}-{ANNÉE}-{N°}"}) — personnalisez préfixes
            et compteurs.
          </p>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {(["devis", "facture", "avoir", "bordereau"] as const).map((kind) => (
            <div key={kind} className="rounded-lg border border-slate-200 p-3">
              <p className="mb-2 text-sm font-semibold capitalize text-slate-800">{kind}</p>
              <Label className="text-xs">Préfixe</Label>
              <Input
                className="h-9"
                value={settings.numerotation[kind].prefixe}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    numerotation: {
                      ...settings.numerotation,
                      [kind]: { ...settings.numerotation[kind], prefixe: e.target.value.toUpperCase() },
                    },
                  })
                }
              />
              <Label className="mt-2 text-xs">Prochain numéro</Label>
              <Input
                className="h-9"
                type="number"
                min={1}
                value={settings.numerotation[kind].prochain}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    numerotation: {
                      ...settings.numerotation,
                      [kind]: { ...settings.numerotation[kind], prochain: parseInt(e.target.value) || 1 },
                    },
                  })
                }
              />
              <p className="mt-2 text-xs text-slate-400">
                Aperçu : {settings.numerotation[kind].prefixe}-{new Date().getFullYear()}-
                {String(settings.numerotation[kind].prochain).padStart(4, "0")}
              </p>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Mise en page des documents */}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <LayoutTemplate className="h-5 w-5 text-brand-700" /> Mise en page des documents
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              className="h-4 w-4 accent-brand-700"
              checked={settings.miseEnPage.afficherDescriptions}
              onChange={(e) =>
                setSettings({ ...settings, miseEnPage: { ...settings.miseEnPage, afficherDescriptions: e.target.checked } })
              }
            />
            Afficher les descriptions détaillées des ouvrages sous chaque ligne
          </label>
          <div>
            <Label>Pied de page personnalisé (mentions, RIB, conditions…)</Label>
            <Input
              value={settings.miseEnPage.piedDePage}
              placeholder="Ex : Règlement à 30 jours — IBAN FR76…"
              onChange={(e) =>
                setSettings({ ...settings, miseEnPage: { ...settings.miseEnPage, piedDePage: e.target.value } })
              }
            />
          </div>
          <p className="text-xs text-slate-400">
            Le modèle (Classique BTP / Moderne / Premium), les couleurs et la police se règlent
            dans « Identité visuelle » ci-dessus — et le modèle peut aussi être changé depuis
            l'aperçu de chaque document.
          </p>
        </CardContent>
      </Card>

      {/* Connexions */}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Connexions</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-start justify-between gap-4 rounded-lg border border-slate-200 p-4">
            <div className="flex gap-3">
              <CalendarDays className="mt-0.5 h-5 w-5 text-brand-700" />
              <div>
                <p className="text-sm font-semibold text-slate-800">Compte Gmail — agenda chantier</p>
                <p className="text-sm text-slate-500">
                  Synchronise vos chantiers, rendez-vous et jalons avec Google Agenda.
                </p>
              </div>
            </div>
            <Button
              variant={settings.connexions.gmailAgenda ? "secondary" : "outline"}
              size="sm"
              onClick={() => setConnexions({ gmailAgenda: !settings.connexions.gmailAgenda })}
            >
              {settings.connexions.gmailAgenda ? "Connecté (démo)" : "Connecter"}
            </Button>
          </div>

          <div className="flex items-start justify-between gap-4 rounded-lg border border-slate-200 p-4">
            <div className="flex gap-3">
              <Banknote className="mt-0.5 h-5 w-5 text-brand-700" />
              <div>
                <p className="text-sm font-semibold text-slate-800">Connexion bancaire</p>
                <p className="text-sm text-slate-500">
                  Chaque dépense et chaque entrée doit être justifiée par une facture ou une pièce
                  comptable — les mouvements non justifiés génèrent un rappel.
                </p>
              </div>
            </div>
            <Button
              variant={settings.connexions.banque ? "secondary" : "outline"}
              size="sm"
              onClick={() => setConnexions({ banque: !settings.connexions.banque })}
            >
              {settings.connexions.banque ? "Connectée (démo)" : "Connecter"}
            </Button>
          </div>

          <div className="rounded-lg border border-slate-200 p-4">
            <div className="flex gap-3">
              <Mail className="mt-0.5 h-5 w-5 text-brand-700" />
              <div className="flex-1">
                <p className="text-sm font-semibold text-slate-800">Mon comptable</p>
                <p className="text-sm text-slate-500">
                  Recevez un rappel mensuel pour transmettre vos éléments comptables (factures,
                  justificatifs, relevés) à votre comptable.
                </p>
                <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto]">
                  <Input
                    type="email"
                    placeholder="email@cabinet-comptable.fr"
                    value={settings.connexions.comptableEmail}
                    onChange={(e) => setConnexions({ comptableEmail: e.target.value })}
                  />
                  <label className="flex items-center gap-2 text-sm text-slate-600">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-brand-700"
                      checked={settings.connexions.rappelComptable}
                      onChange={(e) => setConnexions({ rappelComptable: e.target.checked })}
                    />
                    Rappel mensuel
                  </label>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Justificatifs */}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            Mouvements bancaires & justificatifs
            {manquants.length > 0 && (
              <Badge variant="warning">{manquants.length} justificatif(s) manquant(s)</Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {manquants.length > 0 && (
            <p className="mb-3 flex items-center gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Rappel : {manquants.length} mouvement(s) sans pièce comptable — joignez une facture ou
              un justificatif pour chaque entrée et sortie.
            </p>
          )}
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-500">
                <th className="py-2 font-medium">Date</th>
                <th className="py-2 font-medium">Libellé</th>
                <th className="py-2 text-right font-medium">Montant</th>
                <th className="py-2 pl-4 font-medium">Justificatif</th>
              </tr>
            </thead>
            <tbody>
              {transactions.map((t) => (
                <tr key={t.id} className="border-b border-slate-100">
                  <td className="py-2 text-slate-500">{new Date(t.date).toLocaleDateString("fr-FR")}</td>
                  <td className="py-2">{t.libelle}</td>
                  <td className={`py-2 text-right font-medium ${t.montant < 0 ? "text-red-600" : "text-emerald-600"}`}>
                    {formatEur(t.montant)}
                  </td>
                  <td className="py-2 pl-4">
                    {t.justificatif ? (
                      <span className="flex items-center gap-1 text-xs text-slate-500">
                        <Paperclip className="h-3.5 w-3.5" /> {t.justificatif}
                      </span>
                    ) : (
                      <Button size="sm" variant="outline" onClick={() => attacherJustificatif(t.id)}>
                        <Paperclip className="h-3.5 w-3.5" /> Joindre
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
