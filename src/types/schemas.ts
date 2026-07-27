/**
 * Schémas Zod de validation des entrées du moteur de chiffrage.
 * Le JSON produit par le formulaire multi-étapes DOIT valider ProjectInputSchema
 * avant d'être transmis au moteur.
 */
import { z } from "zod";

export const OpeningSchema = z.object({
  width: z.number().positive().max(20),
  height: z.number().positive().max(10),
  count: z.number().int().positive().max(50),
  label: z.string().max(120).optional(),
});

export const RoomInputSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(120),
  type: z.string().min(1),
  // Garde-fous d'incohérence (CDC §7.7) : bornes plausibles en mètres.
  length: z.number().positive().max(100),
  width: z.number().positive().max(100),
  height: z.number().min(1).max(10),
  openings: z.array(OpeningSchema).default([]),
  currentState: z.string().max(2000).optional(),
  description: z.string().max(5000).optional(),
  // Sélection moderne (ouvrages cochés + fourniture client) OU forme héritée (ids de scénarios).
  works: z
    .array(
      z.union([
        z.string(),
        z.object({
          scenarioId: z.string().min(1),
          ouvrageIds: z.array(z.string()).default([]),
          customFournitures: z
            .record(
              z.string(),
              z.object({
                label: z.string().max(200).optional(),
                fournisseur: z.string().max(200).optional(),
                reference: z.string().max(120).optional(),
                lien: z.string().max(500).optional(),
                prixHt: z.number().nonnegative(),
              })
            )
            .optional(),
        }),
      ])
    )
    .default([]),
});

export const AddressSchema = z.object({
  line1: z.string().max(200).optional().or(z.literal("")),
  line2: z.string().max(200).optional(),
  postalCode: z.string().max(12).optional().or(z.literal("")),
  city: z.string().max(120).optional().or(z.literal("")),
  country: z.string().max(80).optional(),
});

export const ProjectInputSchema = z.object({
  project_name: z.string().min(1).max(200),
  work_nature: z.enum(["renovation", "construction", "extension"]),
  client_profile: z.enum(["particulier", "entreprise", "collectivite"]),
  supply_install: z.enum(["fourniture_pose", "pose_seule"]),
  dwelling_over_2_years: z.boolean().optional(),
  energy_improvement: z.boolean().optional(),
  billing_address: AddressSchema.partial().default({}),
  site_address: AddressSchema.partial().default({}),
  rooms: z.array(RoomInputSchema).min(1, "Ajoutez au moins une pièce"),
  attachments: z
    .array(
      z.object({
        name: z.string(),
        kind: z.enum(["photo", "plan", "document"]),
      })
    )
    .default([]),
  description: z.string().max(10000).default(""),
  contact: z
    .object({
      firstName: z.string().max(80).optional(),
      lastName: z.string().max(80).optional(),
      email: z.string().email().optional().or(z.literal("")),
      phone: z.string().max(25).optional(),
    })
    .optional(),
});

export type ProjectInputParsed = z.infer<typeof ProjectInputSchema>;

/** Article de la bibliothèque artisan — même logique de calcul que la base (CDC). */
export const ArtisanArticleSchema = z.object({
  libelle: z.string().min(1).max(200),
  description: z.string().max(5000).optional(),
  metier: z.string().min(1),
  unite: z.enum(["u", "m2", "m3", "ml", "fft", "fft_j", "ens", "marche"]),
  prix_vente_ht: z.number().nonnegative(),
  cout_achat: z.number().nonnegative().optional(),
  marge: z.number().optional(),
  donnees_calcul: z.string(),
  unite_calcul_fourniture: z.string(),
  type_forfait: z.enum(["fourniture_et_pose", "fourniture_et_ou_pose"]),
  temps_pose: z.number().nonnegative().optional(),
  cout_main_oeuvre: z.number().nonnegative().optional(),
  tva: z.number().min(0).max(1).optional(),
  actif: z.boolean().default(true),
});
