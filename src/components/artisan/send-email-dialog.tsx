"use client";

/**
 * Envoi du devis (ou de tout document) par e-mail depuis l'interface artisan.
 * Mode démo : ouvre le client mail (mailto:) et journalise l'envoi.
 * Production : envoi serveur (Resend/SMTP) avec PDF joint + table document_sends.
 */
import { useEffect, useState } from "react";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Textarea } from "@/components/ui/input";

export function SendEmailDialog({
  open,
  onClose,
  defaultSubject,
  defaultBody,
  defaultTo = "",
  onSent,
}: {
  open: boolean;
  onClose: () => void;
  defaultSubject: string;
  defaultBody: string;
  defaultTo?: string;
  onSent?: () => void;
}) {
  const [to, setTo] = useState(defaultTo);
  const [subject, setSubject] = useState(defaultSubject);
  const [body, setBody] = useState(defaultBody);

  useEffect(() => {
    if (open) {
      setTo(defaultTo);
      setSubject(defaultSubject);
      setBody(defaultBody);
    }
  }, [open, defaultTo, defaultSubject, defaultBody]);

  const send = () => {
    const log = JSON.parse(localStorage.getItem("pmt-emails-envoyes") ?? "[]");
    log.push({ to, subject, sentAt: new Date().toISOString() });
    localStorage.setItem("pmt-emails-envoyes", JSON.stringify(log));
    window.location.href = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    onSent?.();
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Envoyer par e-mail"
      className="max-w-lg"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Annuler</Button>
          <Button onClick={send} disabled={!to.trim()}>
            <Send className="h-4 w-4" /> Envoyer
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div>
          <Label>Destinataire</Label>
          <Input type="email" value={to} placeholder="client@email.fr" onChange={(e) => setTo(e.target.value)} />
        </div>
        <div>
          <Label>Objet</Label>
          <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
        </div>
        <div>
          <Label>Message</Label>
          <Textarea className="min-h-32" value={body} onChange={(e) => setBody(e.target.value)} />
        </div>
        <p className="text-xs text-slate-400">
          Le document au format PDF est joint à l'envoi (en production — ici, votre client
          de messagerie s'ouvre avec le message pré-rempli).
        </p>
      </div>
    </Dialog>
  );
}
