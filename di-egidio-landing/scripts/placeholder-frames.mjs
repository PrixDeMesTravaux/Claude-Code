// Génère les images de remplacement du film, en attendant les vraies séquences vidéo.
//
//   npm run frames            toutes les scènes, desktop (1920×1080) et mobile (1080×1920)
//   npm run frames:debug      idem, avec le numéro de scène et d'image incrusté en grand
//   node scripts/placeholder-frames.mjs --scene s03       une seule scène
//   node scripts/placeholder-frames.mjs --format mobile   un seul format
//   node scripts/placeholder-frames.mjs --si-absent       ne fait rien si des images existent déjà
//
// Produit aussi : une affiche fixe par scène (public/posters), les visuels de la scène 6
// (public/realisations) et l'image de partage (public/og-image.jpg).
//
// Les vraies séquences se déposent dans public/frames/desktop et public/frames/mobile avec les
// mêmes noms (s03_0001.webp…). L'option --si-absent garantit qu'elles ne seront jamais écrasées.

import { mkdir, readFile, readdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { cpus } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { FORMATS, rendreSVG } from './film/monde.mjs';
import { composer, tracerMot, TRAIT } from '../src/lib/logotype.mjs';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(racine, 'public');
const donnees = JSON.parse(await readFile(join(racine, 'src/data/scenes.json'), 'utf8'));
const livree = donnees.film.livree;

// --- Options de la ligne de commande
const args = process.argv.slice(2);
const option = (nom) => {
  const i = args.indexOf(nom);
  return i >= 0 ? args[i + 1] : null;
};
const siAbsent = args.includes('--si-absent');
const etiquettes = args.includes('--etiquettes');
const seuleScene = option('--scene');
const seulFormat = option('--format');

const dossierFrames = join(pub, 'frames');
if (siAbsent && existsSync(join(dossierFrames, 'desktop'))) {
  const deja = (await readdir(join(dossierFrames, 'desktop'))).filter((n) => n.endsWith('.webp')).length;
  if (deja > 0) {
    console.log(`Images déjà présentes (${deja} en desktop) : rien à générer.`);
    process.exit(0);
  }
}

const numero = (n, taille = 4) => String(n).padStart(taille, '0');

/** Exécute les tâches par paquets, pour occuper tous les cœurs sans saturer la mémoire. */
async function enParallele(taches, limite = Math.max(2, cpus().length)) {
  let i = 0;
  const ouvrier = async () => {
    while (i < taches.length) await taches[i++]();
  };
  await Promise.all(Array.from({ length: limite }, ouvrier));
}

const debut = Date.now();
const taches = [];
let total = 0;

// --- Séquences : une image par pas de progression, de 0 à 1 inclus
for (const [nomFormat, f] of Object.entries(FORMATS)) {
  if (seulFormat && seulFormat !== nomFormat) continue;
  const dossier = join(dossierFrames, nomFormat);
  if (!seuleScene) await rm(dossier, { recursive: true, force: true });
  await mkdir(dossier, { recursive: true });
  donnees.scenes.forEach((scene, index) => {
    if (seuleScene && seuleScene !== scene.id) return;
    const n = scene.images[nomFormat];
    for (let i = 0; i < n; i++) {
      const T = index + i / (n - 1);
      const marque = etiquettes ? `${numero(index, 2)}-${numero(i + 1)}` : '';
      taches.push(async () => {
        const svg = rendreSVG(T, f, livree, marque);
        await sharp(Buffer.from(svg))
          .webp({ quality: nomFormat === 'mobile' ? 65 : 70, effort: 4 })
          .toFile(join(dossier, `${scene.id}_${numero(i + 1)}.webp`));
        total++;
      });
    }
  });
}

// --- Affiches : une image fixe par scène, pour le mode sans animation et le premier affichage
if (!seuleScene) {
  for (const [nomFormat, f] of Object.entries(FORMATS)) {
    if (seulFormat && seulFormat !== nomFormat) continue;
    const dossier = join(pub, 'posters', nomFormat);
    await mkdir(dossier, { recursive: true });
    donnees.scenes.forEach((scene, index) => {
      taches.push(async () => {
        const svg = rendreSVG(index + scene.affiche, f, livree);
        const large = nomFormat === 'mobile' ? 720 : 1600;
        await sharp(Buffer.from(svg)).resize({ width: large }).webp({ quality: 68 }).toFile(join(dossier, `${scene.id}.webp`));
      });
    });
  }

  // --- Visuels de la scène 6 : six cadrages verticaux tirés du film
  const cadrages = [
    { T: 2.96, x: 0.5 },
    { T: 3.52, x: 0.62 },
    { T: 4.5, x: 0.42 },
    { T: 5.52, x: 0.5 },
    { T: 7.4, x: 0.62 },
    { T: 9.9, x: 0.56 },
  ];
  await mkdir(join(pub, 'realisations'), { recursive: true });
  cadrages.forEach((c, i) => {
    taches.push(async () => {
      const f = FORMATS.desktop;
      const svg = rendreSVG(c.T, f, livree);
      const large = 560;
      const haut = 860;
      const gauche = Math.round(Math.min(f.W - large, Math.max(0, c.x * f.W - large / 2)));
      await sharp(Buffer.from(svg))
        .extract({ left: gauche, top: 200, width: large, height: haut })
        .webp({ quality: 72 })
        .toFile(join(pub, 'realisations', `r${i + 1}.webp`));
    });
  });

  // --- Image de partage (LinkedIn, Facebook) : une image du film et le logotype
  taches.push(async () => {
    const fond = await sharp(Buffer.from(rendreSVG(5.5, FORMATS.desktop, livree)))
      .resize({ width: 1200, height: 630, fit: 'cover', position: 'bottom' })
      .toBuffer();
    const mot = composer('DI EGIDIO');
    const k = 0.9;
    const calque = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
<defs><linearGradient id="v" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a0e14" stop-opacity="0.82"/><stop offset="0.62" stop-color="#0a0e14" stop-opacity="0"/></linearGradient></defs>
<rect width="1200" height="630" fill="url(#v)"/>
<g transform="translate(${70 + 100 * 0.176 * k},70) scale(${k}) skewX(-10)" stroke="#f2f4f5" ${TRAIT}>${tracerMot('DI EGIDIO')}</g>
<rect x="70" y="${70 + 100 * k + 26}" width="${Math.round(mot.largeur * k)}" height="6" fill="${livree.accent}"/>
</svg>`;
    await sharp(fond)
      .composite([{ input: Buffer.from(calque) }])
      .jpeg({ quality: 82, mozjpeg: true })
      .toFile(join(pub, 'og-image.jpg'));
  });
}

console.log(`Génération de ${taches.length} images${etiquettes ? ' (avec étiquettes de contrôle)' : ''}…`);
await enParallele(taches);
console.log(`Terminé : ${total} images de séquence en ${((Date.now() - debut) / 1000).toFixed(1)} s.`);
