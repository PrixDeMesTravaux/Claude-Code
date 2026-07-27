"use client";

/**
 * Service du devis artisan : conversion d'une demande plateforme acceptée en
 * brouillon recalculable (logique v1 : la ligne conserve tout son contexte de
 * calcul), persistance locale en mode démo (table erp_quotes en production).
 */
import { surfacesParDefaut, computePieceMetrics, flagsForfait } from "@/calculateur/artisan";
import { findOuvrageById } from "@/services/bibliotheque";
import type { Quote, ValidationDoc } from "@/types";
import type { DevisArtisan, LigneDevisArtisan, PieceDevis } from "@/types/artisan";

const DRAFT_KEY = "pmt-artisan-devis-v2";
export const LEGACY_DRAFT_KEY = "pmt-artisan-draft";

export function loadDevisArtisan(): { devis: DevisArtisan; validationDoc: ValidationDoc | null } | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (raw) return JSON.parse(raw);
    // Conversion d'un brouillon ancien format (devis plateforme brut)
    const legacy = localStorage.getItem(LEGACY_DRAFT_KEY);
    if (legacy) {
      const parsed = JSON.parse(legacy);
      if (parsed?.quote) {
        const converted = {
          devis: devisDepuisDemande(parsed.quote),
          validationDoc: parsed.validationDoc ?? null,
        };
        saveDevisArtisan(converted.devis, converted.validationDoc);
        return converted;
      }
    }
  } catch {
    // brouillon illisible
  }
  return null;
}

export function saveDevisArtisan(devis: DevisArtisan, validationDoc: ValidationDoc | null) {
  localStorage.setItem(DRAFT_KEY, JSON.stringify({ devis, validationDoc }));
}

export function clearDevisArtisan() {
  localStorage.removeItem(DRAFT_KEY);
  localStorage.removeItem(LEGACY_DRAFT_KEY);
}

/**
 * Devis plateforme accepté → brouillon artisan.
 *
 * - Les pièces du projet client deviennent les pièces du devis (dimensions
 *   préservées → recalcul possible).
 * - Chaque ligne conserve : pièces concernées (roomIds), bases de calcul
 *   (donnees_calcul / unite_calcul_fourniture), surfaces présélectionnées
 *   déduites de la base de calcul, fourniture incluse selon type_forfait ET
 *   le mode de la demande (pose seule ⇒ fourniture désactivée).
 * - Le prix de départ est celui du devis plateforme (quantité + PU) : le
 *   brouillon démarre du chiffrage diffusé ; toute modification de pièces,
 *   surfaces ou fourniture reprice via la formule artisan (MO × temps).
 * - Un titre de section est inséré par corps d'état (lignes v1 titre/ligne).
 */
