// Moteur de dessin des images de remplacement.
// Le film est une fonction continue d'un temps T : T = numéro de scène + progression (0 à 1).
// La dernière image de la scène N (T = N + 1) est donc identique à la première de la scène N + 1 :
// le raccord est exact, comme l'exigera la production des vraies vidéos.
//
// Tout est dessiné en SVG puis converti en WebP par placeholder-frames.mjs.
// Aucun texte n'est écrit dans les images : le lettrage « DI EGIDIO » des remorques est un tracé.

import { composer, tracerMot, TRAIT } from '../../src/lib/logotype.mjs';

// ---------------------------------------------------------------------------
// Formats
// ---------------------------------------------------------------------------

/** solY : hauteur de la route à l'écran. e : échelle du monde (pixels écran par unité monde). */
export const FORMATS = {
  desktop: { nom: 'desktop', W: 1920, H: 1080, solY: 740, e: 1 },
  mobile: { nom: 'mobile', W: 1080, H: 1920, solY: 900, e: 0.8 },
};

/** Position du site de Foetz dans le monde (loin du reste : on y arrive après la scène de cabine). */
const FOETZ = 30000;
/** Couleur de l'écran quand la caméra entre dans la cabine (fin scène 7, début scène 8). */
const SOMBRE = '#070a11';
/** Couleur de l'éblouissement du soleil (fin scène 8, début scène 9). */
const ECLAT = '#ffd9a3';
const BITUME = '#12161c';

// ---------------------------------------------------------------------------
// Outils
// ---------------------------------------------------------------------------

