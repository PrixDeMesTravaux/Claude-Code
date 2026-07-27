/**
 * Import de la base de prix (JSON exportés des fichiers Excel métiers) vers
 * Supabase. Crée une version de base (price_base_versions) puis insère
 * ouvrages, scénarios, types de pièces — l'historique des versions garantit le
 * déterminisme des devis (§7.7 : même entrées + même version = même devis).
 *
 * Usage :
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npx tsx scripts/import-base-prix.ts
 *
 * (la clé service role est requise : l'import contourne RLS, réservé à l'admin)
 */
import { createClient } from "@supabase/supabase-js";
import ouvrages from "../src/data/ouvrages.json";
import scenarios from "../src/data/scenarios.json";
import roomTypes from "../src/data/room-types.json";

const VERSION_ID = "capibat-v0-2026-06";

async function main() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error("SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont requis.");
    process.exit(1);
  }
  const supabase = createClient(url, key);

  console.log(`Import de la base ${VERSION_ID}…`);

  const { error: vErr } = await supabase.from("price_base_versions").upsert({
    id: VERSION_ID,
    source_files: [
      "Metier_capibat_scenario_v0.xlsx",
      "Matrice Capibat.xlsx",
    ],
    notes: "Import initial depuis les fichiers métiers Capibat v0",
  });
  if (vErr) throw vErr;

  // Ouvrages
  const ouvrageRows = (ouvrages as Record<string, unknown>[]).map((o) => ({
    id: o.id,
    version_id: VERSION_ID,
    phase: o.phase,
    metier: o.metier,
    categorie: o.categorie,
    designation: o.designation ?? "Sans désignation",
    description: o.description,
    unite_calcul: o.unite_calcul,
    prix_unitaire_ht: o.prix_unitaire_ht,
    donnees_calcul: o.donnees_calcul,
    temps_pose: o.temps_pose,
    cout_main_oeuvre: o.cout_main_oeuvre,
    fourniture_label: o.fourniture_label,
    fourniture_url: o.fourniture_url,
    prix_fourniture_unitaire: o.prix_fourniture_unitaire,
    unite_calcul_fourniture: o.unite_calcul_fourniture,
    type_forfait: o.type_forfait,
    visibilite_fourniture: o.visibilite_fourniture,
    photo_produit: o.photo_produit,
    warnings: o.warnings,
  }));
  const { error: oErr } = await supabase.from("ouvrages").upsert(ouvrageRows);
  if (oErr) throw oErr;
  console.log(`  ${ouvrageRows.length} ouvrages importés`);

  // Scénarios + items
  for (const s of scenarios as Record<string, unknown>[]) {
    const { error: sErr } = await supabase.from("scenarios").upsert({
      id: s.id,
      version_id: VERSION_ID,
      name: s.name,
      metiers: s.metiers,
    });
    if (sErr) throw sErr;
    const items = (s.items as Record<string, unknown>[]).map((item, i) => ({
      scenario_id: s.id,
      ouvrage_id: item.ouvrage_ref ?? null,
      payload: item,
      position: i,
    }));
    const { error: iErr } = await supabase.from("scenario_items").insert(items);
    if (iErr) throw iErr;
  }
  console.log(`  ${(scenarios as unknown[]).length} scénarios importés`);

  // Types de pièces
  const rtRows = (roomTypes as Record<string, unknown>[]).map((rt) => ({
    id: rt.id,
    label: rt.label,
    unite: rt.unite,
    coefficient: rt.coefficient,
    categorie: rt.categorie,
    atmosphere: rt.atmosphere,
    remarques: rt.remarques,
    metiers: rt.metiers,
  }));
  const { error: rtErr } = await supabase.from("room_types").upsert(rtRows);
  if (rtErr) throw rtErr;
  console.log(`  ${rtRows.length} types de pièces importés`);

  console.log("Import terminé.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