export function devisDepuisDemande(quote: Quote): DevisArtisan {
  const pieces: PieceDevis[] = quote.project.rooms.map((room) => ({
    id: room.id,
    nom: room.name || "Pièce",
    type: room.type,
    longueur: room.length,
    largeur: room.width,
    hauteur: room.height,
    ...computePieceMetrics({ longueur: room.length, largeur: room.width, hauteur: room.height }),
  }));

  const poseSeule = quote.project.supply_install === "pose_seule";
  const lignes: LigneDevisArtisan[] = [];
  let counter = 0;

  for (const group of quote.groupsByMetier) {
    lignes.push({
      id: `titre-${counter++}`,
      type: "titre",
      designation: group.label,
      quantite: 0,
      unite: "u",
      prix_unitaire: 0,
      prix_total: 0,
      tva_rate: 0,
      pieces_concernees: [],
      types_surface: [],
      inclure_fourniture: false,
    });

    for (const line of group.lines) {
      const ouvrage = findOuvrageById(line.ouvrageId);
      const flags = flagsForfait(ouvrage?.type_forfait ?? null);
      const inclureFourniture = poseSeule
        ? false
        : line.fournitureHt > 0 || flags.inclureFournitureDefaut;

      // PU dérivé du TOTAL plateforme (pose + fourniture) : les bases de
      // quantité pose/fourniture peuvent différer, seul totalHt fait foi.
      // Non arrondi pour que quantité × PU == total plateforme au centime.
      const prixUnitaire = line.quantity > 0 ? line.totalHt / line.quantity : line.unitPriceHt;

      lignes.push({
        id: `ligne-${counter++}`,
        type: "ligne",
        designation: line.designation,
        description: line.description ?? undefined,
        quantite: line.quantity,
        unite: line.unit,
        prix_unitaire: prixUnitaire,
        prix_total: line.totalHt,
        tva_rate: Math.round(line.vatRate * 1000) / 10, // 0.1 → 10
        metier: line.metier,
        categorie: line.categorie ?? undefined,
        pieces_concernees: line.roomIds,
        types_surface: surfacesParDefaut(line.calcBasis.pose),
        donnees_calcul: line.calcBasis.pose,
        unite_calcul_fourniture: line.calcBasis.fourniture,
        type_forfait: ouvrage?.type_forfait ?? null,
        inclure_fourniture: inclureFourniture,
        cout_main_oeuvre: ouvrage?.cout_main_oeuvre ?? 0,
        temps_pose: ouvrage?.temps_pose ?? 0,
        prix_fourniture: ouvrage?.prix_fourniture_unitaire ?? 0,
        prix_ht_unitaire: ouvrage?.prix_unitaire_ht ?? line.unitPriceHt,
        fourniture_label: line.fournitureLabel ?? ouvrage?.fourniture_label ?? null,
        visibilite_fourniture: line.fournitureVisible ?? ouvrage?.visibilite_fourniture ?? false,
        photo_produit: line.photoProduit ?? ouvrage?.photo_produit ?? null,
        ouvrage_id: line.ouvrageId,
        needs_manual_validation: line.needsManualValidation,
      });
    }
  }

  const now = new Date();
  const validite = new Date(now);
  validite.setDate(validite.getDate() + quote.validityDays);

  // Coordonnées client de la demande → fiche client du document (obligatoire
  // sur les documents générés) + adresse du chantier si différente.
  const contact = quote.project.contact;
  const facturation = quote.project.billing_address;
  const site = quote.project.site_address;
  const client =
    contact?.lastName || contact?.firstName || contact?.email
      ? {
          id: `client-demande-${now.getTime().toString(36)}`,
          nom: contact?.lastName ?? "",
          prenom: contact?.firstName ?? "",
          email: contact?.email ?? "",
          telephone: contact?.phone ?? "",
          adresse: facturation?.line1 ?? "",
          codePostal: facturation?.postalCode ?? "",
          ville: facturation?.city ?? "",
        }
      : null;
  const chantierDifferent = Boolean(
    site?.line1 && site.line1 !== facturation?.line1
  );

  return {
    id: `devis-artisan-${now.getTime().toString(36)}`,
    kind: "devis",
    numero: `DEV-${now.getFullYear()}-${String(now.getTime()).slice(-5)}`,
    titre_projet: quote.project.project_name || "Projet",
    client_nom: [contact?.firstName, contact?.lastName].filter(Boolean).join(" "),
    client,
    adresse_chantier: chantierDifferent
      ? { adresse: site?.line1 ?? "", codePostal: site?.postalCode ?? "", ville: site?.city ?? "" }
      : null,
    chantier_identique: !chantierDifferent,
    date_emission: now.toISOString().split("T")[0],
    date_validite: validite.toISOString().split("T")[0],
    statut: "brouillon",
    pieces,
    lignes,
    remise: 0,
    type_remise: "euros",
    tva_rate_defaut: Math.round(quote.vat.rate * 1000) / 10,
    source_quote_number: quote.number,
    prive: false,
    paiements: [],
  };
}

/** Devis artisan vierge (estimation privée — hors diffusion, hors commission). */
export function devisVierge(): DevisArtisan {
  const now = new Date();
  return {
    id: `devis-artisan-${now.getTime().toString(36)}`,
    kind: "devis",
    numero: `DEV-${now.getFullYear()}-${String(now.getTime()).slice(-5)}`,
    titre_projet: "Nouveau devis",
    client: null,
    chantier_identique: true,
    date_emission: now.toISOString().split("T")[0],
    statut: "brouillon",
    pieces: [],
    lignes: [],
    remise: 0,
    type_remise: "euros",
    tva_rate_defaut: 20,
    prive: true,
    paiements: [],
  };
}