const lerp = (a, b, t) => a + (b - a) * t;
const borne = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lisse = (a, b, x) => {
  const t = borne((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const hasard = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const n1 = (v) => Math.round(v * 10) / 10;
const rvb = (hex) => {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
};
const mel = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const css = (c) => `rgb(${c.map((v) => Math.round(borne(v, 0, 255))).join(',')})`;

/** Interpole une valeur le long d'une liste de clés [[T, valeur], …]. */
function piste(cles, T, adoucir = true) {
  if (T <= cles[0][0]) return cles[0][1];
  for (let i = 1; i < cles.length; i++) {
    if (T <= cles[i][0]) {
      const [t0, v0] = cles[i - 1];
      const [t1, v1] = cles[i];
      let k = (T - t0) / (t1 - t0 || 1);
      if (adoucir) k = k * k * (3 - 2 * k);
      return typeof v0 === 'number' ? lerp(v0, v1, k) : v0.map((v, j) => lerp(v, v1[j], k));
    }
  }
  return cles[cles.length - 1][1];
}

const R = (x, y, w, h, fill, extra = '') =>
  `<rect x="${n1(x)}" y="${n1(y)}" width="${n1(w)}" height="${n1(h)}" fill="${fill}" ${extra}/>`;

// ---------------------------------------------------------------------------
// Heures du jour
// ---------------------------------------------------------------------------

const HEURES = {
  aube: { ciel: ['#46507c', '#d99673', '#f9d7a2'], amb: [0.84, 0.78, 0.8], soleil: [0.26, 1.0], astre: '#ffe0a8', etoiles: 0, halo: 0.8 },
  matin: { ciel: ['#4a8dd0', '#9bcbee', '#e7f2f7'], amb: [1, 1, 1], soleil: [0.2, 0.5], astre: '#fff7dc', etoiles: 0, halo: 0.5 },
  jour: { ciel: ['#2e7dce', '#7dbbec', '#dbeefa'], amb: [1, 1, 1], soleil: [0.34, 0.2], astre: '#fffbea', etoiles: 0, halo: 0.35 },
  doree: { ciel: ['#3f6fae', '#efa862', '#ffdda8'], amb: [1, 0.87, 0.71], soleil: [0.78, 0.74], astre: '#ffd684', etoiles: 0, halo: 0.9 },
  crepuscule: { ciel: ['#151c49', '#5a3f77', '#d7704f'], amb: [0.5, 0.46, 0.6], soleil: [0.86, 1.08], astre: '#ff9c64', etoiles: 0.35, halo: 0.7 },
  nuit: { ciel: ['#04060d', '#0a1124', '#16213d'], amb: [0.2, 0.24, 0.38], soleil: [0.9, 1.4], astre: '#ff9c64', etoiles: 1, halo: 0 },
  couchant: { ciel: ['#2c2f6c', '#d7644c', '#ffc66f'], amb: [0.94, 0.75, 0.62], soleil: [0.8, 0.9], astre: '#ffbb62', etoiles: 0, halo: 1 },
  couchantTard: { ciel: ['#20224f', '#b8504a', '#f7a65c'], amb: [0.78, 0.6, 0.56], soleil: [0.82, 1.0], astre: '#ffa552', etoiles: 0.12, halo: 0.9 },
};

const CLES_HEURE = [
  [0, 'aube'], [1, 'aube'], [2, 'matin'], [3, 'jour'], [5.2, 'jour'], [6, 'doree'],
  [6.5, 'crepuscule'], [7, 'nuit'], [8.999, 'nuit'], [9, 'couchant'], [10, 'couchantTard'],
];

function heure(T) {
  let i = 1;
  while (i < CLES_HEURE.length - 1 && T > CLES_HEURE[i][0]) i++;
  const [t0, a] = CLES_HEURE[i - 1];
  const [t1, b] = CLES_HEURE[i];
  const k = lisse(t0, t1, T);
  const A = HEURES[a];
  const B = HEURES[b];
  return {
    ciel: A.ciel.map((c, j) => mel(rvb(c), rvb(B.ciel[j]), k)),
    amb: mel(A.amb, B.amb, k),
    soleil: mel(A.soleil, B.soleil, k),
    astre: mel(rvb(A.astre), rvb(B.astre), k),
    etoiles: lerp(A.etoiles, B.etoiles, k),
    halo: lerp(A.halo, B.halo, k),
  };
}

/** Fabrique les fonctions d'étalonnage : lumière ambiante, puis virage sépia. */
function etalonnage(sepia, amb) {
  const virer = (c) => {
    if (sepia <= 0) return c;
    const L = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
    return mel(c, [L * 1.06 + 20, L * 0.9 + 10, L * 0.66 + 4], sepia);
  };
  /** Couleur d'un objet éclairé par l'ambiance. emissif = source de lumière, non assombrie. */
  const g = (hex, emissif = false) => {
    let c = typeof hex === 'string' ? rvb(hex) : hex;
    if (!emissif) c = c.map((v, i) => v * amb[i]);
    return css(virer(c));
  };
  g.brut = (hex, emissif = false) => {
    let c = typeof hex === 'string' ? rvb(hex) : hex;
    if (!emissif) c = c.map((v, i) => v * amb[i]);
    return virer(c);
  };
  g.ciel = (c) => css(virer(c));
  g.cielBrut = (c) => virer(c);
  return g;
}

// ---------------------------------------------------------------------------
// Mouvement du camion et de la caméra
// ---------------------------------------------------------------------------

/** Longueur du camion selon le morphing (0 = camion de 1973, 1 = ensemble articulé d'aujourd'hui). */
const longueurCamion = (m) => lerp(505, 1010, m);

function cinematique(T, f) {
  const mobile = f.nom === 'mobile';
  let xc; // centre du camion dans le monde
  let camX;
  if (T < 8.5) {
    const a = T <= 3 ? 0 : T <= 4 ? 3900 * lisse(3, 4, T) : 3900;
    const b = T > 5 ? 5200 * (T - 5) : 0;
    xc = a + b;
    const dec = mobile
      ? piste([[0, 0], [3, 0], [3.4, 110], [4, -235], [5, -235], [5.3, 40], [8, 40]], T)
      : piste([[0, -330], [3, -330], [3.5, -120], [4, -200], [5, -200], [5.3, 140], [8, 140]], T);
    camX = xc + dec;
  } else {
    const k = borne((T - 9) / 0.74);
    const eo = 1 - Math.pow(1 - k, 3);
    xc = FOETZ - 1500 * (1 - eo);
    camX = FOETZ + (mobile ? lerp(-420, 0, eo) : lerp(-760, -330, eo));
  }
  const m = lisse(2.08, 2.92, T);
  return { xc, camX, m, dist: xc };
}

// ---------------------------------------------------------------------------
// Éléments de décor
// ---------------------------------------------------------------------------

function defs(f, h, g) {
  const [c0, c1, c2] = h.ciel.map((c) => g.ciel(c));
  const astre = g.ciel(h.astre);
  return `<defs>
<linearGradient id="gc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c0}"/><stop offset="0.6" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>
<radialGradient id="gh"><stop offset="0" stop-color="${astre}" stop-opacity="0.95"/><stop offset="0.25" stop-color="${astre}" stop-opacity="0.45"/><stop offset="1" stop-color="${astre}" stop-opacity="0"/></radialGradient>
<linearGradient id="gf" gradientUnits="objectBoundingBox" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff0bf" stop-opacity="0.62"/><stop offset="1" stop-color="#fff0bf" stop-opacity="0"/></linearGradient>
<radialGradient id="gr"><stop offset="0" stop-color="#ff3b2f" stop-opacity="0.9"/><stop offset="1" stop-color="#ff3b2f" stop-opacity="0"/></radialGradient>
<radialGradient id="gv" cx="0.5" cy="0.5" r="0.75"><stop offset="0.55" stop-color="#1a0f05" stop-opacity="0"/><stop offset="1" stop-color="#1a0f05" stop-opacity="0.85"/></radialGradient>
<radialGradient id="ge"><stop offset="0" stop-color="${ECLAT}" stop-opacity="1"/><stop offset="0.55" stop-color="${ECLAT}" stop-opacity="0.9"/><stop offset="1" stop-color="${ECLAT}" stop-opacity="0"/></radialGradient>
<linearGradient id="gb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${BITUME}" stop-opacity="0"/><stop offset="1" stop-color="${BITUME}" stop-opacity="1"/></linearGradient>
</defs>`;
}

function ciel(f, h, g, T, camX, hor) {
  const { W } = f;
  let s = R(0, 0, W, hor + 80, 'url(#gc)');
  // Étoiles et lune
  if (h.etoiles > 0.02) {
    for (let i = 0; i < 110; i++) {
      const o = h.etoiles * (0.35 + 0.65 * hasard(i + 77));
      s += `<circle cx="${n1(hasard(i) * W)}" cy="${n1(hasard(i + 500) * hor * 0.92)}" r="${n1(0.8 + hasard(i + 900) * 1.7)}" fill="#fff" opacity="${n1(o)}"/>`;
    }
    const lx = W * 0.2;
    const ly = hor * 0.22;
    s += `<circle cx="${lx}" cy="${ly}" r="${46 * f.e}" fill="#e9edf6" opacity="${n1(h.etoiles)}"/>`;
    s += `<circle cx="${lx + 16 * f.e}" cy="${ly - 8 * f.e}" r="${40 * f.e}" fill="${g.ciel(h.ciel[0])}" opacity="${n1(h.etoiles)}"/>`;
  }
  // Soleil et halo
  const sx = h.soleil[0] * W;
  const sy = h.soleil[1] * hor;
  if (h.halo > 0.02) {
    s += `<circle cx="${n1(sx)}" cy="${n1(sy)}" r="${n1(430 * f.e)}" fill="url(#gh)" opacity="${n1(h.halo)}"/>`;
  }
  if (h.etoiles < 0.9) s += `<circle cx="${n1(sx)}" cy="${n1(sy)}" r="${n1(44 * f.e)}" fill="${g.ciel(h.astre)}" opacity="${n1(1 - h.etoiles)}"/>`;
  // Nuages
  const teinte = g.ciel(mel([255, 255, 255], h.ciel[2], 0.3));
  for (let i = 0; i < 7; i++) {
    const large = W + 700;
    let x = (hasard(i + 40) * large - camX * 0.04 * f.e - T * 22) % large;
    if (x < 0) x += large;
    x -= 350;
    const y = hor * (0.1 + 0.52 * hasard(i + 60));
    const k = (0.7 + hasard(i + 80) * 0.9) * f.e;
    const o = (1 - h.etoiles) * 0.78;
    if (o < 0.03) continue;
    s += `<g opacity="${n1(o)}" fill="${teinte}"><ellipse cx="${n1(x)}" cy="${n1(y)}" rx="${n1(150 * k)}" ry="${n1(26 * k)}"/><ellipse cx="${n1(x - 50 * k)}" cy="${n1(y - 16 * k)}" rx="${n1(70 * k)}" ry="${n1(26 * k)}"/><ellipse cx="${n1(x + 40 * k)}" cy="${n1(y - 24 * k)}" rx="${n1(84 * k)}" ry="${n1(34 * k)}"/></g>`;
  }
  return s;
}

function collines(f, camX, p, base, amp, graine, fill) {
  const { W, H, e } = f;
  const pts = [];
  for (let sx = -48; sx <= W + 48; sx += 48) {
    const u = camX * p + (sx - W / 2) / e;
    const h = amp * (0.55 * Math.sin(u / 620 + graine) + 0.3 * Math.sin(u / 270 + graine * 2.3) + 0.15 * Math.sin(u / 97 + graine * 4.1) + 0.9);
    pts.push(`${sx},${n1(base - h * e)}`);
  }
  return `<polygon fill="${fill}" points="-60,${H} ${pts.join(' ')} ${W + 60},${H}"/>`;
}

// ---------------------------------------------------------------------------
// Camions
// ---------------------------------------------------------------------------

function roue(cx, r, rot, g, opacite = 1) {
  let s = `<g transform="translate(${n1(cx)},${n1(-r)})" opacity="${n1(opacite)}"><circle r="${n1(r)}" fill="${g('#17191d')}"/><circle r="${n1(r * 0.6)}" fill="${g('#b4bac3')}"/><circle r="${n1(r * 0.24)}" fill="${g('#5d6570')}"/><g transform="rotate(${n1((rot * 180) / Math.PI)})" fill="${g('#444b55')}">`;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    s += `<circle cx="${n1(Math.cos(a) * r * 0.42)}" cy="${n1(Math.sin(a) * r * 0.42)}" r="${n1(r * 0.085)}"/>`;
  }
  return s + '</g></g>';
}

const COULEURS_PALETTE = ['#c9a06b', '#b98d58', '#d2d8de', '#c9a06b', '#a9c0d6', '#bf9560'];
function palette(x, y, i, g) {
  const c = COULEURS_PALETTE[i % COULEURS_PALETTE.length];
  return (
    R(x, y - 8, 68, 8, g('#8a6a45')) +
    R(x + 3, y - 62, 62, 54, g(c)) +
    R(x + 3, y - 38, 62, 5, g('#f1f1ee'), 'opacity="0.55"') +
    R(x + 30, y - 62, 6, 54, g('#f1f1ee'), 'opacity="0.35"')
  );
}

/**
 * Le camion, en coordonnées locales : origine à l'arrière, au sol, x vers l'avant, y vers le haut (négatif).
 * m : morphing 1973 → aujourd'hui. Toutes les pièces glissent d'une forme à l'autre, sans déformation.
 */
function camion(g, livree, m, o = {}) {
  const { rot = 0, ouverture = 0, palettes = 0, feux = 0 } = o;
  const Lb = lerp(330, 700, m); // longueur de la caisse
  const yT = -lerp(250, 262, m); // dessus de la caisse
  const anc = 1 - m; // opacité des pièces de 1973
  const dxA = lerp(0, 390, m); // glissement de la cabine ancienne
  const dxM = lerp(-390, 0, m); // glissement du tracteur moderne
  const prim = livree.primaire;
  let s = '';

  // Ombre au sol
  s += `<ellipse cx="${n1(longueurCamion(m) / 2)}" cy="4" rx="${n1(longueurCamion(m) / 2 + 20)}" ry="13" fill="#000" opacity="0.28"/>`;

  // --- Caisse / remorque
  const caisse = css(mel(g.brut('#d8c7a0'), g.brut(livree.caisse), m));
  const arc = 12 * anc;
  s += `<path d="M0,-62 L0,${n1(yT + arc)} Q${n1(Lb / 2)},${n1(yT - arc)} ${n1(Lb)},${n1(yT + arc)} L${n1(Lb)},-62 Z" fill="${caisse}"/>`;
  if (anc > 0.01) {
    // Bâche de 1973 : arceaux, ridelles en bois, lettrage peint
    let a = `<g opacity="${n1(anc)}">`;
    for (let x = 55; x < Lb - 20; x += 55) a += `<path d="M${x},-66 V${n1(yT + 8)}" stroke="${g('#b9a67c')}" stroke-width="3"/>`;
    a += R(-5, -92, Lb + 10, 30, g('#7a4a2b'));
    for (let x = 30; x < Lb; x += 60) a += R(x, -92, 3, 30, g('#5f3820'));
    const mot = composer('DI EGIDIO');
    const k = 0.36;
    a += `<g transform="translate(${n1(Lb / 2 - (mot.largeur * k) / 2)},-205) scale(${k}) skewX(-8)" stroke="${g('#8c2f22')}" ${TRAIT}>${tracerMot('DI EGIDIO')}</g>`;
    s += a + '</g>';
  }
  if (m > 0.01) {
    // Remorque d'aujourd'hui : bandeau de livrée, lettrage
    let n = `<g opacity="${n1(m)}">`;
    n += R(0, -98, Lb, 6, g(livree.accent));
    n += R(0, -92, Lb, 30, g(prim));
    const mot = composer('DI EGIDIO');
    const k = 0.62;
    n += `<g transform="translate(${n1(Lb / 2 - (mot.largeur * k) / 2)},-218) scale(${k}) skewX(-10)" stroke="${g(prim)}" ${TRAIT}>${tracerMot('DI EGIDIO')}</g>`;
    n += R(0, yT, 9, -yT - 62, g('#c3c8cf'));
    n += R(Lb - 9, yT, 9, -yT - 62, g('#c3c8cf'));
    s += n + '</g>';
  }
  if (ouverture > 0.01) {
    // Rideau ouvert : on voit l'intérieur et les palettes déjà chargées
    const x0 = 14;
    const large = ouverture * (Lb - 30);
    s += `<clipPath id="cr"><rect x="${x0}" y="${n1(yT + 12)}" width="${n1(large)}" height="${n1(-yT - 74)}"/></clipPath>`;
    let i2 = R(x0, yT + 12, large, -yT - 74, g('#2a2f38'));
    for (let i = 0; i < palettes; i++) {
      const col = Math.floor(i / 2);
      const niv = i % 2;
      i2 += palette(Lb - 98 - col * 80, -70 - niv * 76, i, g);
    }
    s += `<g clip-path="url(#cr)">${i2}</g>`;
    // Plis du rideau repoussé
    for (let i = 0; i < 4; i++) s += R(x0 + large - 4 + i * 5, yT + 12, 2.5, -yT - 74, g('#c9ced6'));
  }
  // Châssis
  s += R(20, -62, lerp(480, Lb - 20, m), 12, g('#2a2d33'));
  if (m > 0.01) {
    s += `<g opacity="${n1(m)}">${R(Lb - 196, -50, 9, 44, g('#3a3f47'))}${R(Lb - 206, -8, 29, 6, g('#3a3f47'))}${R(290, -36, Lb - 510, 6, g('#b9bec6'))}${R(290, -50, 5, 20, g('#b9bec6'))}${R(Lb - 225, -50, 5, 20, g('#b9bec6'))}</g>`;
  }
  // Feux arrière
  s += R(-6, -60, 10, 20, g('#24272c'));
  s += R(-5, -80, 7, 14, feux > 0.1 ? '#ff3b2f' : g('#a8261f'));
  if (feux > 0.1) s += `<circle cx="-2" cy="-73" r="46" fill="url(#gr)" opacity="${n1(feux * 0.9)}"/>`;

  // --- Roues arrière
  const rA = lerp(30, 27, m);
  s += roue(lerp(95, 110, m), rA, rot, g);
  if (m > 0.01) {
    s += roue(175, 27, rot, g, m) + roue(240, 27, rot, g, m);
  }

  // --- Cabine de 1973
  if (anc > 0.01) {
    let a = `<g opacity="${n1(anc)}" transform="translate(${n1(dxA)},0)">`;
    a += `<path d="M345,-62 L345,-205 Q345,-232 372,-232 L455,-232 Q478,-232 486,-210 L500,-150 L503,-80 Q503,-62 488,-62 Z" fill="${g('#3f6f9f')}"/>`;
    a += `<path d="M345,-128 L502,-128 L503,-104 L345,-104 Z" fill="${g('#e9dfc8')}"/>`;
    a += `<path d="M395,-220 L455,-220 Q470,-220 475,-206 L486,-160 L395,-160 Z" fill="${g('#1c2738')}"/>`;
    a += `<path d="M402,-214 L430,-214 L418,-166 L402,-166 Z" fill="#fff" opacity="0.12"/>`;
    a += R(388, -160, 3, 94, g('#2f5680'));
    a += `<circle cx="496" cy="-92" r="10" fill="${feux > 0.1 ? '#fff3c4' : g('#f3ecd6')}"/>`;
    a += R(478, -72, 34, 12, g('#cfd3d6'), 'rx="4"');
    a += `<path d="M392,-62 A40,40 0 0 1 472,-62 Z" fill="${g('#24272c')}"/>`;
    s += a + '</g>';
  }
  // --- Tracteur d'aujourd'hui
  if (m > 0.01) {
    let n = `<g opacity="${n1(m)}" transform="translate(${n1(dxM)},0)">`;
    n += R(640, -58, 362, 14, g('#2a2d33'));
    n += R(772, -54, 82, 32, g('#aab2bc'), 'rx="9"');
    n += `<path d="M648,-58 A44,44 0 0 1 732,-58 Z" fill="${g('#1d2025')}"/>`;
    n += `<path d="M748,-250 L748,-257 Q840,-292 925,-263 L958,-250 Z" fill="${g(css(mel(rvb(prim), [255, 255, 255], 0.14)))}"/>`;
    n += `<path d="M735,-62 L735,-236 Q735,-250 750,-250 L958,-250 Q974,-250 980,-236 L1001,-166 L1005,-82 Q1005,-62 990,-62 Z" fill="${g(prim)}"/>`;
    n += R(735, -122, 150, 7, g(livree.accent));
    const vitre = feux > 0.1 ? '#1a2538' : g('#16202f');
    n += `<path d="M872,-232 L957,-232 L978,-164 L978,-150 L872,-150 Z" fill="${vitre}"/>`;
    n += `<path d="M880,-226 L912,-226 L896,-156 L880,-156 Z" fill="#fff" opacity="0.1"/>`;
    n += `<path d="M962,-234 L984,-234 L1003,-170 L998,-166 Z" fill="${vitre}"/>`;
    n += `<path d="M864,-150 V-70 M792,-236 V-70" stroke="${g(css(mel(rvb(prim), [0, 0, 0], 0.28)))}" stroke-width="3" fill="none"/>`;
    n += R(878, -62, 84, 24, g('#1d2025'), 'rx="4"');
    n += `<path d="M888,-58 A44,44 0 0 1 972,-58 Z" fill="${g('#1d2025')}"/>`;
    n += R(962, -62, 50, 26, g('#1c1f24'), 'rx="7"');
    n += R(992, -94, 14, 17, feux > 0.1 ? '#fff3c4' : g('#e9edf2'), 'rx="3"');
    n += R(985, -228, 9, 40, g('#15171a'), 'rx="3"');
    if (feux > 0.1) {
      for (const x of [770, 830, 890, 940]) n += R(x, -256, 9, 5, '#ffb22e');
    }
    s += n + '</g>';
    s += roue(690 + dxM, 29, rot, g, m);
  }
  // Roue avant (commune aux deux époques)
  s += roue(lerp(430, 930, m), lerp(30, 29, m), rot, g);
  // Feux de gabarit de la remorque, la nuit
  if (feux > 0.1 && m > 0.5) {
    for (let x = 60; x < Lb; x += 128) s += R(x, -66, 10, 4, '#ffb22e');
  }
  return s;
}

/** Camion vu de face, pour la flotte alignée. */
function camionFace(g, livree, i) {
  const prim = livree.primaire;
  let s = `<ellipse cx="0" cy="2" rx="74" ry="9" fill="#000" opacity="0.25"/>`;
  s += R(-62, -262, 124, 222, g(livree.caisse), 'rx="6"');
  s += R(-54, -36, 20, 36, g('#17191d'), 'rx="6"') + R(34, -36, 20, 36, g('#17191d'), 'rx="6"');
  s += `<path d="M-50,-232 Q0,-274 50,-232 Z" fill="${g(css(mel(rvb(prim), [255, 255, 255], 0.14)))}"/>`;
  s += R(-56, -236, 112, 196, g(prim), 'rx="14"');
  s += R(-48, -214, 96, 10, g('#14171b'), 'rx="4"');
  s += R(-46, -206, 92, 58, g('#16202f'), 'rx="8"');
  s += `<path d="M-40,-200 L-14,-200 L-28,-154 L-40,-154 Z" fill="#fff" opacity="0.1"/>`;
  s += R(-36, -130, 72, 54, g('#15181c'), 'rx="6"');
  for (let k = 0; k < 3; k++) s += R(-30, -120 + k * 15, 60, 4, g('#3b424c'));
  s += R(-50, -74, 22, 15, g('#eef1f5'), 'rx="4"') + R(28, -74, 22, 15, g('#eef1f5'), 'rx="4"');
  s += R(-58, -56, 116, 22, g('#23262b'), 'rx="6"');
  s += R(-14, -52, 28, 11, g('#f1f1ee'), 'rx="2"');
  s += R(-71, -200, 10, 42, g('#15171a'), 'rx="3"') + R(61, -200, 10, 42, g('#15171a'), 'rx="3"');
  if (i % 4 === 2) s += R(-56, -146, 112, 6, g(livree.accent));
  return s;
}

function chariot(g, livree, levee, charge, i) {
  let s = `<ellipse cx="80" cy="3" rx="100" ry="8" fill="#000" opacity="0.25"/>`;
  s += `<path d="M22,-72 L32,-152 L98,-152 L102,-72" stroke="${g('#2c3036')}" stroke-width="7" fill="none"/>`;
  s += R(46, -122, 26, 52, g('#2e3440'), 'rx="8"');
  s += `<circle cx="60" cy="-133" r="11" fill="${g('#3a3028')}"/><path d="M48,-136 A12,12 0 0 1 72,-136 Z" fill="${g(livree.accent)}"/>`;
  s += `<path d="M0,-58 Q0,-74 16,-74 L112,-74 L112,-22 L10,-22 Q0,-22 0,-34 Z" fill="${g('#f2a81d')}"/>`;
  s += R(0, -40, 112, 6, g('#2c3036'));
  s += R(112, -176, 11, 170, g('#2c3036'));
  s += R(123, -12 - levee, 66, 6, g('#2c3036'));
  s += R(119, -60 - levee, 6, 54, g('#2c3036'));
  if (charge) s += palette(126, -12 - levee, i, g);
  s += roue(28, 19, 0, g) + roue(92, 17, 0, g);
  return s;
}

// ---------------------------------------------------------------------------
// Bâtiments et accessoires de route
// ---------------------------------------------------------------------------

function hall(g, livree, large, haut, o = {}) {
  const { portes = [], mur = '#d9dde2', enseigne = null, bande = livree.primaire } = o;
  let s = R(0, -haut, large, haut, g(mur));
  for (let x = 60; x < large; x += 60) s += R(x, -haut, 2, haut, '#000', 'opacity="0.06"');
  s += R(0, -haut, large, 40, g(bande));
  s += R(0, -haut - 6, large, 8, g('#8f97a3'));
  for (const x of portes) {
    s += R(x, -208, 220, 208, g('#8d95a1'));
    for (let y = -196; y < -8; y += 24) s += R(x + 6, y, 208, 3, '#000', 'opacity="0.12"');
    s += R(x - 10, -40, 10, 40, g('#2c3036')) + R(x + 220, -40, 10, 40, g('#2c3036'));
  }
  if (enseigne != null) {
    const mot = composer('DI EGIDIO');
    const k = 0.5;
    s += `<g transform="translate(${n1(enseigne - (mot.largeur * k) / 2)},-284) scale(${k}) skewX(-10)" stroke="${g(o.encre || livree.primaire)}" ${TRAIT}>${tracerMot('DI EGIDIO')}</g>`;
  }
  return s;
}

function depotAncien(g) {
  let s = R(0, -250, 1300, 250, g('#bfa98a'));
  s += `<polygon points="-24,-250 650,-345 1324,-250" fill="${g('#7d5b46')}"/>`;
  s += R(0, -40, 1300, 40, g('#a08a6c'));
  for (const x of [110, 520, 930]) {
    s += R(x, -200, 260, 200, g('#6b4b34'));
    for (let k = 1; k < 6; k++) s += R(x + k * 43, -200, 3, 200, '#000', 'opacity="0.18"');
    s += R(x + 127, -200, 6, 200, '#000', 'opacity="0.3"');
  }
  for (const x of [410, 820, 1220]) s += R(x, -190, 60, 70, g('#33414f')) + R(x + 28, -190, 4, 70, g('#bfa98a'));
  const mot = composer('DI EGIDIO');
  const k = 0.3;
  s += R(650 - 150, -246, 300, 40, g('#efe6d2'));
  s += `<g transform="translate(${n1(650 - (mot.largeur * k) / 2)},-241) scale(${k})" stroke="${g('#8c2f22')}" ${TRAIT}>${tracerMot('DI EGIDIO')}</g>`;
  return s;
}

function arbre(g, k, teinte) {
  const c = g(teinte);
  return `${R(-5 * k, -46 * k, 10 * k, 46 * k, g('#4b3a2c'))}<ellipse cx="0" cy="${n1(-84 * k)}" rx="${n1(40 * k)}" ry="${n1(52 * k)}" fill="${c}"/><ellipse cx="${n1(-12 * k)}" cy="${n1(-96 * k)}" rx="${n1(20 * k)}" ry="${n1(26 * k)}" fill="#fff" opacity="0.06"/>`;
}

function eolienne(g, couleur, angle, k) {
  let s = `<path d="M-4,0 L-2,${-210 * k} L2,${-210 * k} L4,0 Z" fill="${couleur}"/>`;
  s += `<g transform="translate(0,${-210 * k}) rotate(${n1(angle)})" fill="${couleur}">`;
  for (let i = 0; i < 3; i++) s += `<path transform="rotate(${i * 120})" d="M-3,0 L0,${-92 * k} L4,0 Z"/>`;
  return s + `</g><circle cx="0" cy="${-210 * k}" r="${5 * k}" fill="${couleur}"/>`;
}

function village(couleur, lumiere, graine) {
  let s = '';
  let x = 0;
  for (let i = 0; i < 9; i++) {
    const w = 46 + hasard(graine + i) * 40;
    const h = 34 + hasard(graine + i + 20) * 30;
    s += `<path d="M${n1(x)},0 V${n1(-h)} L${n1(x + w / 2)},${n1(-h - 22)} L${n1(x + w)},${n1(-h)} V0 Z" fill="${couleur}"/>`;
    if (lumiere > 0.05 && hasard(graine + i + 50) > 0.35) s += R(x + w * 0.3, -h * 0.6, 8, 10, '#ffd27a', `opacity="${n1(lumiere)}"`);
    if (i === 4) s += `<path d="M${n1(x + 6)},0 V-112 L${n1(x + 20)},-170 L${n1(x + 34)},-112 V0 Z" fill="${couleur}"/>`;
    x += w + 2;
  }
  return s;
}

function usine(couleur) {
  let s = '';
  s += R(0, -150, 70, 150, couleur) + `<path d="M-6,-150 L35,-196 L76,-150 Z" fill="${couleur}"/>` + R(26, -250, 18, 60, couleur);
  s += R(120, -210, 54, 210, couleur) + `<ellipse cx="147" cy="-210" rx="27" ry="14" fill="${couleur}"/>`;
  s += `<path d="M70,-120 L120,-190 L120,-176 L70,-106 Z" fill="${couleur}"/>`;
  s += R(210, -280, 16, 280, couleur) + R(250, -236, 13, 236, couleur) + R(300, -90, 190, 90, couleur);
  s += `<path d="M174,-170 L300,-88 L300,-76 L174,-158 Z" fill="${couleur}"/>`;
  for (let i = 0; i < 5; i++) s += R(310 + i * 36, -112, 22, 26, couleur);
  return s;
}

function panneauFrontiere(g) {
  let s = R(-5, -250, 10, 250, g('#8f97a3'));
  s += R(-70, -330, 140, 140, g('#f4f5f6'), 'rx="8"') + R(-63, -323, 126, 126, g('#1f4fa3'), 'rx="5"');
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    s += `<circle cx="${n1(Math.cos(a) * 42)}" cy="${n1(-260 + Math.sin(a) * 42)}" r="5.5" fill="${g('#ffd200')}"/>`;
  }
  s += R(-18, -268, 36, 16, g('#f4f5f6'), 'rx="3"');
  return s;
}

function conteneurs(g) {
  const c = ['#b3472f', '#2f6fa8', '#3c8a5a', '#d08f2a', '#7b8794', '#2f6fa8', '#b3472f'];
  let s = '';
  let i = 0;
  for (let n = 0; n < 3; n++)
    for (let col = 0; col < 4 - n; col++) {
      const x = col * 206 + n * 100;
      s += R(x, -86 * (n + 1), 200, 84, g(c[i++ % c.length]));
      for (let k = 1; k < 10; k++) s += R(x + k * 20, -86 * (n + 1), 2, 84, '#000', 'opacity="0.14"');
    }
  // Portique de manutention
  s += `<path d="M-60,0 V-330 H880 V0 M-60,-300 H880" stroke="${g('#e0a82a')}" stroke-width="14" fill="none"/>`;
  s += R(420, -330, 70, 34, g('#2c3036')) + R(452, -296, 5, 90, g('#2c3036')) + R(424, -208, 60, 10, g('#2c3036'));
  return s;
}

function bennes(g) {
  let s = '';
  const c = ['#2f8f5b', '#2f6fa8', '#2f8f5b', '#c98a2b'];
  for (let i = 0; i < 4; i++) {
    const x = i * 190;
    s += `<path d="M${x},-78 L${x + 170},-78 L${x + 150},0 L${x + 20},0 Z" fill="${g(c[i])}"/>`;
    s += R(x - 4, -86, 178, 10, g('#22262b'));
    s += `<path d="M${x + 24},-86 Q${x + 85},${-120 - hasard(i) * 26} ${x + 150},-86 Z" fill="${g(i % 2 ? '#8b8f95' : '#a58a66')}"/>`;
  }
  s += `<path d="M800,0 L900,-150 L1010,0 Z" fill="${g('#8d8f8c')}"/>`;
  s += `<path d="M900,-150 L1130,-230 L1140,-216 L912,-136 Z" fill="${g('#3a3f47')}"/>` + R(1120, -236, 40, 236, g('#3a3f47'));
  return s;
}

function drapeau(g, type, onde) {
  let s = R(-3, -390, 6, 390, g('#b9bec6'));
  const t = `transform="translate(3,-388) skewY(${n1(onde)})"`;
  if (type === 'fr') s += `<g ${t}>${R(0, 0, 26, 50, g('#21468b'))}${R(26, 0, 26, 50, g('#f4f5f6'))}${R(52, 0, 26, 50, g('#d22b2b'))}</g>`;
  else if (type === 'lu') s += `<g ${t}>${R(0, 0, 78, 17, g('#d22b2b'))}${R(0, 17, 78, 16, g('#f4f5f6'))}${R(0, 33, 78, 17, g('#3fa9e0'))}</g>`;
  else {
    let e = R(0, 0, 78, 50, g('#1f4fa3'));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      e += `<circle cx="${n1(39 + Math.cos(a) * 15)}" cy="${n1(25 + Math.sin(a) * 15)}" r="2.2" fill="${g('#ffd200')}"/>`;
    }
    s += `<g ${t}>${e}</g>`;
  }
  return s;
}

