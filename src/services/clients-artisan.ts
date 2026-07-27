"use client";

/**
 * Fichier clients — section obligatoire pour les artisans ET les partenaires :
 * les coordonnées clients y sont enregistrées et reprises sur tous les
 * documents générés (devis, factures, avoirs, bordereaux).
 *
 * Mode démo : localStorage par rôle. Production : tables erp_contacts
 * (artisan) / clients partenaires, RLS privée.
 */
import type { ClientContact } from "@/types/artisan";

const key = (role: "artisan" | "partenaire") => `pmt-clients-${role}`;

export function chargerClients(role: "artisan" | "partenaire" = "artisan"): ClientContact[] {
  try {
    return JSON.parse(localStorage.getItem(key(role)) ?? "[]");
  } catch {
    return [];
  }
}

export function sauvegarderClient(
  client: Omit<ClientContact, "id"> & { id?: string },
  role: "artisan" | "partenaire" = "artisan"
): { clients: ClientContact[]; client: ClientContact } {
  const clients = chargerClients(role);
  const complet: ClientContact = {
    ...client,
    id: client.id ?? `client-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
  };
  const idx = clients.findIndex((c) => c.id === complet.id);
  const next = idx >= 0 ? clients.map((c) => (c.id === complet.id ? complet : c)) : [complet, ...clients];
  localStorage.setItem(key(role), JSON.stringify(next));
  return { clients: next, client: complet };
}

export function supprimerClient(id: string, role: "artisan" | "partenaire" = "artisan"): ClientContact[] {
  const next = chargerClients(role).filter((c) => c.id !== id);
  localStorage.setItem(key(role), JSON.stringify(next));
  return next;
}

export function nomComplet(c: ClientContact | null | undefined): string {
  if (!c) return "";
  const personne = [c.civilite, c.prenom, c.nom].filter(Boolean).join(" ");
  return c.entreprise ? `${c.entreprise}${personne ? ` — ${personne}` : ""}` : personne;
}

export function adresseComplete(c: ClientContact | null | undefined): string {
  if (!c) return "";
  return [c.adresse, [c.codePostal, c.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ");
}
