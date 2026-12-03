// Logotype provisoire « DI EGIDIO », tracé en vectoriel (aucune police requise).
// Utilisé par le masque de la scène 0, l'en-tête et les images de remplacement.
// À remplacer par le logo officiel dès réception du fichier SVG de Di Egidio.

/** Épaisseur du trait, pour une hauteur de capitale de 100 unités. */
export const GRAISSE = 26;
/** Espace entre deux lettres. */
export const APPROCHE = 14;
/** Largeur de l'espace entre deux mots. */
export const ESPACE = 44;
/** Hauteur de capitale. */
export const HAUTEUR = 100;

/** Chaque glyphe : largeur `l`, tracé `d` (à dessiner en contour), et `creux` pour le D. */
export const GLYPHES = {
  D: { l: 90, d: 'M13,13 H40 A37,37 0 0 1 40,87 H13 Z', creux: 'M26,26 H40 A24,24 0 0 1 40,74 H26 Z' },
  I: { l: 26, d: 'M13,0 V100' },
  E: { l: 70, d: 'M70,13 H13 V87 H70 M13,50 H60' },
  G: { l: 100, d: 'M76.2,23.8 A37,37 0 1 0 87,50 H52' },
  O: { l: 100, d: 'M50,13 A37,37 0 1 0 50,87 A37,37 0 1 0 50,13 Z' },
};

/** Place les lettres d'un mot et renvoie leur position et la largeur totale. */
export function composer(mot) {
  const lettres = [];
  let x = 0;
  for (const c of mot.toUpperCase()) {
    if (c === ' ') {
      x += ESPACE - APPROCHE;
      continue;
    }
    const g = GLYPHES[c];
    if (!g) continue;
    lettres.push({ c, x, ...g });
    x += g.l + APPROCHE;
  }
  return { lettres, largeur: x - APPROCHE };
}

/** Renvoie les <path> du mot, à placer dans un <g> qui porte la couleur et l'épaisseur du trait. */
export function tracerMot(mot) {
  return composer(mot)
    .lettres.map((l) => `<path d="${l.d}" transform="translate(${l.x},0)"/>`)
    .join('');
}

/** Attributs de trait communs à tous les usages du logotype. */
export const TRAIT = `fill="none" stroke-width="${GRAISSE}" stroke-linejoin="miter" stroke-miterlimit="10"`;