function depotFoetz(g, livree, lumiere, T) {
  // Origine : 1700 unités à gauche du point d'arrêt du camion
  let s = hall(g, livree, 1450, 340, { portes: [120, 440, 760, 1080], mur: '#4a515b' });
  // Bureaux vitrés, plus hauts que la remorque garée devant
  s += R(1450, -372, 560, 372, g('#e3e6ea'));
  s += R(1450, -380, 560, 12, g('#8f97a3'));
  for (let l = 0; l < 4; l++)
    for (let c = 0; c < 8; c++) {
      const allume = hasard(l * 9 + c) < lumiere * 0.9;
      s += R(1474 + c * 66, -350 + l * 80, 48, 50, allume ? '#ffd98a' : g('#33475e'));
    }
  const mot = composer('DI EGIDIO');
  const k = 0.3;
  s += `<g transform="translate(${n1(1730 - (mot.largeur * k) / 2)},-422) scale(${k}) skewX(-10)" stroke="${g('#f4f5f6')}" ${TRAIT}>${tracerMot('DI EGIDIO')}</g>`;
  const onde = Math.sin(T * 40) * 4;
  s += `<g transform="translate(2070,0)">${drapeau(g, 'fr', onde)}</g><g transform="translate(2158,0)">${drapeau(g, 'lu', -onde)}</g><g transform="translate(2246,0)">${drapeau(g, 'eu', onde * 0.7)}</g>`;
  return s;
}

