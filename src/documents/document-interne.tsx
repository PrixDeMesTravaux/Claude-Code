"use client";

/**
 * Document interne artisan / responsable de validation (RG-CALC-03).
 * NON VISIBLE CLIENT. Contient : bases de calcul, temps de pose, coût
 * main-d'œuvre, coût par salarié, durée estimée, points à valider,
 * lignes en mode manuel, risques et incohérences.
 */
import { AlertTriangle, Clock, Users, Wallet } from "lucide-react";
import type { ValidationDoc } from "@/types";
import { formatEur, formatQty, UNIT_LABELS } from "@/lib/utils";
import { metierLabel } from "@/calculateur/moteur";
import { Badge } from "@/components/ui/badge";

export function DocumentInterne({ doc }: { doc: ValidationDoc }) {
  return (
    <div className="rounded-xl border border-amber-300 bg-white p-8 shadow-sm">
      <div className="flex items-center justify-between border-b border-amber-200 pb-4">
        <div>
          <p className="text-lg font-bold text-slate-900">Document interne de validation</p>
          <p className="text-sm text-slate-500">Devis {doc.quoteId} — réservé à l'artisan / au responsable de validation</p>
        </div>
        <Badge variant="warning">Confidentiel — ne pas transmettre au client</Badge>
      </div>

      {/* Synthèse */}
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-lg bg-slate-50 p-4">
          <p className="flex items-center gap-2 text-sm text-slate-500"><Clock className="h-4 w-4" /> Temps de pose total</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{formatQty(doc.totalHours)} h</p>
          <p className="text-sm text-slate-500">≈ {formatQty(doc.estimatedDays)} jour(s) ouvré(s)</p>
        </div>
        <div className="rounded-lg bg-slate-50 p-4">
          <p className="flex items-center gap-2 text-sm text-slate-500"><Wallet className="h-4 w-4" /> Coût main-d'œuvre</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{formatEur(doc.totalLaborCost)}</p>
          <p className="text-sm text-slate-500">interne — jamais sur le devis client</p>
        </div>
        <div className="rounded-lg bg-slate-50 p-4">
          <p className="flex items-center gap-2 text-sm text-slate-500"><Users className="h-4 w-4" /> Durée par équipe</p>
          <ul className="mt-1 text-sm text-slate-700">
            {doc.costPerWorker.map((c) => (
              <li key={c.workers}>
                {c.workers} salarié{c.workers > 1 ? "s" : ""} : <strong>{formatQty(c.daysEach)} j</strong>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Points à valider */}
      {doc.pointsToValidate.length > 0 && (
        <div className="mt-6 rounded-lg border border-amber-300 bg-amber-50 p-4">
          <p className="flex items-center gap-2 font-semibold text-amber-900">
            <AlertTriangle className="h-4 w-4" /> Points à valider manuellement avant émission (RG-CALC-00)
          </p>
          <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-amber-900">
            {doc.pointsToValidate.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Incohérences */}
      {doc.inconsistencies.length > 0 && (
        <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4">
          <p className="font-semibold text-red-900">Risques et incohérences détectés</p>
          <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-red-800">
            {doc.inconsistencies.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Détail des lignes */}
      <div className="mt-6 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
              <th className="px-2 py-2 font-medium">Ligne</th>
              <th className="px-2 py-2 font-medium">Métier</th>
              <th className="px-2 py-2 text-right font-medium">Qté</th>
              <th className="px-2 py-2 font-medium">Base pose</th>
              <th className="px-2 py-2 font-medium">Base fourniture</th>
              <th className="px-2 py-2 text-right font-medium">Temps (h)</th>
              <th className="px-2 py-2 text-right font-medium">Coût MO</th>
              <th className="px-2 py-2 font-medium">Statut</th>
            </tr>
          </thead>
          <tbody>
            {doc.lines.map((l) => (
              <tr key={l.lineId} className="border-b border-slate-100 align-top">
                <td className="px-2 py-2 font-medium text-slate-800">{l.designation}</td>
                <td className="px-2 py-2 text-slate-500">{metierLabel(l.metier)}</td>
                <td className="px-2 py-2 text-right">
                  {formatQty(l.quantity)} {UNIT_LABELS[l.unit] ?? l.unit}
                </td>
                <td className="px-2 py-2 text-xs text-slate-500">{l.calcBasisPose}</td>
                <td className="px-2 py-2 text-xs text-slate-500">{l.calcBasisFourniture}</td>
                <td className="px-2 py-2 text-right">{formatQty(l.tempsPose)}</td>
                <td className="px-2 py-2 text-right">{formatEur(l.coutMainOeuvre)}</td>
                <td className="px-2 py-2">
                  {l.needsManualValidation ? (
                    <Badge variant="warning">manuel</Badge>
                  ) : (
                    <Badge variant="success">auto</Badge>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
