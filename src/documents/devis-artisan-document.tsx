"use client";

/**
 * Document artisan (devis, facture, avoir, bordereau de commande) — rendu
 * unique pour les 3 modèles : Classique BTP, Moderne, Premium.
 *
 *  - charte graphique de l'artisan appliquée automatiquement (logo, slogan,
 *    couleurs, police — paramètres du compte)
 *  - coordonnées CLIENT obligatoires + adresse du chantier si différente
 *  - numérotation hiérarchique des lignes (I, I.1, I.1.a)
 *  - prix masquables (devis « sans prix » : désignations et quantités seules)
 *  - mention « Non assujetti à la TVA » obligatoire quand la TVA totale est 0
 *  - état des paiements sur les factures (payé / reste dû)
 *  - largeurs de colonnes calculées selon le contenu, cartes sur mobile
 */
import { numerotationLignes, sousTotalSection } from "@/calculateur/artisan";
import { adresseComplete, nomComplet } from "@/services/clients-artisan";
import { libelleKind, totalPaye } from "@/services/documents-artisan";
import type { ArtisanSettings } from "@/services/artisan-settings";
import { cn, formatEur, formatQty, UNIT_LABELS } from "@/lib/utils";
import type { DevisArtisan, LigneDevisArtisan, TotauxDevis } from "@/types/artisan";

/* ------------------------- Largeurs de colonnes adaptatives ------------------------- */

interface ColWidths {
  designation: number;
  qte: number;
  unite: number;
  pu: number;
  tva: number;
  total: number;
}

export function computeColumnWidths(lignes: LigneDevisArtisan[], masquerPrix: boolean): ColWidths {
  const chiffrees = lignes.filter((l) => l.type === "ligne");
  const maxLen = (pick: (l: LigneDevisArtisan) => string) =>
    Math.max(1, ...chiffrees.map((l) => pick(l).length));
  const clamp = (chars: number, min: number, max: number) =>
    Math.min(max, Math.max(min, Math.round(chars * 1.1)));

  if (masquerPrix) {
    const qte = clamp(maxLen((l) => formatQty(l.quantite)), 8, 12);
    const unite = clamp(maxLen((l) => UNIT_LABELS[l.unite] ?? String(l.unite)), 6, 10);
    return { designation: 100 - qte - unite, qte, unite, pu: 0, tva: 0, total: 0 };
  }

  const qte = clamp(maxLen((l) => formatQty(l.quantite)), 6, 10);
  const unite = clamp(maxLen((l) => UNIT_LABELS[l.unite] ?? String(l.unite)), 5, 8);
  const pu = clamp(maxLen((l) => formatEur(l.prix_unitaire)), 9, 14);
  const tva = 7;
  const total = clamp(maxLen((l) => formatEur(l.prix_total)), 10, 15);
  const designation = Math.max(34, 100 - (qte + unite + pu + tva + total));
  return { designation, qte, unite, pu, tva, total };
}

/* --------------------------------- Thèmes ---------------------------------- */

interface Theme {
  page: string;
  header: string;
  headerText: string;
  tableHead: string;
  rowBorder: string;
  zebra: boolean;
  sectionTitle: string;
  totalBox: string;
}

function themeFor(settings: ArtisanSettings): { theme: Theme; vars: React.CSSProperties } {
  const { couleurPrimaire, couleurAccent, police, modele } = settings.branding;
  const vars = {
    "--doc-primary": couleurPrimaire,
    "--doc-accent": couleurAccent,
    fontFamily: police === "serif" ? "Georgia, 'Times New Roman', serif" : undefined,
  } as React.CSSProperties;

  const themes: Record<string, Theme> = {
    classique: {
      page: "bg-white",
      header: "border-b-4 border-double border-slate-800 pb-4",
      headerText: "text-slate-900",
      tableHead: "border-y-2 border-slate-800 bg-white text-slate-900",
      rowBorder: "border-b border-slate-300",
      zebra: false,
      sectionTitle: "border-l-4 border-slate-800 bg-slate-100 font-bold uppercase tracking-wide",
      totalBox: "border-2 border-slate-800",
    },
    moderne: {
      page: "bg-white",
      header: "rounded-xl p-5 text-white",
      headerText: "text-white",
      tableHead: "text-white",
      rowBorder: "border-b border-slate-100",
      zebra: true,
      sectionTitle: "rounded-md font-semibold text-white",
      totalBox: "rounded-xl border border-slate-200 shadow-sm",
    },
    premium: {
      page: "bg-white",
      header: "rounded-none border-b pb-6",
      headerText: "text-slate-900",
      tableHead: "border-b-2",
      rowBorder: "border-b border-slate-100",
      zebra: false,
      sectionTitle: "font-semibold tracking-widest uppercase",
      totalBox: "border-t-4",
    },
  };
  return { theme: themes[modele] ?? themes.classique, vars };
}