// ---------------------------------------------------------------------------
// Vue extérieure (scènes 0 à 7 et scène 9)
// ---------------------------------------------------------------------------

function exterieur(T, f, livree) {
  const { W, H, e } = f;
  const mobile = f.nom === 'mobile';
  // En grand format, la caméra s'abaisse avant la scène de nuit : le ciel s'ouvre pour le texte et le tracé GPS.
  const solY = f.solY + (mobile || T > 8.5 ? 0 : 140 * e * lisse(6.72, 7.08, T));
  const h = heure(T);
  const sepia = 1 - lisse(1.05, 1.95, T);
  const g = etalonnage(sepia, h.amb);
  const { xc, camX, m, dist } = cinematique(T, f);
  const hor = solY - 150 * e;
  const nuit = h.etoiles;
  const feux = T >= 9 ? 0.75 : lisse(6.25, 6.7, T);
  const X = (wx, p = 1) => W / 2 + (wx - camX) * p * e;
  const vu = (a, b, p = 1) => X(b, p) > -80 && X(a, p) < W + 80;
  const pose = (wx, y, contenu, p = 1, k = 1, extra = '') =>
    `<g transform="translate(${n1(X(wx, p))},${n1(y)}) scale(${n1(e * k * 100) / 100})" ${extra}>${contenu}</g>`;
  const atmos = (hex, k) => css(mel(g.brut(hex), g.cielBrut(h.ciel[1]), k));

  let s = ciel(f, h, g, T, camX, hor);

  // Lointain : collines, éoliennes, silhouettes
  const loin = atmos('#6e8f8a', 0.62);
  s += collines(f, camX, 0.1, hor + 14 * e, (mobile ? 130 : 96), 1.7, loin);
  for (const [wx, n] of [[6500, 3], [9800, 4], [13400, 3], [16800, 3], [FOETZ - 3000, 3]]) {
    if (!vu(wx - 4000, wx + 5000, 0.15)) continue;
    for (let i = 0; i < n; i++) {
      s += pose(wx + i * 620, hor - 20 * e - hasard(wx + i) * 40 * e, eolienne(g, atmos('#e8edf0', 0.45), T * 260 + i * 47 + wx, 0.8), 0.15);
    }
  }
  const silhouette = atmos('#3f4f5c', 0.45);
  for (const [wx, graine] of [[7300, 3], [15600, 11], [FOETZ + 2600, 19]]) {
    if (vu(wx - 1500, wx + 2500, 0.3)) s += pose(wx, hor + 26 * e, village(silhouette, nuit, graine), 0.3);
  }
  if (vu(11000, 14000, 0.3)) s += pose(11800, hor + 30 * e, usine(silhouette), 0.3, 1.1);

  // Collines proches et plaine
  s += collines(f, camX, 0.28, hor + 44 * e, 58, 4.2, atmos('#557f4b', 0.28));
  s += R(0, hor + 58 * e, W, solY - hor, atmos('#7ea653', 0.1));
  s += collines(f, camX, 0.5, hor + 78 * e, 16, 9.1, atmos('#6c9647', 0.06));

  // Arbres (hors des zones de dépôt)
  {
    const pas = 210;
    const p = 0.62;
    const u0 = camX * p - W / 2 / e - 200;
    for (let k = Math.floor(u0 / pas); k * pas < camX * p + W / 2 / e + 200; k++) {
      if (hasard(k * 3.1) < 0.36) continue;
      const u = (k + hasard(k) * 0.8) * pas;
      const wx = u / p;
      if (wx < 5000 || (wx > FOETZ - 2400 && wx < FOETZ + 4200) || (wx > 5700 && wx < 10200 && hasard(k + 9) < 0.5)) continue;
      const sx = W / 2 + (u - camX * p) * e;
      s += `<g transform="translate(${n1(sx)},${n1(solY - 52 * e)}) scale(${e})">${arbre(g, 0.8 + hasard(k + 5) * 0.7, hasard(k + 2) < 0.5 ? '#3f7a3c' : '#4c8a41')}</g>`;
    }
  }

  // Sol des dépôts
  const base = solY - 40 * e;
  if (vu(-3000, 4770)) s += R(X(-3000), base - 6 * e, X(4770) - X(-3000), 12 * e, g('#b9bcc0'));
  if (vu(FOETZ - 2600, FOETZ + 4000)) s += R(X(FOETZ - 2600), base - 6 * e, X(FOETZ + 4000) - X(FOETZ - 2600), 12 * e, g('#b9bcc0'));

  // Dépôt de Marange-Silvange : 1973, puis aujourd'hui
  if (vu(-1000, 1050)) {
    if (m < 0.99) s += pose(-700, base, depotAncien(g), 1, 1, `opacity="${n1(1 - m)}"`);
    if (m > 0.01) s += pose(-930, base, hall(g, livree, 1930, 330, { portes: [250, 620, 990, 1360], enseigne: 965 }), 1, 1, `opacity="${n1(m)}"`);
  }
  // Halle de la flotte, puis flotte alignée
  if (vu(1040, 3260)) s += pose(1040, base, hall(g, livree, 2200, 300, { mur: '#cfd4da' }));
  for (let i = 0; i < 11; i++) {
    const wx = 1190 + i * 140;
    if (vu(wx - 100, wx + 100)) s += pose(wx, base + 2 * e, camionFace(g, livree, i), 1, 0.84);
  }
  // Quai de chargement
  if (vu(3280, 4780)) {
    let q = hall(g, livree, 1480, 330, { portes: [520, 880, 1220] });
    q += R(70, -230, 250, 230, g('#262a31'));
    for (let y = -200; y < -20; y += 58) q += R(84, y, 222, 5, g('#586170'));
    s += pose(3290, base, q);
  }
  // Arrêts de la route des métiers : frontière, entrepôt, manutention, location, recyclage
  if (vu(5400, 5600)) s += pose(5500, base, panneauFrontiere(g));
  if (vu(5820, 6720)) s += pose(5840, base, hall(g, livree, 860, 300, { portes: [90, 340, 590], mur: '#d4d8dd' }));
  if (vu(6900, 7900)) s += pose(6990, base, conteneurs(g), 1, 0.9);
  if (vu(8000, 8700)) {
    for (let i = 0; i < 4; i++) s += pose(8090 + i * 150, base, camionFace(g, { ...livree, primaire: '#e9ebee' }, 1), 1, 0.72);
    s += pose(8000, base, R(-5, -210, 10, 210, g('#8f97a3')) + R(-34, -276, 68, 70, g(livree.primaire), 'rx="6"') + R(-20, -262, 40, 8, g('#f4f5f6')) + R(-20, -246, 28, 8, g('#f4f5f6')));
  }
  if (vu(9100, 10400)) s += pose(9150, base, bennes(g));
  // Site de Foetz
  if (vu(FOETZ - 1800, FOETZ + 800)) s += pose(FOETZ - 1700, base, depotFoetz(g, livree, lisse(9.1, 9.9, T), T));

  // Route
  const routeHaut = solY - 34 * e;
  s += R(0, routeHaut, W, 112 * e, g('#3b4047'));
  s += R(0, routeHaut + 5 * e, W, 3 * e, g('#e8e9ea'), 'opacity="0.7"');
  s += R(0, solY + 68 * e, W, 4 * e, g('#e8e9ea'), 'opacity="0.8"');
  for (let k = Math.floor((camX - W / 2 / e) / 220) - 1; k * 220 < camX + W / 2 / e + 220; k++) {
    s += R(X(k * 220), solY + 36 * e, 96 * e, 4 * e, g('#f1f1ee'));
  }

  // Chargement (scène 4)
  const N = 16;
  const ouverture = piste([[4, 0], [4.12, 1], [4.86, 1], [5, 0]], T);
  const avancee = borne((T - 4.13) / 0.7) * N + 0.5;
  const charge = T < 4.13 ? 0 : Math.min(N, Math.floor(avancee));
  const cycle = avancee - Math.floor(avancee);
  const arriere = xc - longueurCamion(m) / 2;

  if (T > 3.2 && T < 5.4 && vu(2900, 3500)) {
    // Stock de palettes à charger
    const porte = T < 4.13 ? 0 : charge >= N ? 0 : cycle >= 0.5 ? 1 : 0;
    const reste = N - charge - porte;
    let st = '';
    for (let i = 0; i < reste; i++) st += palette(Math.floor(i / 4) * 78, -(i % 4) * 64, i + 3, g);
    s += pose(arriere - 720, solY - 8 * e, st);
  }

  // Camion
  s += pose(arriere, solY, camion(g, livree, m, { rot: dist / 28, ouverture, palettes: charge, feux }));

  // Chariot élévateur
  if (T > 3.6 && T < 5.5 && vu(arriere - 800, arriere)) {
    const enCharge = T >= 4.13 && charge < N && cycle >= 0.5;
    const aller = T < 4.13 ? 0 : charge >= N ? lisse(0, 0.5, cycle) * 0 : cycle >= 0.5 ? lisse(0.5, 1, cycle) : 1 - lisse(0, 0.5, cycle);
    const cx = arriere - 395 + aller * 190;
    const levee = enCharge ? 60 * lisse(0.5, 0.75, cycle) * (1 - lisse(0.9, 1, cycle) * 0.4) + ((charge % 2) ? 40 : 0) * lisse(0.6, 0.9, cycle) : 6;
    s += pose(cx, solY + 14 * e, chariot(g, livree, levee, enCharge, charge + 3));
  }

  // Phares
  if (feux > 0.05 && m > 0.5 && T < 9) {
    const px = X(arriere + 1004);
    const py = solY - 84 * e;
    s += `<polygon points="${n1(px)},${n1(py - 8 * e)} ${n1(px + 800 * e)},${n1(py - 70 * e)} ${n1(px + 800 * e)},${n1(solY + 40 * e)} ${n1(px + 90 * e)},${n1(solY + 12 * e)}" fill="url(#gf)" opacity="${n1(feux * nuit)}"/>`;
    s += `<ellipse cx="${n1(px + 330 * e)}" cy="${n1(solY + 18 * e)}" rx="${n1(300 * e)}" ry="${n1(22 * e)}" fill="#fff0bf" opacity="${n1(0.16 * feux * nuit)}"/>`;
  }

  // Premier plan : bas-côté, balises
  const bord = solY + 78 * e;
  s += R(0, bord, W, H - bord, g('#3f5f33'));
  for (let k = Math.floor((camX * 1.12 - W / 2 / e) / 430) - 1; k * 430 < camX * 1.12 + W / 2 / e + 430; k++) {
    const sx = W / 2 + (k * 430 - camX * 1.12) * e;
    s += R(sx - 5 * e, bord - 40 * e, 10 * e, 52 * e, g('#f1f1ee')) + R(sx - 5 * e, bord - 30 * e, 10 * e, 12 * e, g('#17191d'));
    s += R(sx - 3 * e, bord - 27 * e, 6 * e, 6 * e, feux * nuit > 0.3 ? '#ffe9a8' : g('#d9d9d9'));
  }
  if (!mobile) {
    for (let k = Math.floor((camX * 1.5 - W) / 520) - 1; k * 520 < camX * 1.5 + W + 520; k++) {
      if (hasard(k * 7.7) < 0.55) continue;
      const sx = W / 2 + (k * 520 + hasard(k) * 300 - camX * 1.5) * e;
      s += `<ellipse cx="${n1(sx)}" cy="${H + 10}" rx="${n1(150 + hasard(k + 3) * 120)}" ry="${n1(60 + hasard(k + 4) * 50)}" fill="${g('#2c4726')}"/>`;
    }
  }
  // Grain d'époque (vignettage) pour les scènes sépia
  if (sepia > 0.02) s += R(0, 0, W, H, 'url(#gv)', `opacity="${n1(sepia * 0.9)}"`);
  // Sur mobile, le bas de l'image accueille le texte : fondu vers la couleur du bitume
  if (mobile) s += R(0, bord + 30, W, 420, 'url(#gb)') + R(0, bord + 449, W, H - bord - 449, BITUME);

  // Mouvements de caméra : léger travelling avant au départ, plongée dans la cabine en fin de scène 7
  let zoom = piste([[0, 1], [1, 1.07], [2, 1.07], [3, 1]], T);
  let fx = X(xc);
  let fy = solY - 130 * e;
  let voile = '';
  if (T > 7.84 && T <= 8.5) {
    const k = lisse(7.84, 8, T);
    zoom = Math.exp(Math.log(34) * Math.pow(k, 1.5));
    fx = X(arriere + 925);
    fy = solY - 190 * e;
    voile = R(0, 0, W, H, SOMBRE, `opacity="${n1(lisse(0.45, 1, k))}"`);
  }
  if (T >= 9) {
    // Sortie de l'éblouissement
    const k = lisse(9, 9.24, T);
    if (k < 1) {
      const sx = h.soleil[0] * W;
      const sy = h.soleil[1] * hor;
      voile = `<circle cx="${n1(sx)}" cy="${n1(sy)}" r="${n1(lerp(2600, 120, k) * e)}" fill="url(#ge)" opacity="${n1(1 - k * k)}"/>` + R(0, 0, W, H, ECLAT, `opacity="${n1(1 - lisse(0, 0.55, k))}"`);
    }
  }
  const t = zoom !== 1 ? ` transform="translate(${n1(fx)},${n1(fy)}) scale(${n1(zoom * 1000) / 1000}) translate(${n1(-fx)},${n1(-fy)})"` : '';
  return `${defs(f, h, g)}<g${t}>${s}</g>${voile}`;
}

