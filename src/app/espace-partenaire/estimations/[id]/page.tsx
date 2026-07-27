"use client";

/**
 * Détail d'une estimation partenaire :
 *  - synthèse du projet (client, montant, métiers, durée) ;
 *  - « Qui a consulté ma demande » : les artisans qui ont vu la demande ;
 *  - « Propositions reçues » : chiffrages des artisans, à retenir ou écarter.
 */
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft, Ban, Building2, CalendarDays, CheckCircle2, Eye, FileText, Hammer,
  Image as ImageIcon, MapPin, MessageSquareQuote, Paperclip, Send, Star, Users, XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/input";
import { PropositionBadge, StatutBadge, SuiviBadge } from "@/components/partenaire/statut-badge";
import {
  changerStatutSuivi, conversationsEstimation, diffuserEstimation, envoyerMessage,
  estimationAppartientA, filArtisan, getEstimation, marquerMessagesLus, METIER_LABEL,
  nonLusParArtisan, prochaineEtapeSuivi, simulerProposition, simulerReponseArtisan,
  statuerProposition, SUIVI_LABEL,
} from "@/services/partenaire";
import { useAuth } from "@/components/auth/auth-provider";
import { formatEur } from "@/lib/utils";
import type { EstimationPartenaire, PieceJointe, StatutSuivi, TypePiece } from "@/types/partenaire";

