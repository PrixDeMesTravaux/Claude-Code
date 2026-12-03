// Cadrage d'une photo dans une zone de l'écran : le « mouvement de caméra » du film.
//
// Une caméra est décrite par trois nombres [fx, fy, z] :
//   fx, fy : le point de la photo que l'on vise (0 à 1, depuis le coin haut gauche) ;
//   z      : le zoom, 1 = la photo couvre tout juste la zone.
// L'ancre [ax, ay] dit où ce point se pose dans la zone (0,5 / 0,5 = au centre).
// La photo couvre toujours la zone : si le point visé est trop près d'un bord, on s'arrête au bord.
//
// Ces fonctions servent au lecteur du film (navigateur) et au script qui fabrique les affiches fixes.

/** Garde une valeur entre deux bornes. */
export const borner = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));

/** Passage adouci de 0 à 1 entre a et b. */
export function lisser(a, b, x) {
  if (a === b) return x < a ? 0 : 1;
  const t = borner((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

/** Caméra intermédiaire entre deux caméras (t de 0 à 1). */
export function melanger(depart, arrivee, t) {
  return [0, 1, 2].map((i) => depart[i] + (arrivee[i] - depart[i]) * t);
}

/**
 * Rectangle où dessiner la photo pour qu'elle couvre la zone.
 * @param {number} largeurPhoto
 * @param {number} hauteurPhoto
 * @param {{x: number, y: number, l: number, h: number}} zone
 * @param {number[]} camera [fx, fy, z]
 * @param {number[]} [ancre] [ax, ay]
 */
export function rectangle(largeurPhoto, hauteurPhoto, zone, camera, ancre = [0.5, 0.5]) {
  const [fx, fy, z] = camera;
  const echelle = Math.max(zone.l / largeurPhoto, zone.h / hauteurPhoto) * Math.max(1, z);
  const l = largeurPhoto * echelle;
  const h = hauteurPhoto * echelle;
  const x = borner(zone.l * ancre[0] - fx * l, zone.l - l, 0);
  const y = borner(zone.h * ancre[1] - fy * h, zone.h - h, 0);
  return { x: zone.x + x, y: zone.y + y, l, h };
}

/**
 * Découpe d'un plan au fil de la progression : quel plan est à l'écran, avec quelle caméra,
 * et lequel est en train d'apparaître par-dessus.
 * @param {{de: number, depart: number[], arrivee: number[], fondu?: number}[]} plans
 * @param {number} progression de 0 à 1
 * @returns {{index: number, camera: number[], opacite: number}[]} un ou deux plans, du dessous au dessus
 */
export function decouper(plans, progression) {
  const p = borner(progression);
  let dessus = 0;
  for (let i = 0; i < plans.length; i++) if (p >= plans[i].de) dessus = i;
  const etat = (i) => {
    const plan = plans[i];
    const suivant = plans[i + 1];
    const fin = suivant ? suivant.de + (suivant.fondu ?? FONDU) : 1;
    const t = fin > plan.de ? borner((p - plan.de) / (fin - plan.de)) : 0;
    return { index: i, camera: melanger(plan.depart, plan.arrivee, t) };
  };
  const haut = plans[dessus];
  const opacite = dessus === 0 ? 1 : lisser(haut.de, haut.de + (haut.fondu ?? FONDU), p);
  const visibles = [];
  if (dessus > 0 && opacite < 1) visibles.push({ ...etat(dessus - 1), opacite: 1 });
  visibles.push({ ...etat(dessus), opacite });
  return visibles;
}

/** Durée d'un fondu entre deux plans, en part de la scène. */
export const FONDU = 0.12;