// ---------------------------------------------------------------------------
// Vue cabine (scène 8)
// ---------------------------------------------------------------------------

function interieur(T, f, livree) {
  const { W, H } = f;
  const mobile = f.nom === 'mobile';
  const k = T - 8;
  const h = HEURES.couchant;
  const hy = mobile ? H * 0.2 : H * 0.42; // horizon
  const vx = mobile ? W * 0.52 : W * 0.56; // point de fuite
  const dy = mobile ? H * 0.36 : H * 0.62; // dessus de la planche de bord
  const F = mobile ? W * 1.5 : W * 0.9; // focale
  const Hc = 2.4; // hauteur des yeux, en mètres
  const P = (x, y, z) => [vx + (F * x) / z, hy + (F * (Hc - y)) / z];
  const quad = (pts, fill, extra = '') => `<polygon points="${pts.map((p) => `${n1(p[0])},${n1(p[1])}`).join(' ')}" fill="${fill}" ${extra}/>`;
  const avance = k * 78; // mètres parcourus pendant la scène

  let s = `<defs>
<linearGradient id="gc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${h.ciel[0]}"/><stop offset="0.62" stop-color="${h.ciel[1]}"/><stop offset="1" stop-color="${h.ciel[2]}"/></linearGradient>
<radialGradient id="gh"><stop offset="0" stop-color="#fff1c9" stop-opacity="1"/><stop offset="0.2" stop-color="${ECLAT}" stop-opacity="0.75"/><stop offset="1" stop-color="${ECLAT}" stop-opacity="0"/></radialGradient>
<radialGradient id="ge"><stop offset="0" stop-color="${ECLAT}" stop-opacity="1"/><stop offset="0.6" stop-color="${ECLAT}" stop-opacity="0.95"/><stop offset="1" stop-color="${ECLAT}" stop-opacity="0"/></radialGradient>
<linearGradient id="gs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2a33"/><stop offset="1" stop-color="#1a1820"/></linearGradient>
</defs>`;

  // --- Dehors : ciel, soleil, lointain, champs, route en perspective
  let d = R(0, 0, W, hy + 4, 'url(#gc)');
  const sx = vx + W * 0.03;
  const sy = hy - (mobile ? 54 : 44);
  d += `<circle cx="${n1(sx)}" cy="${n1(sy)}" r="${mobile ? 620 : 520}" fill="url(#gh)"/><circle cx="${n1(sx)}" cy="${n1(sy)}" r="${mobile ? 46 : 40}" fill="#fff4d6"/>`;
  // Lointain : entrepôts de Foetz, pylônes
  const lo = '#4a2f45';
  for (let i = 0; i < 9; i++) {
    const x = vx - W * 0.32 + i * W * 0.075 + hasard(i) * 30;
    const w = 50 + hasard(i + 4) * 70;
    const hh = 12 + hasard(i + 8) * 24;
    d += R(x, hy - hh, w, hh + 2, lo);
  }
  d += `<path d="M0,${n1(hy)} Q${n1(W * 0.25)},${n1(hy - 26)} ${n1(W * 0.5)},${n1(hy - 6)} T${W},${n1(hy - 14)} V${n1(hy + 4)} H0 Z" fill="${lo}"/>`;
  d += R(0, hy, W, H - hy, 'url(#gs)');
  d += quad([P(-60, 0, 400), P(60, 0, 400), P(60, 0, 3.2), P(-60, 0, 3.2)], '#3b3327');
  // Chaussée et marquage
  d += quad([P(-5.7, 0, 400), P(1.9, 0, 400), P(2.4, 0, 3.2), P(-6.2, 0, 3.2)], '#2a2a31');
  d += quad([P(1.7, 0, 400), P(1.86, 0, 400), P(1.86, 0, 3.2), P(1.7, 0, 3.2)], '#f0d9b4', 'opacity="0.85"');
  d += quad([P(-5.66, 0, 400), P(-5.5, 0, 400), P(-5.5, 0, 3.2), P(-5.66, 0, 3.2)], '#f0d9b4', 'opacity="0.75"');
  for (let i = 0; i < 26; i++) {
    const z0 = i * 13 - (avance % 13) + 4;
    const z1 = z0 + 3.2;
    if (z1 < 4) continue;
    const za = Math.max(z0, 3.4);
    d += quad([P(-1.98, 0, z1), P(-1.82, 0, z1), P(-1.82, 0, za), P(-1.98, 0, za)], '#f6e3c2');
  }
  // Balises et arbres au bord de la route
  for (let i = 30; i >= 0; i--) {
    const z = i * 25 - (avance % 25) + 8;
    if (z < 6) continue;
    for (const x of [2.7, -6.5]) {
      const a = P(x, 0, z);
      const b = P(x, 1, z);
      const w = Math.max(1.2, (F * 0.12) / z);
      d += R(a[0] - w / 2, b[1], w, a[1] - b[1], '#f3e2c5') + R(a[0] - w / 2, b[1] + (a[1] - b[1]) * 0.2, w, (a[1] - b[1]) * 0.25, '#14141a');
    }
    if (i % 2 === 0) {
      const x = -11 - hasard(Math.floor((i * 25 + avance - (avance % 25)) / 25)) * 6;
      const a = P(x, 0, z);
      const r = (F * 2.6) / z;
      d += `<ellipse cx="${n1(a[0])}" cy="${n1(a[1] - r * 1.5)}" rx="${n1(r)}" ry="${n1(r * 1.5)}" fill="#241b22"/>`;
    }
  }
  // Panneau de direction qui approche
  {
    const z = 150 - avance * 1.75;
    if (z > 7) {
      const a = P(4.2, 3.6, z);
      const b = P(7.6, 2.2, z);
      const p1 = P(4.6, 0, z);
      const p2 = P(7.2, 0, z);
      const w = Math.max(1.5, (F * 0.14) / z);
      d += R(p1[0], b[1], w, p1[1] - b[1], '#3a3038') + R(p2[0], b[1], w, p2[1] - b[1], '#3a3038');
      d += R(a[0], a[1], b[0] - a[0], b[1] - a[1], '#f1e4cf') + R(a[0] + w, a[1] + w, b[0] - a[0] - 2 * w, b[1] - a[1] - 2 * w, '#1f4fa3');
      const lw = (b[0] - a[0]) * 0.5;
      const lh = (b[1] - a[1]) * 0.12;
      d += R(a[0] + (b[0] - a[0]) * 0.16, a[1] + (b[1] - a[1]) * 0.3, lw, lh, '#f1e4cf') + R(a[0] + (b[0] - a[0]) * 0.16, a[1] + (b[1] - a[1]) * 0.58, lw * 0.7, lh, '#f1e4cf');
    }
  }

  // --- Store qui se lève : « le pare-brise se découvre »
  const leve = lisse(0.14, 0.7, k);
  const basStore = dy * (1 - leve);
  let store = '';
  if (leve < 1) {
    store = R(0, 0, W, basStore, '#0b0e15') + R(0, basStore - 10, W, 10, '#1b202b');
    for (let y = 40; y < basStore - 12; y += 44) store += R(0, y, W, 2, '#141925');
  }

  // --- Cabine : montants, pavillon, planche de bord, volant, mains
  const noir = '#0b0d12';
  const lueur = lisse(0.02, 0.22, k); // l'éclairage de bord s'allume
  const rim = `stroke="#f2a765" stroke-opacity="${n1(0.55 * leve)}" stroke-width="3"`;
  let c = '';
  c += quad([[0, 0], [W * 0.15, 0], [W * 0.065, dy], [0, dy]], noir) + quad([[W, 0], [W * 0.94, 0], [W * 0.985, dy], [W, dy]], noir);
  c += R(0, 0, W, H * (mobile ? 0.05 : 0.085), noir);
  c += R(W * (mobile ? 0.1 : 0.13), H * (mobile ? 0.03 : 0.06), W * (mobile ? 0.5 : 0.3), H * (mobile ? 0.04 : 0.09), '#12151c', 'rx="18"');
  c += `<path d="M0,${n1(dy)} Q${n1(W * 0.3)},${n1(dy - (mobile ? 60 : 78))} ${n1(W * 0.62)},${n1(dy - 22)} T${W},${n1(dy - 30)} V${H} H0 Z" fill="${noir}" ${rim}/>`;
  const cx = mobile ? W * 0.47 : W * 0.2;
  const cy = mobile ? dy + H * 0.13 : dy + H * 0.25;
  const r = mobile ? W * 0.27 : H * 0.265;
  // Combiné d'instruments
  c += R(cx - r * 0.72, dy - (mobile ? 10 : 22), r * 1.44, r * 0.56, '#10131a', 'rx="26"');
  for (const sgn of [-1, 1]) {
    const ix = cx + sgn * r * 0.36;
    const iy = dy + r * 0.3 - (mobile ? 0 : 12);
    const rr = r * 0.2;
    c += `<circle cx="${n1(ix)}" cy="${n1(iy)}" r="${n1(rr)}" fill="#0a1218"/>`;
    c += `<path d="M${n1(ix - rr * 0.78)},${n1(iy + rr * 0.5)} A${n1(rr * 0.92)},${n1(rr * 0.92)} 0 1 1 ${n1(ix + rr * 0.78)},${n1(iy + rr * 0.5)}" stroke="#4fd8c4" stroke-width="5" fill="none" opacity="${n1(lueur)}"/>`;
    const ang = (sgn < 0 ? -0.5 : 0.25) + k * 0.25 * sgn;
    c += `<path d="M${n1(ix)},${n1(iy)} L${n1(ix + Math.sin(ang) * rr * 0.8)},${n1(iy - Math.cos(ang) * rr * 0.8)}" stroke="#ffb22e" stroke-width="5" stroke-linecap="round" opacity="${n1(lueur)}"/>`;
  }
  // Écran de navigation : le tracé GPS
  {
    const ex = mobile ? W * 0.72 : W * 0.37;
    const ey = mobile ? dy + 40 : dy + 60;
    const ew = mobile ? W * 0.23 : W * 0.14;
    const eh = mobile ? 170 : 190;
    c += R(ex - 8, ey - 8, ew + 16, eh + 16, '#0c0e13', 'rx="16"') + R(ex, ey, ew, eh, '#0b2533', `rx="10" opacity="${n1(0.25 + 0.75 * lueur)}"`);
    c += `<path d="M${n1(ex + ew * 0.14)},${n1(ey + eh * 0.86)} C${n1(ex + ew * 0.2)},${n1(ey + eh * 0.4)} ${n1(ex + ew * 0.62)},${n1(ey + eh * 0.72)} ${n1(ex + ew * 0.86)},${n1(ey + eh * 0.16)}" stroke="${livree.accent}" stroke-width="6" stroke-linecap="round" fill="none" opacity="${n1(lueur)}"/>`;
    c += `<circle cx="${n1(ex + ew * 0.14)}" cy="${n1(ey + eh * 0.86)}" r="8" fill="#4fd8c4" opacity="${n1(lueur)}"/><circle cx="${n1(ex + ew * 0.86)}" cy="${n1(ey + eh * 0.16)}" r="8" fill="#f4f5f6" opacity="${n1(lueur)}"/>`;
  }
  // Manches et mains (silhouettes)
  const manche = css(mel(rvb(livree.primaire), [0, 0, 0], 0.62));
  for (const sgn of [-1, 1]) {
    const a = -Math.PI / 2 + sgn * 0.82;
    const mx = cx + Math.cos(a) * r;
    const my = cy + Math.sin(a) * r * 0.94;
    c += `<path d="M${n1(mx - 34)},${n1(my + 30)} L${n1(mx + 34)},${n1(my + 30)} L${n1(cx + sgn * r * 1.5 + 90)},${H + 40} L${n1(cx + sgn * r * 1.5 - 150)},${H + 40} Z" fill="${manche}"/>`;
  }
  // Volant
  c += `<ellipse cx="${n1(cx)}" cy="${n1(cy)}" rx="${n1(r)}" ry="${n1(r * 0.94)}" fill="none" stroke="#14171d" stroke-width="${n1(r * 0.17)}"/>`;
  c += `<path d="M${n1(cx - r * 0.5)},${n1(cy - r * 0.82)} A${n1(r)},${n1(r * 0.94)} 0 0 1 ${n1(cx + r * 0.5)},${n1(cy - r * 0.82)}" fill="none" stroke="#f2a765" stroke-opacity="${n1(0.5 * leve)}" stroke-width="4"/>`;
  c += `<path d="M${n1(cx - r * 0.92)},${n1(cy + 8)} L${n1(cx - r * 0.3)},${n1(cy)} M${n1(cx + r * 0.92)},${n1(cy + 8)} L${n1(cx + r * 0.3)},${n1(cy)} M${n1(cx)},${n1(cy + r * 0.88)} L${n1(cx)},${n1(cy + r * 0.3)}" stroke="#14171d" stroke-width="${n1(r * 0.13)}" stroke-linecap="round"/>`;
  c += `<ellipse cx="${n1(cx)}" cy="${n1(cy)}" rx="${n1(r * 0.34)}" ry="${n1(r * 0.3)}" fill="#171a21"/>`;
  for (const sgn of [-1, 1]) {
    const a = -Math.PI / 2 + sgn * 0.82;
    const mx = cx + Math.cos(a) * r;
    const my = cy + Math.sin(a) * r * 0.94;
    c += `<g transform="translate(${n1(mx)},${n1(my)}) rotate(${n1((a * 180) / Math.PI + 90)})"><rect x="-38" y="-30" width="76" height="66" rx="26" fill="#231813"/><rect x="${sgn > 0 ? -44 : 22}" y="-6" width="22" height="44" rx="11" fill="#231813"/><path d="M-30,-28 H30" stroke="#f2a765" stroke-opacity="${n1(0.6 * leve)}" stroke-width="3" stroke-linecap="round"/></g>`;
  }
  if (mobile) c += R(0, H * 0.66, W, H * 0.34, '#0b0d12');

  // --- Avancée vers le soleil, puis éblouissement
  const pousse = lisse(0.74, 1, k);
  const zoom = Math.exp(Math.log(4.2) * pousse * pousse);
  let voile = '';
  if (k < 0.2) voile += R(0, 0, W, H, SOMBRE, `opacity="${n1(1 - lisse(0, 0.2, k))}"`);
  if (pousse > 0) {
    voile += `<circle cx="${n1(sx)}" cy="${n1(sy)}" r="${n1(lerp(60, 2800, pousse * pousse) * (mobile ? 1.2 : 1))}" fill="url(#ge)" opacity="${n1(Math.min(1, pousse * 1.6))}"/>`;
    voile += R(0, 0, W, H, ECLAT, `opacity="${n1(lisse(0.6, 1, pousse))}"`);
  }
  const t = ` transform="translate(${n1(sx)},${n1(sy)}) scale(${n1(zoom * 1000) / 1000}) translate(${n1(-sx)},${n1(-sy)})"`;
  return `${s}<g${t}>${d}${store}${c}</g>${voile}`;
}