export default function EstimationDetailPage() {
  const params = useParams<{ id: string }>();
  const { compte, loading } = useAuth();
  const [est, setEst] = useState<EstimationPartenaire | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (loading) return;
    // Cloisonnement : n'ouvre l'estimation que si elle appartient au partenaire connecté.
    const e = getEstimation(params.id);
    setEst(compte && estimationAppartientA(e, compte.email) ? e : null);
    setLoaded(true);
  }, [params.id, compte, loading]);

  if (!loaded) return null;
  if (!est) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <p className="text-lg font-semibold text-slate-900">Estimation introuvable</p>
        <Link href="/espace-partenaire/estimations" className="mt-4 inline-block">
          <Button variant="outline"><ArrowLeft className="h-4 w-4" /> Retour aux estimations</Button>
        </Link>
      </div>
    );
  }

  const refresh = (next: EstimationPartenaire | null) => next && setEst({ ...next });
  const meilleure = est.propositions.length
    ? est.propositions.reduce((a, b) => (a.montantTtc <= b.montantTtc ? a : b))
    : null;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <Link href="/espace-partenaire/estimations" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-700">
        <ArrowLeft className="h-4 w-4" /> Mes estimations
      </Link>

      {/* En-tête projet */}
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900">{est.nomProjet}</h1>
            <StatutBadge statut={est.statut} />
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-3 text-sm text-slate-500">
            <span className="inline-flex items-center gap-1"><Building2 className="h-4 w-4" /> {est.clientNom || "Client non renseigné"}</span>
            {est.ville && <span className="inline-flex items-center gap-1"><MapPin className="h-4 w-4" /> {est.ville}</span>}
            <span className="inline-flex items-center gap-1"><CalendarDays className="h-4 w-4" /> {new Date(est.creeLe).toLocaleDateString("fr-FR")}</span>
            <span>{est.numero}</span>
          </p>
        </div>
        {est.statut === "brouillon" && (
          <Button variant="accent" onClick={() => refresh(diffuserEstimation(est.id))}>
            <Send className="h-4 w-4" /> Diffuser aux artisans
          </Button>
        )}
      </div>

      {/* Synthèse */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SynthTile label="Montant estimé" value={formatEur(est.totalTtc)} sub={`TTC · HT ${formatEur(est.totalHt)}`} />
        <SynthTile label="Corps d'état" value={String(est.metiers.length)} sub={est.metiers.map(METIER_LABEL).join(", ")} />
        <SynthTile label="Consultations" value={String(est.vues.length)} sub="artisans ayant vu la demande" />
        <SynthTile label="Propositions" value={String(est.propositions.length)} sub={meilleure ? `meilleure : ${formatEur(meilleure.montantTtc)}` : "en attente"} />
      </div>

      {/* Qui a consulté */}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <Eye className="h-4 w-4 text-brand-700" /> Qui a consulté ma demande ({est.vues.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {est.statut === "brouillon" ? (
            <p className="py-6 text-center text-sm text-slate-400">
              Estimation non diffusée. Diffusez-la aux artisans pour suivre les consultations.
            </p>
          ) : est.vues.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">Aucune consultation pour le moment.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400">
                  <th className="pb-2 font-medium">Artisan</th>
                  <th className="pb-2 font-medium">Métier</th>
                  <th className="pb-2 font-medium">Ville</th>
                  <th className="pb-2 text-right font-medium">Consultée le</th>
                </tr>
              </thead>
              <tbody>
                {est.vues.map((v) => (
                  <tr key={v.id} className="border-b border-slate-50 last:border-0">
                    <td className="py-2 font-medium text-slate-800">{v.artisanNom}</td>
                    <td className="py-2"><Badge variant="neutral">{METIER_LABEL(v.metier)}</Badge></td>
                    <td className="py-2 text-slate-500">{v.ville}</td>
                    <td className="py-2 text-right text-xs text-slate-400">
                      {new Date(v.vueLe).toLocaleDateString("fr-FR")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {/* Propositions reçues */}
      <Card className="mt-4">
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-sm">
            <MessageSquareQuote className="h-4 w-4 text-brand-700" /> Propositions reçues ({est.propositions.length})
          </CardTitle>
          {est.statut !== "brouillon" && (
            <Button size="sm" variant="secondary" onClick={() => refresh(simulerProposition(est.id))}>
              <Users className="h-3.5 w-3.5" /> Simuler une réponse (démo)
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {est.propositions.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">
              Aucune proposition reçue pour l'instant.
            </p>
          ) : (
            <div className="space-y-3">
              {est.propositions.map((p) => {
                const ecart = est.totalTtc > 0 ? Math.round(((p.montantTtc - est.totalTtc) / est.totalTtc) * 100) : 0;
                return (
                  <div key={p.id} className="rounded-lg border border-slate-100 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-900">{p.artisanNom}</span>
                          <Badge variant="neutral">{METIER_LABEL(p.metier)}</Badge>
                          <PropositionBadge statut={p.statut} />
                          {meilleure?.id === p.id && <Badge variant="success">meilleure offre</Badge>}
                        </div>
                        <p className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {p.ville}</span>
                          <span className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" /> délai {p.delaiJours} j</span>
                          {p.notation != null && (
                            <span className="inline-flex items-center gap-0.5 text-amber-500">
                              <Star className="h-3.5 w-3.5 fill-current" /> {p.notation.toFixed(1)}
                            </span>
                          )}
                          <span>reçue le {new Date(p.recuLe).toLocaleDateString("fr-FR")}</span>
                        </p>
                        {p.note && <p className="mt-1.5 text-sm text-slate-600">« {p.note} »</p>}
                      </div>
                      <div className="text-right">
                        <p className="text-lg font-extrabold text-brand-800">{formatEur(p.montantTtc)}</p>
                        <p className={`text-xs ${ecart > 0 ? "text-red-500" : ecart < 0 ? "text-emerald-600" : "text-slate-400"}`}>
                          {ecart > 0 ? "+" : ""}{ecart}% vs estimation
                        </p>
                      </div>
                    </div>
                    {p.statut === "recue" && (
                      <div className="mt-3 flex justify-end gap-2">
                        <Button size="sm" variant="outline" onClick={() => refresh(statuerProposition(est.id, p.id, "ecartee"))}>
                          <XCircle className="h-3.5 w-3.5" /> Écarter
                        </Button>
                        <Button size="sm" onClick={() => refresh(statuerProposition(est.id, p.id, "retenue"))}>
                          <CheckCircle2 className="h-3.5 w-3.5" /> Retenir
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Suivi du devis (si artisan retenu) + échanges cloisonnés par artisan */}
      {est.suivi ? <SuiviCard est={est} onChange={refresh} /> : null}
      <EchangeCard est={est} onChange={refresh} />
    </div>
  );
}

/* ------------------------------ Suivi du devis ------------------------------ */

const ETAPES: StatutSuivi[] = ["propose", "devis_envoye", "accepte", "en_cours", "termine"];

function SuiviCard({ est, onChange }: { est: EstimationPartenaire; onChange: (e: EstimationPartenaire | null) => void }) {
  const suivi = est.suivi!;
  const annule = suivi.statut === "annule";
  const idxCourant = ETAPES.indexOf(suivi.statut);
  const suivante = prochaineEtapeSuivi(suivi.statut);

  return (
    <Card className="mt-4">
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2 text-sm">
          <Hammer className="h-4 w-4 text-brand-700" /> Suivi du devis — {suivi.artisanNom}
        </CardTitle>
        <SuiviBadge statut={suivi.statut} />
      </CardHeader>
      <CardContent>
        {/* Frise des étapes */}
        {!annule ? (
          <ol className="flex flex-wrap items-center gap-1">
            {ETAPES.map((s, i) => {
              const done = idxCourant >= i;
              return (
                <li key={s} className="flex items-center gap-1">
                  <span className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${done ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-500"}`}>
                    {done && <CheckCircle2 className="h-3 w-3" />} {SUIVI_LABEL[s]}
                  </span>
                  {i < ETAPES.length - 1 && <span className={`h-px w-4 ${idxCourant > i ? "bg-brand-500" : "bg-slate-200"}`} />}
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="rounded-lg bg-orange-50 p-3 text-sm text-orange-800">Devis annulé — {new Date(suivi.majLe).toLocaleDateString("fr-FR")}.</p>
        )}

        {/* Montant engagé */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 p-3 text-sm">
          <span className="text-slate-600">Montant engagé avec l'artisan</span>
          <span className="text-lg font-extrabold text-brand-800">{formatEur(suivi.montantTtc)} <span className="text-xs font-medium text-slate-500">TTC</span></span>
        </div>

        {/* Actions de suivi */}
        {!annule && suivi.statut !== "termine" && (
          <div className="mt-3 flex flex-wrap justify-end gap-2">
            <Button size="sm" variant="outline" onClick={() => onChange(changerStatutSuivi(est.id, "annule", "Annulé par le partenaire."))}>
              <Ban className="h-3.5 w-3.5" /> Annuler le devis
            </Button>
            {suivante && (
              <Button size="sm" onClick={() => onChange(changerStatutSuivi(est.id, suivante))}>
                <CheckCircle2 className="h-3.5 w-3.5" /> Marquer « {SUIVI_LABEL[suivante]} »
              </Button>
            )}
          </div>
        )}

        {/* Historique */}
        <div className="mt-4">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">Historique</p>
          <ul className="space-y-1 text-sm">
            {[...suivi.historique].reverse().map((h, i) => (
              <li key={i} className="flex items-start gap-2 text-slate-600">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-400" />
                <span>
                  <span className="font-medium text-slate-800">{SUIVI_LABEL[h.statut]}</span>
                  <span className="text-slate-400"> · {new Date(h.le).toLocaleDateString("fr-FR")}</span>
                  {h.note && <span className="block text-xs text-slate-500">{h.note}</span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}

/* ---------------------------- Échanges (messagerie) ------------------------- */

const PIECE_ICON: Record<TypePiece, typeof FileText> = {
  devis: FileText,
  plan: FileText,
  photo: ImageIcon,
  document: FileText,
};

function EchangeCard({ est, onChange }: { est: EstimationPartenaire; onChange: (e: EstimationPartenaire | null) => void }) {
  const conversations = conversationsEstimation(est);
  const [actif, setActif] = useState<string>(est.suivi?.artisanNom ?? conversations[0] ?? "");
  const [texte, setTexte] = useState("");
  const [pieces, setPieces] = useState<PieceJointe[]>([]);
  const filRef = useRef<HTMLDivElement>(null);

  const fil = actif ? filArtisan(est, actif) : [];

  // Marque le fil ACTIF comme lu (cloisonné) à l'ouverture / au changement.
  useEffect(() => {
    if (actif && nonLusParArtisan(est, actif) > 0) onChange(marquerMessagesLus(est.id, actif));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actif, est.id]);

  useEffect(() => {
    filRef.current?.scrollTo({ top: filRef.current.scrollHeight });
  }, [fil.length, actif]);

  const joindre = (type: TypePiece) => {
    const noms: Record<TypePiece, string> = { devis: "Devis.pdf", plan: "Plan.pdf", photo: "Photo.jpg", document: "Document.pdf" };
    setPieces((p) => [...p, { id: `pj-${Date.now()}-${p.length}`, nom: noms[type], type, taille: "—" }]);
  };

  const envoyer = () => {
    if (!actif || (!texte.trim() && pieces.length === 0)) return;
    onChange(envoyerMessage(est.id, actif, texte, pieces));
    setTexte("");
    setPieces([]);
  };

  if (conversations.length === 0) return null;

  return (
    <Card className="mt-4">
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2 text-sm">
          <MessageSquareQuote className="h-4 w-4 text-brand-700" /> Échanges avec les artisans
        </CardTitle>
        {actif && (
          <Button size="sm" variant="secondary" onClick={() => onChange(simulerReponseArtisan(est.id, actif))}>
            <Users className="h-3.5 w-3.5" /> Simuler une réponse (démo)
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {/* Sélecteur de conversation (une par artisan — cloisonné) */}
        <div className="mb-3 flex flex-wrap gap-2 border-b border-slate-100 pb-3">
          {conversations.map((nom) => {
            const nl = nonLusParArtisan(est, nom);
            const on = nom === actif;
            return (
              <button
                key={nom}
                onClick={() => setActif(nom)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${on ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}
              >
                {nom}
                {est.suivi?.artisanNom === nom && <span className={on ? "text-brand-100" : "text-emerald-600"}>· retenu</span>}
                {nl > 0 && <span className={`rounded-full px-1.5 ${on ? "bg-white text-brand-700" : "bg-brand-600 text-white"}`}>{nl}</span>}
              </button>
            );
          })}
        </div>

        {/* Fil de l'artisan sélectionné uniquement */}
        <div ref={filRef} className="max-h-96 space-y-3 overflow-y-auto pr-1">
          {fil.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">Aucun message avec {actif}. Démarrez l'échange ci-dessous.</p>
          ) : (
            fil.map((m) => {
              const moi = m.auteur === "partenaire";
              return (
                <div key={m.id} className={`flex ${moi ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm ${moi ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-800"}`}>
                    {!moi && <p className="mb-0.5 text-xs font-semibold text-brand-700">{m.auteurNom}</p>}
                    {m.texte && <p className="whitespace-pre-wrap">{m.texte}</p>}
                    {m.pieces.length > 0 && (
                      <div className="mt-1.5 space-y-1">
                        {m.pieces.map((pj) => {
                          const Icon = PIECE_ICON[pj.type];
                          return (
                            <span key={pj.id} className={`flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs ${moi ? "bg-brand-500/60" : "bg-white"}`}>
                              <Icon className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">{pj.nom}</span>
                              {pj.taille && pj.taille !== "—" && <span className={moi ? "text-brand-100" : "text-slate-400"}>· {pj.taille}</span>}
                            </span>
                          );
                        })}
                      </div>
                    )}
                    <p className={`mt-1 text-right text-[10px] ${moi ? "text-brand-100" : "text-slate-400"}`}>
                      {new Date(m.envoyeLe).toLocaleDateString("fr-FR")} {new Date(m.envoyeLe).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Composer (vers l'artisan sélectionné) */}
        <div className="mt-3 rounded-lg border border-slate-200 p-2">
          {pieces.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {pieces.map((pj) => (
                <span key={pj.id} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                  <Paperclip className="h-3 w-3" /> {pj.nom}
                  <button className="text-slate-400 hover:text-red-600" onClick={() => setPieces((p) => p.filter((x) => x.id !== pj.id))}>×</button>
                </span>
              ))}
            </div>
          )}
          <Textarea
            className="min-h-16 border-0 focus:ring-0"
            placeholder={`Écrivez à ${actif}…`}
            value={texte}
            onChange={(e) => setTexte(e.target.value)}
          />
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1">
              <PieceBtn label="Devis" onClick={() => joindre("devis")} />
              <PieceBtn label="Plan" onClick={() => joindre("plan")} />
              <PieceBtn label="Photo" onClick={() => joindre("photo")} />
              <PieceBtn label="Document" onClick={() => joindre("document")} />
            </div>
            <Button size="sm" onClick={envoyer} disabled={!texte.trim() && pieces.length === 0}>
              <Send className="h-3.5 w-3.5" /> Envoyer
            </Button>
          </div>
        </div>
        <p className="mt-2 text-xs text-slate-400">
          Chaque conversation est privée : {actif} ne voit pas les échanges avec les autres artisans. Pièces simulées en démo.
        </p>
      </CardContent>
    </Card>
  );
}

function PieceBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:border-brand-400 hover:text-brand-700"
    >
      <Paperclip className="h-3 w-3" /> {label}
    </button>
  );
}

function SynthTile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-xs text-slate-500">{label}</p>
        <p className="text-xl font-bold text-slate-900">{value}</p>
        {sub && <p className="mt-0.5 line-clamp-1 text-xs text-slate-400">{sub}</p>}
      </CardContent>
    </Card>
  );
}
