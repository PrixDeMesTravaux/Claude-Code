"use client";

/**
 * Devis client au nom de la plateforme (CDC §8).
 * Vue imprimable (export PDF via impression navigateur — classe .print-area).
 *
 * RG-CALC-03 : ce document n'affiche JAMAIS le coût main-d'œuvre interne,
 * le coût par salarié, la marge ou la rentabilité. La durée estimée n'est
 * affichée qu'après validation manuelle (prop showDuration).
 */
import { HardHat } from "lucide-react";
import type { Quote } from "@/types";
import { formatEur, formatPercent, formatQty, UNIT_LABELS } from "@/lib/utils";

export function DevisPlateforme({
  quote,
  showDuration = false,
  estimatedDays,
}: {
  quote: Quote;
  showDuration?: boolean;
  estimatedDays?: number;
}) {
  const p = quote.project;
  const date = new Date(quote.createdAt);
  const validity = new Date(date);
  validity.setDate(validity.getDate() + quote.validityDays);

  return (
    <div className="print-area rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
      {/* En-tête */}
      <div className="flex items-start justify-between border-b-2 border-brand-700 pb-6">
        <div>
          <p className="flex items-center gap-2 text-xl font-extrabold text-brand-900">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-700 text-white">
              <HardHat className="h-5 w-5" />
            </span>
            PrixDeMesTravaux<span className="text-accent-500">.fr</span>
          </p>
          <p className="mt-2 text-xs text-slate-500">
            Plateforme de chiffrage et de mise en relation — www.prixdemestravaux.fr
          </p>
        </div>
        <div className="text-right text-sm">
          <p className="text-lg font-bold text-slate-900">DEVIS</p>
          <p className="font-mono text-slate-700">{quote.number}</p>
          <p className="text-slate-500">Date : {date.toLocaleDateString("fr-FR")}</p>
          <p className="text-slate-500">Valable jusqu'au : {validity.toLocaleDateString("fr-FR")}</p>
        </div>
      </div>

      {/* Identités */}
      <div className="mt-6 grid gap-6 text-sm sm:grid-cols-3">
        <div>
          <p className="font-semibold text-slate-900">Projet</p>
          <p className="text-slate-700">{p.project_name}</p>
          <p className="text-slate-500">
            {{ renovation: "Rénovation", construction: "Construction neuve", extension: "Extension" }[p.work_nature]}
            {" · "}
            {p.supply_install === "fourniture_pose" ? "Fourniture et pose" : "Pose uniquement"}
          </p>
        </div>
        <div>
          <p className="font-semibold text-slate-900">Client</p>
          <p className="text-slate-700">
            {[p.contact?.firstName, p.contact?.lastName].filter(Boolean).join(" ") || "—"}
          </p>
          <p className="text-slate-500">{p.billing_address?.line1}</p>
          <p className="text-slate-500">
            {[p.billing_address?.postalCode, p.billing_address?.city].filter(Boolean).join(" ")}
          </p>
        </div>
        <div>
          <p className="font-semibold text-slate-900">Adresse du chantier</p>
          <p className="text-slate-500">{p.site_address?.line1 || "—"}</p>
          <p className="text-slate-500">
            {[p.site_address?.postalCode, p.site_address?.city].filter(Boolean).join(" ")}
          </p>
        </div>
      </div>

      {/* Récapitulatif par métier (corps d'état) */}
      <div className="mt-8">
        <p className="text-sm font-semibold uppercase tracking-wide text-slate-500">
          Récapitulatif par corps d'état
        </p>
        <table className="mt-2 w-full border border-slate-200 text-sm">
          <tbody>
            {quote.groupsByMetierPhase.map((m) => (
              <tr key={m.metier} className="border-b border-slate-100 last:border-0">
                <td className="px-3 py-2 font-medium text-slate-800">{m.label}</td>
                <td className="px-3 py-2 text-right text-xs text-slate-400">
                  {m.phases.map((ph) => ph.label).join(" · ")}
                </td>
                <td className="w-32 px-3 py-2 text-right font-semibold text-brand-800">
                  {formatEur(m.subtotalHt)}
                </td>
              </tr>
            ))}
            <tr className="border-t-2 border-brand-700 bg-slate-50">
              <td colSpan={2} className="px-3 py-2 text-right text-sm font-semibold text-slate-700">
                Total HT
              </td>
              <td className="px-3 py-2 text-right font-bold text-brand-900">{formatEur(quote.totals.totalHt)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Détail : chapitre = métier, sous-chapitre = feuille (phase) */}
      {quote.groupsByMetierPhase.map((metierGroup) => (
        <div key={metierGroup.metier} className="mt-8">
          <p className="flex items-center justify-between rounded-t-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white">
            <span>{metierGroup.label}</span>
            <span>{formatEur(metierGroup.subtotalHt)} HT</span>
          </p>
          {metierGroup.phases.map((phaseGroup) => (
            <div key={phaseGroup.phase}>
              <p className="border-x border-slate-200 bg-brand-50 px-4 py-1.5 text-xs font-semibold uppercase tracking-wide text-brand-800">
                {phaseGroup.label}
              </p>
              <table className="w-full border-x border-slate-200 text-sm">
                <thead>
                  <tr className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                    <th className="px-3 py-2 font-medium">Désignation</th>
                    <th className="w-20 px-3 py-2 text-right font-medium">Qté</th>
                    <th className="w-14 px-3 py-2 font-medium">Unité</th>
                    <th className="w-24 px-3 py-2 text-right font-medium">PU HT</th>
                    <th className="w-28 px-3 py-2 text-right font-medium">Total HT</th>
                  </tr>
                </thead>
                <tbody>
                  {phaseGroup.lines.map((line) => (
                    <tr key={line.id} className="border-t border-slate-100 align-top">
                      <td className="px-3 py-2">
                        <p className="font-medium text-slate-800">
                          {line.designation}
                          {line.needsManualValidation && (
                            <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                              à confirmer
                            </span>
                          )}
                        </p>
                        {line.description && (
                          <p className="mt-0.5 text-xs leading-snug text-slate-500">{line.description}</p>
                        )}
                        {line.fournitureVisible && line.fournitureLabel && (
                          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-brand-800">
                            Fourniture : {line.fournitureLabel}
                            {line.customFourniture && (
                              <span className="text-slate-400">(référencée par le client)</span>
                            )}
                            {line.photoProduit && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={line.photoProduit}
                                alt={line.fournitureLabel}
                                className="h-8 w-8 rounded border border-slate-200 object-cover"
                              />
                            )}
                          </p>
                        )}
                        {line.roomIds.length > 0 && (
                          <p className="mt-0.5 text-xs text-slate-400">
                            Pièce(s) :{" "}
                            {line.roomIds
                              .map((id) => p.rooms.find((r) => r.id === id)?.name)
                              .filter(Boolean)
                              .join(", ") || "ensemble du projet"}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right">{formatQty(line.quantity)}</td>
                      <td className="px-3 py-2">{UNIT_LABELS[line.unit] ?? line.unit}</td>
                      <td className="px-3 py-2 text-right">{formatEur(line.unitPriceHt)}</td>
                      <td className="px-3 py-2 text-right font-medium">{formatEur(line.totalHt)}</td>
                    </tr>
                  ))}
                  <tr className="border-t border-slate-100 bg-slate-50/60">
                    <td colSpan={4} className="px-3 py-1.5 text-right text-xs text-slate-500">
                      Sous-total {phaseGroup.label}
                    </td>
                    <td className="px-3 py-1.5 text-right text-sm font-medium text-slate-700">
                      {formatEur(phaseGroup.subtotalHt)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          ))}
          <div className="flex justify-between rounded-b-lg border border-t-0 border-slate-200 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-700">
            <span>Sous-total {metierGroup.label}</span>
            <span className="text-brand-800">{formatEur(metierGroup.subtotalHt)}</span>
          </div>
        </div>
      ))}

      {/* Totaux */}
      <div className="mt-8 flex justify-end">
        <table className="w-72 text-sm">
          <tbody>
            <tr>
              <td className="py-1.5 text-slate-600">Total HT</td>
              <td className="py-1.5 text-right font-semibold">{formatEur(quote.totals.totalHt)}</td>
            </tr>
            {quote.totals.vatByRate.map((v) => (
              <tr key={v.rate}>
                <td className="py-1.5 text-slate-600">TVA {formatPercent(v.rate)}</td>
                <td className="py-1.5 text-right">{formatEur(v.amount)}</td>
              </tr>
            ))}
            <tr className="border-t-2 border-brand-700 text-base">
              <td className="py-2 font-bold text-brand-900">Total TTC</td>
              <td className="py-2 text-right font-extrabold text-brand-900">{formatEur(quote.totals.totalTtc)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {showDuration && estimatedDays && (
        <p className="mt-4 rounded-lg bg-brand-50 p-3 text-sm text-brand-900">
          Durée estimée du chantier : <strong>{estimatedDays} jour(s) ouvré(s)</strong> (validée par l'artisan).
        </p>
      )}

      {/* Mentions */}
      <div className="mt-8 space-y-2 border-t border-slate-200 pt-4 text-xs leading-relaxed text-slate-500">
        <p>
          <strong>TVA appliquée :</strong> {quote.vat.label} (règle {quote.vat.ruleId}). En cas de
          prestations relevant de taux différents, la TVA est calculée ligne par ligne puis agrégée
          par taux.
        </p>
        <p>
          <strong>Conditions de paiement :</strong> acompte de 30 % à la commande, solde à la
          réception des travaux, sauf conditions particulières de l'artisan retenu.
        </p>
        <p>
          <strong>Validité :</strong> ce devis est émis au nom de PrixDeMesTravaux.fr à titre
          d'estimation détaillée. Le devis contractuel définitif est émis par l'artisan
          sélectionné, en son nom, après visite ou validation des hypothèses signalées.
        </p>
        <p>
          <strong>Rôle de la plateforme :</strong> PrixDeMesTravaux.fr met intelligemment en
          relation les clients et les professionnels du bâtiment et agit exclusivement comme
          hébergeur et intermédiaire technique. Elle n'est pas partie au contrat de travaux et ne
          saurait être tenue responsable des litiges relatifs à leur exécution : le devis final est
          signé directement entre le client et l'artisan.
        </p>
        <p>
          Devis établi sur la base de prix {quote.priceBaseVersion}. Les lignes marquées
          « à confirmer » nécessitent une validation (quantité estimée par hypothèse).
        </p>
        <div className="mt-6 grid grid-cols-2 gap-8">
          <div>
            <p className="font-semibold text-slate-700">Bon pour accord — le client</p>
            <p className="mt-1">Date et signature :</p>
            <div className="mt-2 h-16 rounded border border-dashed border-slate-300" />
          </div>
          <div>
            <p className="font-semibold text-slate-700">PrixDeMesTravaux.fr</p>
            <p className="mt-1">Estimation générée le {date.toLocaleDateString("fr-FR")}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