// ---------------------------------------------------------------------------
// Étiquettes de contrôle (option --etiquettes) : chiffres à 7 segments, sans police
// ---------------------------------------------------------------------------

const SEGMENTS = { 0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg', 5: 'acdfg', 6: 'acdefg', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g' };
function chiffre(c, x, y, k, fill) {
  const seg = { a: [1, 0, 4, 1], b: [5, 1, 1, 4], c: [5, 6, 1, 4], d: [1, 10, 4, 1], e: [0, 6, 1, 4], f: [0, 1, 1, 4], g: [1, 5, 4, 1] };
  return [...(SEGMENTS[c] || '')].map((n) => R(x + seg[n][0] * k, y + seg[n][1] * k, seg[n][2] * k, seg[n][3] * k, fill)).join('');
}
function etiquette(f, texte) {
  const k = f.W / 110;
  let x = f.W / 2 - (texte.length * 8 * k) / 2;
  const y = f.H * 0.12;
  let s = R(x - 2 * k, y - 2 * k, texte.length * 8 * k + 2 * k, 15 * k, '#000', 'opacity="0.55" rx="12"');
  for (const c of texte) {
    s += chiffre(c, x, y, k, '#ffc400');
    x += 8 * k;
  }
  return s;
}

// ---------------------------------------------------------------------------
// Entrée
// ---------------------------------------------------------------------------

/**
 * Renvoie le SVG de l'image au temps T (0 à 10) pour le format donné.
 * @param {number} T numéro de scène + progression
 * @param {{nom:string,W:number,H:number,solY:number,e:number}} f format
 * @param {{primaire:string,accent:string,caisse:string}} livree couleurs des camions
 * @param {string} [marque] texte de contrôle (chiffres et tirets) incrusté dans l'image
 */
export function rendreSVG(T, f, livree, marque = '') {
  const corps = T >= 8 && T <= 9 ? interieur(T, f, livree) : exterieur(T, f, livree);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${f.W}" height="${f.H}" viewBox="0 0 ${f.W} ${f.H}"><rect width="${f.W}" height="${f.H}" fill="${BITUME}"/>${corps}${marque ? etiquette(f, marque) : ''}</svg>`;
}