/* -------------------------------- Composant -------------------------------- */

export function DevisArtisanDocument({
  devis,
  totaux,
  settings,
}: {
  devis: DevisArtisan;
  totaux: TotauxDevis;
  settings: ArtisanSettings;
}) {
  const { theme, vars } = themeFor(settings);
  const modele = settings.branding.modele;
  const masquerPrix = !!devis.masquer_prix && devis.kind !== "facture" && devis.kind !== "avoir";
  const afficherDescriptions = settings.miseEnPage.afficherDescriptions;
  const cols = computeColumnWidths(devis.lignes, masquerPrix);
  const numeros = numerotationLignes(devis.lignes);
  const e = settings.entreprise;
  const kind = devis.kind ?? "devis";
  const docTitle = libelleKind(kind).toUpperCase();
  const nonAssujetti = totaux.montantTVA === 0;
  const paye = totalPaye(devis);
  const colSpanDesignation = masquerPrix ? 2 : 5;

  const headerStyle: React.CSSProperties =
    modele === "moderne"
      ? { background: "var(--doc-primary)" }
      : modele === "premium"
        ? { borderColor: "var(--doc-accent)" }
        : {};

  const ligneFourniture = (l: LigneDevisArtisan) =>
    l.visibilite_fourniture && l.inclure_fourniture && l.fourniture_label ? (
      <span className="mt-0.5 flex items-center gap-1.5 text-xs" style={{ color: "var(--doc-primary)" }}>
        Fourniture : {l.fourniture_label}
        {l.photo_produit && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={l.photo_produit} alt={l.fourniture_label} className="h-8 w-8 rounded border border-slate-200 object-cover" />
        )}
      </span>
    ) : null;

  const chantierDifferent =
    !devis.chantier_identique &&
    devis.adresse_chantier &&
    (devis.adresse_chantier.adresse || devis.adresse_chantier.ville);

  return (
    <div className={cn("print-area rounded-xl border border-slate-200 p-6 shadow-sm sm:p-8", theme.page)} style={vars}>
      {/* ------------------------------- En-tête ------------------------------- */}
      <div className={cn("flex flex-wrap items-start justify-between gap-4", theme.header)} style={headerStyle}>
        <div className="flex items-start gap-3">
          {e.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={e.logoUrl} alt="Logo" className="h-14 w-14 rounded bg-white object-contain p-0.5" />
          )}
          <div>
            <p className={cn("text-xl font-extrabold", theme.headerText)}>{e.nom || "Votre Entreprise"}</p>
            {settings.branding.slogan && (
              <p
                className={cn("text-sm italic", modele === "moderne" ? "text-white/80" : "")}
                style={modele !== "moderne" ? { color: "var(--doc-accent)" } : undefined}
              >
                {settings.branding.slogan}
              </p>
            )}
            <p className={cn("mt-1 text-xs", modele === "moderne" ? "text-white/75" : "text-slate-500")}>
              {[e.adresse, [e.codePostal, e.ville].filter(Boolean).join(" ")].filter(Boolean).join(" — ")}
              {e.telephone && ` · ${e.telephone}`}
              {e.email && ` · ${e.email}`}
            </p>
            <p className={cn("text-xs", modele === "moderne" ? "text-white/75" : "text-slate-500")}>
              {e.siret ? `SIRET ${e.siret}` : ""}
              {e.assuranceDecennale && ` · Décennale ${e.assuranceDecennale}`}
              {e.rcPro && ` · RC Pro ${e.rcPro}`}
            </p>
          </div>
        </div>
        <div className={cn("text-right text-sm", modele === "moderne" ? "text-white" : "")}>
          <p className="text-lg font-bold">{docTitle} {devis.numero}</p>
          <p className={modele === "moderne" ? "text-white/80" : "text-slate-500"}>
            Émis le {new Date(devis.date_emission).toLocaleDateString("fr-FR")}
          </p>
          {devis.date_validite && kind === "devis" && (
            <p className={modele === "moderne" ? "text-white/80" : "text-slate-500"}>
              Valable jusqu'au {new Date(devis.date_validite).toLocaleDateString("fr-FR")}
            </p>
          )}
          {devis.facture_type && kind === "facture" && (
            <p className={modele === "moderne" ? "text-white/80" : "text-slate-500"}>
              {{ acompte: "Facture d'acompte", situation: "Facture de situation", solde: "Facture de solde", directe: "" }[devis.facture_type]}
            </p>
          )}
        </div>
      </div>

      {/* --------------------- Client + chantier (obligatoires) --------------------- */}
      <div className="mt-5 grid gap-4 text-sm sm:grid-cols-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            {kind === "bordereau" ? "Chantier pour" : "Client"}
          </p>
          {devis.client ? (
            <>
              <p className="font-semibold text-slate-900">{nomComplet(devis.client)}</p>
              {adresseComplete(devis.client) && <p className="text-slate-600">{adresseComplete(devis.client)}</p>}
              <p className="text-slate-500">
                {[devis.client.telephone, devis.client.email].filter(Boolean).join(" · ")}
              </p>
            </>
          ) : (
            <p className="font-medium text-red-600">⚠ Coordonnées client à renseigner</p>
          )}
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Adresse du chantier</p>
          {chantierDifferent ? (
            <>
              <p className="text-slate-700">{devis.adresse_chantier!.adresse}</p>
              <p className="text-slate-700">
                {[devis.adresse_chantier!.codePostal, devis.adresse_chantier!.ville].filter(Boolean).join(" ")}
              </p>
            </>
          ) : (
            <p className="text-slate-500">Identique à l'adresse du client</p>
          )}
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Projet</p>
          <p className="text-slate-700">{devis.titre_projet}</p>
        </div>
      </div>

      {/* --------------------- Tableau (desktop + impression) --------------------- */}
      <table className="mt-6 hidden w-full table-fixed text-sm sm:table print:table">
        <colgroup>
          <col style={{ width: `${cols.designation}%` }} />
          <col style={{ width: `${cols.qte}%` }} />
          <col style={{ width: `${cols.unite}%` }} />
          {!masquerPrix && <col style={{ width: `${cols.pu}%` }} />}
          {!masquerPrix && <col style={{ width: `${cols.tva}%` }} />}
          {!masquerPrix && <col style={{ width: `${cols.total}%` }} />}
        </colgroup>
        <thead>
          <tr
            className={cn("text-left text-xs uppercase tracking-wide", theme.tableHead)}
            style={
              modele === "moderne"
                ? { background: "var(--doc-primary)" }
                : modele === "premium"
                  ? { borderColor: "var(--doc-accent)", color: "var(--doc-primary)" }
                  : {}
            }
          >
            <th className="px-2 py-2 font-medium">Désignation</th>
            <th className="px-2 py-2 text-right font-medium">Qté</th>
            <th className="px-2 py-2 font-medium">Unité</th>
            {!masquerPrix && <th className="px-2 py-2 text-right font-medium">PU HT</th>}
            {!masquerPrix && <th className="px-2 py-2 text-right font-medium">TVA</th>}
            {!masquerPrix && <th className="px-2 py-2 text-right font-medium">Total HT</th>}
          </tr>
        </thead>
        <tbody>
          {devis.lignes.map((l, i) => {
            const numero = numeros.get(l.id);
            if (l.type !== "ligne") {
              const st = sousTotalSection(devis.lignes, i);
              return (
                <tr key={l.id}>
                  <td
                    colSpan={colSpanDesignation}
                    className={cn("px-2 py-2 text-sm", theme.sectionTitle, l.type === "sous-titre" && "pl-5 text-xs")}
                    style={
                      modele === "moderne"
                        ? { background: l.type === "titre" ? "var(--doc-primary)" : "color-mix(in srgb, var(--doc-primary) 70%, white)" }
                        : modele === "premium"
                          ? { color: "var(--doc-primary)" }
                          : {}
                    }
                  >
                    {numero} — {l.designation}
                  </td>
                  <td className="px-2 py-2 text-right font-bold" style={{ color: "var(--doc-primary)" }}>
                    {!masquerPrix && st > 0 ? formatEur(st) : ""}
                  </td>
                </tr>
              );
            }
            return (
              <tr
                key={l.id}
                className={cn("align-top", theme.rowBorder, theme.zebra && i % 2 === 1 && "bg-slate-50")}
              >
                <td className="break-words px-2 py-2">
                  <span className="font-medium text-slate-800">
                    {numero && <span className="mr-1.5 text-slate-400">{numero}</span>}
                    {l.designation}
                  </span>
                  {afficherDescriptions && l.description && (
                    <span className="block text-xs leading-snug text-slate-500">{l.description}</span>
                  )}
                  {ligneFourniture(l)}
                </td>
                <td className="px-2 py-2 text-right">{formatQty(l.quantite)}</td>
                <td className="px-2 py-2 text-slate-500">{UNIT_LABELS[l.unite] ?? l.unite}</td>
                {!masquerPrix && <td className="px-2 py-2 text-right">{formatEur(l.prix_unitaire)}</td>}
                {!masquerPrix && <td className="px-2 py-2 text-right text-slate-500">{l.tva_rate} %</td>}
                {!masquerPrix && <td className="px-2 py-2 text-right font-medium">{formatEur(l.prix_total)}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* ------------------------- Cartes (mobile uniquement) ------------------------- */}
      <div className="mt-6 space-y-2 sm:hidden print:hidden">
        {devis.lignes.map((l, i) => {
          const numero = numeros.get(l.id);
          if (l.type !== "ligne") {
            const st = sousTotalSection(devis.lignes, i);
            return (
              <div
                key={l.id}
                className={cn("flex items-center justify-between rounded-md px-3 py-2 text-sm", theme.sectionTitle)}
                style={modele === "moderne" ? { background: "var(--doc-primary)" } : { color: "var(--doc-primary)" }}
              >
                <span>{numero} — {l.designation}</span>
                {!masquerPrix && st > 0 && <span className="font-bold">{formatEur(st)}</span>}
              </div>
            );
          }
          return (
            <div key={l.id} className="rounded-lg border border-slate-200 p-3">
              <p className="text-sm font-medium text-slate-800">
                <span className="mr-1.5 text-slate-400">{numero}</span>
                {l.designation}
              </p>
              {afficherDescriptions && l.description && <p className="mt-0.5 text-xs text-slate-500">{l.description}</p>}
              {ligneFourniture(l)}
              <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-slate-600">
                <span>Qté : <strong>{formatQty(l.quantite)} {UNIT_LABELS[l.unite] ?? l.unite}</strong></span>
                {!masquerPrix && <span>PU HT : <strong>{formatEur(l.prix_unitaire)}</strong></span>}
                {!masquerPrix && <span>TVA : {l.tva_rate} %</span>}
                {!masquerPrix && (
                  <span className="text-right text-sm font-semibold text-slate-900">{formatEur(l.prix_total)}</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* --------------------------------- Totaux --------------------------------- */}
      {!masquerPrix && (
        <div className="mt-6 flex justify-end">
          <div
            className={cn("w-full max-w-xs p-4 text-sm", theme.totalBox)}
            style={modele === "premium" ? { borderColor: "var(--doc-accent)" } : {}}
          >
            {totaux.montantRemise > 0 && (
              <p className="flex justify-between text-slate-500">
                <span>Remise</span><span>−{formatEur(totaux.montantRemise)}</span>
              </p>
            )}
            <p className="flex justify-between">
              <span>Total HT</span><strong>{formatEur(totaux.totalHT)}</strong>
            </p>
            {totaux.tvaParTaux.map((t) => (
              <p key={t.taux} className="flex justify-between text-slate-500">
                <span>TVA {t.taux} %</span><span>{formatEur(t.montant)}</span>
              </p>
            ))}
            <p
              className="mt-2 flex justify-between border-t pt-2 text-base font-extrabold"
              style={{ color: "var(--doc-primary)", borderColor: "var(--doc-accent)" }}
            >
              <span>Total TTC</span><span>{formatEur(totaux.totalTTC)}</span>
            </p>
            {nonAssujetti && (
              <p className="mt-2 text-xs font-semibold text-slate-700">
                Non assujetti à la TVA — TVA non applicable, art. 293 B du CGI.
              </p>
            )}
            {(kind === "facture" || kind === "avoir") && (devis.paiements?.length ?? 0) > 0 && (
              <div className="mt-2 border-t border-slate-200 pt-2 text-xs">
                <p className="flex justify-between text-emerald-700">
                  <span>Payé</span><span>{formatEur(paye)}</span>
                </p>
                <p className="flex justify-between font-semibold text-slate-800">
                  <span>Reste dû</span><span>{formatEur(Math.round((totaux.totalTTC - paye) * 100) / 100)}</span>
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {masquerPrix && (
        <p className="mt-4 text-center text-xs italic text-slate-400">
          Document édité sans prix — le détail tarifaire est disponible sur demande.
        </p>
      )}

      {/* ------------------------------- Pied de page ------------------------------- */}
      {settings.miseEnPage.piedDePage && (
        <p className="mt-6 text-center text-xs text-slate-500">{settings.miseEnPage.piedDePage}</p>
      )}
      <p className="mt-6 border-t border-slate-200 pt-3 text-center text-[10px] leading-relaxed text-slate-400">
        {kind === "bordereau"
          ? "Document interne — bordereau de commande fournisseur."
          : "Partenaire de PrixDeMesTravaux.fr — PrixDeMesTravaux.fr est une plateforme de mise en relation et d'hébergement ; elle n'est pas partie au contrat de travaux. Le présent document est émis par l'artisan et engage exclusivement l'artisan et le client."}
      </p>
    </div>
  );
}
