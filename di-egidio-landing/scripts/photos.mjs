// Prépare les photos du film à partir des vraies photos de Di Egidio.
//
//   npm run photos              télécharge ce qui manque, puis fabrique toutes les images du site
//   node scripts/photos.mjs --si-absent    ne fait rien si les images existent déjà (dev et build)
//   node scripts/photos.mjs --hors-ligne   ne télécharge rien, travaille avec sources/photos/
//
// Les photos viennent du site public di-egidio.com (liste dans scripts/photos.json). Elles sont
// rangées dans sources/photos/ et NE SONT PAS versionnées : elles appartiennent à Di Egidio et ne
// servent qu'à la présentation privée. On peut aussi y déposer soi-même des fichiers de meilleure
// définition, sous le même nom : ils ne seront jamais écrasés.
//
// Ce que le script fabrique, dans public/ (non versionné non plus) :
//   photos/desktop et photos/mobile   les photos du film, en WebP
//   posters/desktop et posters/mobile une affiche fixe par scène (mode sans animation)
//   og-image.jpg                      l'image de partage
//   photos/logo.png                   le logo, s'il a pu être téléchargé
//   clients/                          les logos des clients, pour la scène 6 uniquement

import { mkdir, readFile, readdir, writeFile, copyFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { decouper, rectangle } from '../src/lib/cadrage.mjs';
import { composer, tracerMot, GRAISSE } from '../src/lib/logotype.mjs';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(racine, 'public');
const sources = join(racine, 'sources', 'photos');
const catalogue = JSON.parse(await readFile(join(racine, 'scripts/photos.json'), 'utf8'));
const donnees = JSON.parse(await readFile(join(racine, 'src/data/scenes.json'), 'utf8'));

const args = process.argv.slice(2);
const siAbsent = args.includes('--si-absent');
const horsLigne = args.includes('--hors-ligne');

/** Largeur des photos du film, par jeu d'images. */
const LARGEURS = { desktop: 1920, mobile: 1440 };
/** Couleur du bas de l'écran en format compact (jeton --bitume). */
const BITUME = '#12161c';
const BAS_COMPACT = donnees.film.basCompact ?? 0.66;

// ---------------------------------------------------------------- 0. Logos des clients (scène 6)
// Étape indépendante des photos : avec --si-absent, elle ne tourne que s'il manque un logo.

const clients = Object.entries(catalogue.clients ?? {}).filter(([id]) => !id.startsWith('_'));
const logoClient = (id) => join(pub, 'clients', `${id}.webp`);
let logosClients = clients.filter(([id]) => existsSync(logoClient(id))).length;
if (!siAbsent || logosClients < clients.length) {
  await mkdir(sources, { recursive: true });
  await mkdir(join(pub, 'clients'), { recursive: true });
  logosClients = 0;
  for (const [id, fichier] of clients) {
    const source = await obtenir(fichier);
    if (!source) continue; // sans logo, la page écrit le nom du client en toutes lettres
    // Fond blanc, marges rognées : tous les logos se posent ensuite de la même façon sur leur plaque.
    await sharp(source).flatten({ background: '#ffffff' }).trim({ background: '#ffffff', threshold: 12 }).webp({ lossless: true }).toFile(logoClient(id));
    logosClients++;
  }
  console.log(`Logos des clients préparés : ${logosClients} sur ${clients.length}.`);
}

if (siAbsent && existsSync(join(pub, 'photos', 'desktop'))) {
  const deja = (await readdir(join(pub, 'photos', 'desktop'))).filter((n) => n.endsWith('.webp')).length;
  if (deja > 0) {
    console.log(`Photos déjà préparées (${deja}) : rien à faire. « npm run photos » pour tout refaire.`);
    process.exit(0);
  }
}

// ---------------------------------------------------------------- 1. Téléchargement

await mkdir(sources, { recursive: true });

/** Télécharge un fichier du site s'il n'est pas déjà dans sources/photos/. Renvoie son chemin, ou null. */
async function obtenir(fichier) {
  const chemin = join(sources, basename(fichier));
  if (existsSync(chemin)) return chemin;
  if (horsLigne) return null;
  try {
    const reponse = await fetch(catalogue.origine + fichier, { headers: { 'user-agent': 'Mozilla/5.0 (preparation des photos)' } });
    if (!reponse.ok) throw new Error(`réponse ${reponse.status}`);
    await writeFile(chemin, Buffer.from(await reponse.arrayBuffer()));
    return chemin;
  } catch (erreur) {
    console.warn(`  ! ${fichier} : téléchargement impossible (${erreur.cause?.code ?? erreur.message})`);
    return null;
  }
}

const chemins = {};
const manquantes = [];
for (const [id, photo] of Object.entries(catalogue.photos)) {
  chemins[id] = await obtenir(photo.fichier);
  if (!chemins[id]) manquantes.push(id);
}
const logo = catalogue.logo ? await obtenir(catalogue.logo) : null;

// ---------------------------------------------------------------- 2. Photos du film

/** Image de remplacement quand une photo manque : la page reste utilisable, le manque se voit. */
function remplacement(id) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1280">
    <rect width="100%" height="100%" fill="#1b2129"/>
    <text x="960" y="620" text-anchor="middle" font-family="sans-serif" font-size="56" fill="#b7c0ca">Photo manquante : ${id}</text>
    <text x="960" y="700" text-anchor="middle" font-family="sans-serif" font-size="32" fill="#6b7786">npm run photos</text>
  </svg>`;
  return sharp(Buffer.from(svg)).jpeg().toBuffer();
}

/** Retouches appliquées aux variantes. */
const TRAITEMENTS = {
  // Tirage ancien : noir et blanc viré au brun, noirs décollés, contraste adouci.
  sepia: (image) => image.grayscale().tint({ r: 196, g: 158, b: 112 }).linear(0.86, 22).modulate({ brightness: 1.02 }),
};

/** Toutes les images de base (photos et variantes), en mémoire : { id: Buffer }. */
const originaux = {};
for (const id of Object.keys(catalogue.photos)) {
  originaux[id] = chemins[id] ? await readFile(chemins[id]) : await remplacement(id);
}
for (const [id, variante] of Object.entries(catalogue.variantes ?? {})) {
  if (id.startsWith('_')) continue;
  const traitement = TRAITEMENTS[variante.traitement];
  if (!traitement || !originaux[variante.base]) throw new Error(`Variante ${id} : base ou traitement inconnu`);
  originaux[id] = await traitement(sharp(originaux[variante.base])).jpeg({ quality: 95 }).toBuffer();
}

for (const [jeu, largeur] of Object.entries(LARGEURS)) {
  const dossier = join(pub, 'photos', jeu);
  await mkdir(dossier, { recursive: true });
  await Promise.all(
    Object.entries(originaux).map(([id, donneesImage]) =>
      sharp(donneesImage)
        .rotate()
        .resize({ width: largeur, withoutEnlargement: true })
        .webp({ quality: jeu === 'desktop' ? 82 : 78, effort: 5 })
        .toFile(join(dossier, `${id}.webp`)),
    ),
  );
}
if (logo) await copyFile(logo, join(pub, 'photos', 'logo.png'));

// ---------------------------------------------------------------- 3. Affiches fixes

/** Extrait d'une photo ce que la caméra montre dans une zone, à la taille demandée. */
async function cadrer(id, camera, pose, largeur, hauteur) {
  const meta = await sharp(originaux[id]).metadata();
  const zone = { x: 0, y: 0, l: largeur, h: hauteur };
  const r = rectangle(meta.width, meta.height, zone, camera, pose);
  // On remonte du rectangle dessiné à la portion de photo visible.
  const k = meta.width / r.l;
  const gauche = Math.min(meta.width - 1, Math.max(0, Math.round(-r.x * k)));
  const haut = Math.min(meta.height - 1, Math.max(0, Math.round(-r.y * k)));
  const l = Math.max(1, Math.min(meta.width - gauche, Math.round(largeur * k)));
  const h = Math.max(1, Math.min(meta.height - haut, Math.round(hauteur * k)));
  return sharp(originaux[id]).extract({ left: gauche, top: haut, width: l, height: h }).resize(largeur, hauteur, { fit: 'fill' }).toBuffer();
}

/** La photo et la caméra d'une scène à un instant donné (celui de son affiche). */
function instantane(scene, jeu) {
  const plans = scene.plans.map((plan) => ({ ...plan, de: plan.de ?? 0, depart: plan[jeu][0], arrivee: plan[jeu][1] }));
  const pose = scene.pose?.[jeu] ?? [0.5, 0.5];
  if (scene.enchainement) {
    // Galerie : l'affiche montre la photo la plus proche de l'instant demandé.
    const plan = plans[Math.round((scene.affiche ?? 0) * (plans.length - 1))];
    return { photo: plan.photo, camera: plan.depart, pose };
  }
  const visibles = decouper(plans, scene.affiche ?? 0.5);
  const dessus = visibles[visibles.length - 1];
  const plan = plans[dessus.index];
  // Une variante (sépia) n'est montrée que si l'affiche tombe avant la fin du virage.
  const photo = plan.variante && (scene.affiche ?? 0.5) < plan.variante.de ? plan.variante.photo : plan.photo;
  return { photo, camera: dessus.camera, pose };
}

for (const scene of donnees.scenes) {
  if (!scene.plans) continue;
  // Grand format : 1600 × 900, plein cadre.
  {
    const { photo, camera, pose } = instantane(scene, 'desktop');
    await mkdir(join(pub, 'posters', 'desktop'), { recursive: true });
    await sharp(await cadrer(photo, camera, pose, 1600, 900))
      .webp({ quality: 78 })
      .toFile(join(pub, 'posters', 'desktop', `${scene.id}.webp`));
  }
  // Compact : 720 × 1280, la photo en haut, fondue dans le bitume comme dans le film.
  {
    const { photo, camera, pose } = instantane(scene, 'mobile');
    const hauteurPhoto = Math.round(1280 * BAS_COMPACT);
    const fondu = `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="${hauteurPhoto}">
      <defs><linearGradient id="f" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0.62" stop-color="${BITUME}" stop-opacity="0"/><stop offset="1" stop-color="${BITUME}"/>
      </linearGradient></defs><rect width="100%" height="100%" fill="url(#f)"/></svg>`;
    await mkdir(join(pub, 'posters', 'mobile'), { recursive: true });
    await sharp({ create: { width: 720, height: 1280, channels: 3, background: BITUME } })
      .composite([
        { input: await cadrer(photo, camera, pose, 720, hauteurPhoto), left: 0, top: 0 },
        { input: Buffer.from(fondu), left: 0, top: 0 },
      ])
      .webp({ quality: 76 })
      .toFile(join(pub, 'posters', 'mobile', `${scene.id}.webp`));
  }
}

// ---------------------------------------------------------------- 4. Image de partage

{
  const heros = donnees.scenes[0].plans[0];
  const fond = await cadrer(heros.photo, heros.desktop[1], [0.66, 0.5], 1200, 630);
  const mot = composer('DI EGIDIO');
  const echelle = 0.62;
  const habillage = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
    <defs><linearGradient id="v" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#0a0e14" stop-opacity="0.94"/><stop offset="0.48" stop-color="#0a0e14" stop-opacity="0.7"/><stop offset="0.8" stop-color="#0a0e14" stop-opacity="0"/>
    </linearGradient></defs>
    <rect width="100%" height="100%" fill="url(#v)"/>
    <g transform="translate(72,250) scale(${echelle}) skewX(-10)" fill="none" stroke="#f2f4f5" stroke-width="${GRAISSE}" stroke-linejoin="miter">${tracerMot('DI EGIDIO')}</g>
    <rect x="72" y="${250 + 100 * echelle + 34}" width="${Math.round(mot.largeur * echelle)}" height="6" fill="#ffc400"/>
  </svg>`;
  await sharp(fond)
    .composite([{ input: Buffer.from(habillage), left: 0, top: 0 }])
    .jpeg({ quality: 84 })
    .toFile(join(pub, 'og-image.jpg'));
}

// ---------------------------------------------------------------- Bilan

const total = Object.keys(catalogue.photos).length;
console.log(`Photos préparées : ${total - manquantes.length} sur ${total}${logo ? ', logo compris' : ', sans le logo'}.`);
if (manquantes.length) {
  console.warn(`Photos manquantes : ${manquantes.join(', ')}.`);
  console.warn('Une image grise les remplace. Vérifiez la connexion puis relancez « npm run photos »,');
  console.warn('ou déposez les fichiers à la main dans sources/photos/ (noms dans scripts/photos.json).');
}
