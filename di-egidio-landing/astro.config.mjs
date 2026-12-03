// Configuration Astro : site statique, aucune dépendance serveur.
import { defineConfig } from 'astro/config';

export default defineConfig({
  // Adresse publique du site (utilisée pour l'adresse canonique et l'image de partage).
  // À définir dans la variable d'environnement PUBLIC_SITE_URL au moment du déploiement.
  site: process.env.PUBLIC_SITE_URL || undefined,
  output: 'static',
  compressHTML: true,
  devToolbar: { enabled: false },
  // Feuilles de style petites (une dizaine de Ko) : intégrées à la page, aucune requête bloquante.
  build: { inlineStylesheets: 'always' },
});
