// Fabrique une version de la page en UN SEUL FICHIER : demo/di-egidio-demo.html
//
// Ce fichier s'ouvre d'un double-clic dans un navigateur, sans serveur, sans installation et sans
// connexion : pratique pour montrer la démo sur un autre ordinateur ou la joindre à un message privé.
// Tout y est incorporé : styles, scripts, polices, photos du film.
//
// Usage : npm run autonome   (lance d'abord le build, puis ce script)
//
// Attention : le fichier contient les photos de Di Egidio. Il reste hors du dépôt Git (dossier demo/
// ignoré) et ne doit pas être mis en ligne publiquement sans l'accord de l'entreprise.
// Les pages « Mentions légales » et « Confidentialité » ne sont pas incluses dans ce fichier.

import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rolldown } from 'rolldown';
import sharp from 'sharp';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(racine, 'dist');
const sortie = join(racine, 'demo', 'di-egidio-demo.html');

/** Taille et qualité des images incorporées : un peu plus légères que celles du site, pour un fichier raisonnable. */
const PHOTOS = { desktop: { largeur: 1600, qualite: 74 }, mobile: { largeur: 1080, qualite: 72 } };
const AFFICHES = { desktop: { largeur: 1280, qualite: 62 }, mobile: { largeur: 600, qualite: 62 } };

if (!existsSync(join(dist, 'index.html'))) {
  console.error('Le dossier dist/ est absent : lancer « npm run build » avant ce script.');
  process.exit(1);
}

const TYPES = { webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png', svg: 'image/svg+xml', woff2: 'font/woff2' };
const enDonnees = (tampon, extension) => `data:${TYPES[extension]};base64,${tampon.toString('base64')}`;

/** Réduit une image WebP avant de l'incorporer. */
async function alleger(fichier, { largeur, qualite }) {
  return sharp(fichier).resize({ width: largeur, withoutEnlargement: true }).webp({ quality: qualite }).toBuffer();
}

let html = await readFile(join(dist, 'index.html'), 'utf8');

// ---------------------------------------------------------------- Scripts : un seul bloc, dans la page
const balise = /<script type="module" src="([^"]+)"><\/script>/g;
const entrees = [...html.matchAll(balise)].map((m) => m[1]);
html = html.replace(balise, '');
const atelier = join(tmpdir(), `di-egidio-autonome-${process.pid}`);
await mkdir(atelier, { recursive: true });
const entree = join(atelier, 'entree.js');
// On importe les scripts dans l'ordre de la page ; le regroupeur suit ensuite leurs dépendances.
await writeFile(entree, entrees.map((src) => `import ${JSON.stringify(pathToFileURL(join(dist, src)).href)};`).join('\n'));
const lot = await rolldown({ input: entree, logLevel: 'silent' });
const { output } = await lot.generate({ format: 'iife' });
await lot.close();
await rm(atelier, { recursive: true, force: true });
const programme = output[0].code.replaceAll('</script', '<\\/script');

// ---------------------------------------------------------------- Polices
html = html.replace(/url\((\/_astro\/[^)]+\.woff2)\)/g, (tout, chemin) => `url(${enDonnees(readFileSync(join(dist, chemin)), 'woff2')})`);
// Les variantes .woff ne servent qu'aux très vieux navigateurs : on les retire.
html = html.replace(/,url\(\/_astro\/[^)]+\.woff\)\s*format\("woff"\)/g, '');

// ---------------------------------------------------------------- Images de la page (affiches, bandes, icône)
// Plus rien à précharger : tout est déjà dans le fichier.
html = html.replace(/<link rel="preload"[^>]*>/g, '');
const references = [...new Set([...html.matchAll(/(?:src|srcset|href)="(\/[^"]+\.(webp|svg))"/g)].map((m) => m[1]))];
for (const chemin of references) {
  const fichier = join(dist, chemin);
  if (!existsSync(fichier)) continue;
  const extension = chemin.split('.').pop();
  const affiche = chemin.match(/^\/posters\/(desktop|mobile)\//);
  const tampon = affiche ? await alleger(fichier, AFFICHES[affiche[1]]) : await readFile(fichier);
  html = html.replaceAll(`"${chemin}"`, `"${enDonnees(tampon, extension)}"`);
}

// ---------------------------------------------------------------- Photos du film
// Le lecteur du film demande ses photos par fetch('/photos/…'). Ici elles sont dans la page :
// on répond à ces demandes sans passer par le réseau.
const photos = {};
for (const jeu of Object.keys(PHOTOS)) {
  const dossier = join(dist, 'photos', jeu);
  for (const nom of (await readdir(dossier)).filter((n) => n.endsWith('.webp')).sort()) {
    photos[`/photos/${jeu}/${nom}`] = (await alleger(join(dossier, nom), PHOTOS[jeu])).toString('base64');
  }
}
const reserve = `<script>
(function () {
  var photos = ${JSON.stringify(photos)};
  var reseau = window.fetch;
  window.fetch = function (adresse) {
    var donnees = typeof adresse === 'string' ? photos[adresse] : undefined;
    if (!donnees) return reseau ? reseau.apply(this, arguments) : Promise.reject(new Error('hors ligne'));
    var binaire = atob(donnees);
    var octets = new Uint8Array(binaire.length);
    for (var i = 0; i < binaire.length; i++) octets[i] = binaire.charCodeAt(i);
    return Promise.resolve(new Response(new Blob([octets], { type: 'image/webp' })));
  };
})();
</script>`;

html = html.replace('</body>', `${reserve}\n<script type="module">\n${programme}\n</script>\n</body>`);

await mkdir(dirname(sortie), { recursive: true });
await writeFile(sortie, html);
const mo = (Buffer.byteLength(html) / 1048576).toFixed(1);
console.log(`Fichier autonome prêt : demo/di-egidio-demo.html (${mo} Mo, ${Object.keys(photos).length} photos incorporées).`);
