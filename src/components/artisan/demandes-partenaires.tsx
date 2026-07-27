"use client";

/**
 * Côté ARTISAN : demandes de devis diffusées par les partenaires.
 * L'artisan consulte une demande (→ vue remontée au partenaire), envoie une
 * proposition chiffrée (→ proposition remontée) et échange des messages
 * (→ fil partagé). Boucle réelle avec l'espace partenaire (même back-office).
 *
 * Démo : localStorage partagé. Production : `request_quotes` (lecture RLS
 * métier/zone) + `estimate_views` / `artisan_proposals` / `estimate_messages`
 * (écriture), relus par le partenaire.
 */
import { useEffect, useMemo, useState } from "react";
import { Building2, Eye, MapPin, MessageSquare, Send } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Textarea } from "@/components/ui/input";
import { loadArtisanSettings } from "@/services/artisan-settings";
import {
  enregistrerPropositionArtisan, enregistrerVueArtisan, envoyerMessageArtisan,
  estimationsDiffusees, METIER_LABEL, reponseArtisan, type ArtisanIdentite,
} from "@/services/partenaire";
import { formatEur } from "@/lib/utils";
import type { EstimationPartenaire } from "@/types/partenaire";

export function DemandesPartenaires() {
  const [list, setList] = useState<EstimationPartenaire[]>([]);
  const [moi, setMoi] = useState<ArtisanIdentite>({ nom: "Votre entreprise", metier: "", ville: "" });
  const [propo, setPropo] = useState<EstimationPartenaire | null>(null);
  const [chat, setChat] = useState<EstimationPartenaire | null>(null);

  useEffect(() => {
    const s = loadArtisanSettings();
    setMoi({ nom: s.entreprise.nom || "Votre entreprise", metier: "", ville: s.entreprise.ville || "" });
    setList(estimationsDiffusees());
  }, []);

  const refresh = () => setList(estimationsDiffusees());

  const consulter = (e: EstimationPartenaire) => {
    enregistrerVueArtisan(e.numero, { ...moi, metier: e.metiers[0] ?? "" });
    refresh();
  };

  if (list.length === 0) {
    return (
      <Card>
        <CardContent className="p-8 text-center text-sm text-slate-500">
          <Building2 className="mx-auto mb-3 h-8 w-8 text-slate-300" />
          Aucune demande de partenaire pour le moment.
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <div className="space-y-3">
        {list.map((e) => {
          const r = reponseArtisan(e, moi.nom);
          return (
            <Card key={e.id}>
              <CardContent className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900">{e.nomProjet}</span>
                      {r.proposition && <Badge variant="success">proposition envoyée</Badge>}
                      {!r.proposition && r.vue && <Badge variant="neutral">consultée</Badge>}
                    </div>
                    <p className="mt-0.5 text-sm text-slate-500">
                      <span className="inline-flex items-center gap-1"><Building2 className="h-3.5 w-3.5" /> {e.clientNom || "Partenaire"}</span>
                      {e.ville ? <span className="inline-flex items-center gap-1"> · <MapPin className="h-3.5 w-3.5" /> {e.ville}</span> : null}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {e.metiers.map((m) => <Badge key={m} variant="neutral">{METIER_LABEL(m)}</Badge>)}
                    </div>
                    <p className="mt-2 text-xs text-slate-400">
                      {e.nbLignes} ligne(s) · {e.joursEstimes} j estimés · estimation partenaire {formatEur(e.totalTtc)} TTC
                    </p>
                    {!r.vue && (
                      <p className="mt-1 text-xs text-slate-400">
                        Coordonnées client débloquées après sélection par le partenaire.
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-2">
                    {!r.vue ? (
                      <Button size="sm" variant="outline" onClick={() => consulter(e)}>
                        <Eye className="h-3.5 w-3.5" /> Consulter
                      </Button>
                    ) : (
                      <>
                        <Button size="sm" variant={r.proposition ? "outline" : "accent"} onClick={() => setPropo(e)}>
                          <Send className="h-3.5 w-3.5" /> {r.proposition ? "Modifier ma proposition" : "Proposer un chiffrage"}
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => setChat(e)}>
                          <MessageSquare className="h-3.5 w-3.5" /> Message
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {propo && (
        <PropositionDialog
          estimation={propo}
          moi={moi}
          onClose={() => setPropo(null)}
          onDone={() => { setPropo(null); refresh(); }}
        />
      )}
      {chat && (
        <ChatDialog
          estimation={chat}
          moi={moi}
          onClose={() => setChat(null)}
          onSent={() => refresh()}
        />
      )}
    </>
  );
}

function PropositionDialog({
  estimation, moi, onClose, onDone,
}: { estimation: EstimationPartenaire; moi: ArtisanIdentite; onClose: () => void; onDone: () => void }) {
  const existante = estimation.propositions.find((p) => p.artisanNom === moi.nom && p.statut === "recue");
  const [montant, setMontant] = useState(String(existante?.montantTtc ?? estimation.totalTtc));
  const [delai, setDelai] = useState(String(existante?.delaiJours ?? estimation.joursEstimes));
  const [note, setNote] = useState(existante?.note ?? "");

  const envoyer = () => {
    const m = parseFloat(montant.replace(",", "."));
    const d = parseInt(delai, 10);
    if (!(m > 0) || !(d > 0)) return;
    enregistrerPropositionArtisan(estimation.numero, { ...moi, metier: estimation.metiers[0] ?? "" }, { montantTtc: m, delaiJours: d, note: note.trim() || undefined });
    onDone();
  };

  return (
    <Dialog open onClose={onClose} title={`Proposer un chiffrage — ${estimation.nomProjet}`}>
      <div className="space-y-4">
        <p className="text-sm text-slate-500">
          Votre proposition est transmise au partenaire, qui pourra la comparer et vous retenir.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label>Montant TTC (€)</Label>
            <Input type="number" step="0.01" min="0" value={montant} onChange={(e) => setMontant(e.target.value)} />
            <p className="mt-1 text-xs text-slate-400">Estimation partenaire : {formatEur(estimation.totalTtc)}</p>
          </div>
          <div>
            <Label>Délai d'intervention (jours)</Label>
            <Input type="number" min="1" value={delai} onChange={(e) => setDelai(e.target.value)} />
          </div>
        </div>
        <div>
          <Label>Message au partenaire (optionnel)</Label>
          <Textarea className="min-h-20" placeholder="Disponibilités, conditions, précisions…" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Annuler</Button>
          <Button onClick={envoyer}><Send className="h-4 w-4" /> Envoyer ma proposition</Button>
        </div>
      </div>
    </Dialog>
  );
}

function ChatDialog({
  estimation, moi, onClose, onSent,
}: { estimation: EstimationPartenaire; moi: ArtisanIdentite; onClose: () => void; onSent: () => void }) {
  const [est, setEst] = useState(estimation);
  const [texte, setTexte] = useState("");
  // Cloisonnement : l'artisan ne voit QUE son propre fil.
  const messages = useMemo(() => est.messages.filter((m) => m.artisanNom === moi.nom), [est, moi.nom]);

  const envoyer = () => {
    if (!texte.trim()) return;
    const next = envoyerMessageArtisan(est.numero, moi.nom, texte);
    if (next) setEst({ ...next });
    setTexte("");
    onSent();
  };

  return (
    <Dialog open onClose={onClose} title={`Échange — ${est.nomProjet}`} className="max-w-lg">
      <div className="max-h-80 space-y-3 overflow-y-auto pr-1">
        {messages.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">Aucun message. Écrivez au partenaire.</p>
        ) : (
          messages.map((m) => {
            const moiMsg = m.auteurNom === moi.nom;
            return (
              <div key={m.id} className={`flex ${moiMsg ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm ${moiMsg ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-800"}`}>
                  {!moiMsg && <p className="mb-0.5 text-xs font-semibold text-brand-700">{m.auteur === "partenaire" ? "Partenaire" : m.auteurNom}</p>}
                  {m.texte && <p className="whitespace-pre-wrap">{m.texte}</p>}
                  {m.pieces.map((pj) => (
                    <span key={pj.id} className={`mt-1 flex items-center gap-1 rounded px-2 py-1 text-xs ${moiMsg ? "bg-brand-500/60" : "bg-white"}`}>📎 {pj.nom}</span>
                  ))}
                </div>
              </div>
            );
          })
        )}
      </div>
      <div className="mt-3 flex items-end gap-2">
        <Textarea className="min-h-12 flex-1" placeholder="Votre message au partenaire…" value={texte} onChange={(e) => setTexte(e.target.value)} />
        <Button onClick={envoyer} disabled={!texte.trim()}><Send className="h-4 w-4" /></Button>
      </div>
    </Dialog>
  );
}
