// Moteur du film.
//
// - Lenis adoucit le scroll, synchronisé avec le « ticker » de GSAP.
// - Chaque scène est une <section> haute dont le plan reste collé à l'écran (position: sticky).
//   Sa timeline GSAP est pilotée par le scroll (scrub) : rien ne se joue tout seul.
// - Le film (de vraies photos animées dans un <canvas> fixe) avance avec la scène en cours.
// - gsap.matchMedia() reconstruit tout quand on change de format (rotation, fenêtre redimensionnée)
//   et coupe les animations si l'utilisateur demande moins de mouvement.
//
// Chaque composant de scène déclare sa timeline avec enregistrer('sNN', constructeur).

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { Film, type SceneFilm } from '../components/FrameSequence';

gsap.registerPlugin(ScrollTrigger);

/** « Grand format » : écran en paysage d'au moins 560 px de large. Même requête que dans global.css. */
const GRAND = '(min-width: 560px) and (orientation: landscape)';

/** Ce qu'une scène reçoit pour construire sa timeline. */
export interface Contexte {
  /** La <section> de la scène. */
  scene: HTMLElement;
  /** Le plan collé à l'écran. */
  plan: HTMLElement;
  /** Vrai en grand format (paysage), faux en format compact (téléphone, tablette en portrait). */
  grand: boolean;
  /** Sélection limitée à la scène. */
  $: <T extends Element = HTMLElement>(selecteur: string) => T[];
  /** Crée une timeline de durée 1, pilotée par le scroll sur toute la plage où le plan est collé. */
  chrono: (reglages?: gsap.TimelineVars) => gsap.core.Timeline;
  /** Pour piloter soi-même l'avancée du film dans la scène (0 à 1). Par défaut : linéaire avec le scroll. */
  film: (progression: number) => void;
  /** Ramène une progression sur celle de l'image affichée (utile seulement pour une séquence d'images numérotées). */
  caler: (progression: number) => number;
  /** Fixe la hauteur occupée par la photo de la scène, en part de l'écran (0 à 1). null : la valeur du format. */
  cadre: (bas: number | null) => void;
  /** Hauteur de la photo par défaut en format compact, en part de l'écran. */
  basCompact: number;
  /** Le canvas du film (pour le décaler ou l'assombrir). */
  ecran: HTMLCanvasElement;
}

type Constructeur = (contexte: Contexte) => void | (() => void);

const constructeurs = new Map<string, Constructeur>();

/** Déclare la timeline d'une scène. À appeler depuis le composant de la scène. */
export function enregistrer(id: string, constructeur: Constructeur): void {
  constructeurs.set(id, constructeur);
}

/** Fait apparaître des éléments l'un après l'autre (opacité + léger glissement). */
export function entree(
  tl: gsap.core.Timeline,
  cibles: Element[],
  debut = 0.05,
  { duree = 0.1, pas = 0.035, y = 28 }: { duree?: number; pas?: number; y?: number } = {},
): gsap.core.Timeline {
  if (cibles.length === 0) return tl;
  return tl.fromTo(cibles, { opacity: 0, y }, { opacity: 1, y: 0, duration: duree, stagger: pas, ease: 'power2.out' }, debut);
}

/** Fait disparaître des éléments avant que la scène ne se décolle. */
export function sortie(tl: gsap.core.Timeline, cibles: Element[], debut = 0.9, duree = 0.08): gsap.core.Timeline {
  if (cibles.length === 0) return tl;
  return tl.to(cibles, { opacity: 0, y: -18, duration: duree, ease: 'power1.in' }, debut);
}

/**
 * Timeline type d'une scène « texte sur image » : le voile et les éléments [data-entree] arrivent,
 * les éléments [data-suite] suivent, tout repart à la fin.
 */
export function sceneTexte(c: Contexte, { suite = 0.45, fin = 0.9 }: { suite?: number; fin?: number } = {}): gsap.core.Timeline {
  const tl = c.chrono();
  const voiles = c.$('[data-voile]');
  if (voiles.length) tl.fromTo(voiles, { opacity: 0 }, { opacity: 1, duration: 0.08 }, 0.02);
  entree(tl, c.$('[data-entree]'), 0.05);
  entree(tl, c.$('[data-suite]'), suite);
  if (fin < 1) {
    sortie(tl, [...c.$('[data-entree]'), ...c.$('[data-suite]')], fin);
    if (voiles.length) tl.to(voiles, { opacity: 0, duration: 0.08 }, fin + 0.01);
  }
  return tl;
}

/**
 * Scène en liste, format compact : la photo se resserre en bandeau en haut de l'écran,
 * un volet monte par-dessous, et la liste y défile au rythme du doigt (un pixel de scroll = un pixel de liste).
 * La scène doit contenir un [data-volet] et, dedans, un [data-liste].
 * @param surAvance appelé à chaque mouvement avec la course parcourue par la liste (en pixels) et sa course totale.
 */
export function sceneListe(c: Contexte, surAvance?: (parcouru: number, course: number) => void): { tl: gsap.core.Timeline; nettoyer: () => void } {
  const volet = c.$('[data-volet]')[0];
  const liste = c.$('[data-liste]')[0];
  const course = () => Math.max(0, liste.offsetHeight - volet.offsetHeight);
  // La hauteur de la section suit celle de la liste (avec un minimum d'un écran de défilement).
  const regler = () => {
    c.scene.style.height = `${c.plan.offsetHeight + Math.max(course() / 0.86, c.plan.offsetHeight)}px`;
  };
  regler();
  ScrollTrigger.addEventListener('refreshInit', regler);
  // Le bandeau : la photo passe de sa hauteur habituelle à celle laissée libre au-dessus du volet.
  // Un léger débord sous le volet évite tout liseré entre les deux.
  const bandeau = () => Math.min(c.basCompact, (volet.offsetTop + 24) / Math.max(1, c.plan.offsetHeight));
  const etat = { bas: c.basCompact, liste: 0 };
  const tl = c
    .chrono({
      onUpdate: () => {
        c.cadre(etat.bas);
        surAvance?.(-etat.liste, course());
      },
    })
    .fromTo(volet, { yPercent: 100 }, { yPercent: 0, duration: 0.06, ease: 'power1.out' }, 0)
    .fromTo(etat, { bas: c.basCompact }, { bas: bandeau, duration: 0.06, ease: 'power1.out' }, 0)
    .fromTo(liste, { y: 0 }, { y: () => -course(), duration: 0.86 }, 0.07)
    .fromTo(etat, { liste: 0 }, { liste: () => -course(), duration: 0.86 }, 0.07)
    .to(volet, { yPercent: 100, duration: 0.06, ease: 'power1.in' }, 0.94)
    .to(etat, { bas: c.basCompact, duration: 0.06, ease: 'power1.in' }, 0.94);
  return {
    tl,
    nettoyer: () => {
      ScrollTrigger.removeEventListener('refreshInit', regler);
      c.scene.style.height = '';
      c.cadre(null);
    },
  };
}

// ---------------------------------------------------------------- État partagé

interface Repere {
  haut: number;
  plage: number;
}

let defilement: Lenis | null = null;
let lecteur: Film | null = null;
let sections: HTMLElement[] = [];
let reperes: Repere[] = [];
let active = -1;
/** Dernière position connue, pour la retrouver après une rotation d'écran. */
let memoire: { scene: number; progression: number } | null = null;

const racine = document.documentElement;

const borne = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));

function arrivee(scene: HTMLElement): number {
  const v = Number(scene.dataset.arrivee);
  return Number.isFinite(v) && scene.dataset.arrivee !== undefined ? v : 0.5;
}

/** Position de scroll où une cible est « bien visible » : pour une scène, là où son texte est en place. */
function destination(cible: HTMLElement): number {
  const i = sections.indexOf(cible);
  if (i >= 0 && reperes[i]) return reperes[i].haut + arrivee(cible) * reperes[i].plage;
  return Math.max(0, cible.getBoundingClientRect().top + window.scrollY);
}

/**
 * Va à une ancre. Renvoie faux si le film ne tourne pas : le navigateur fait alors son saut habituel.
 * Un petit trajet est adouci ; un long trajet se fait « en coupe », par un fondu au noir,
 * pour ne pas faire défiler tout le film en accéléré.
 */
export function naviguer(cible: HTMLElement): boolean {
  const lenis = defilement;
  if (!lenis) return false;
  const y = destination(cible);
  const distance = Math.abs(y - window.scrollY);
  const apres = () => {
    if (!cible.hasAttribute('tabindex')) cible.setAttribute('tabindex', '-1');
    cible.focus({ preventScroll: true });
  };
  if (distance < window.innerHeight * 1.6) {
    lenis.scrollTo(y, { duration: 1.1, force: true, onComplete: apres });
    return true;
  }
  const fondu = document.querySelector<HTMLElement>('[data-fondu]');
  fondu?.classList.add('est-ferme');
  window.setTimeout(() => {
    lenis.scrollTo(y, { immediate: true, force: true });
    apres();
    // On rouvre quand l'image de la nouvelle scène est arrivée (ou, au pire, après une seconde).
    const debut = performance.now();
    const rouvrir = () => {
      if (lecteur?.aJour || performance.now() - debut > 1000) fondu?.classList.remove('est-ferme');
      else requestAnimationFrame(rouvrir);
    };
    requestAnimationFrame(rouvrir);
  }, 230);
  return true;
}

/** Met le scroll adouci en pause (menu ou fenêtre ouverte) puis le relance. */
export function suspendre(pause: boolean): void {
  if (pause) defilement?.stop();
  else defilement?.start();
}

// ---------------------------------------------------------------- Démarrage

function demarrer(): void {
  const ecran = document.querySelector<HTMLCanvasElement>('#film');
  if (!ecran) return;
  const reglages = JSON.parse(ecran.dataset.film ?? '{}') as {
    photos: string;
    dossier: string;
    extension: string;
    basCompact: number;
    scenes: SceneFilm[];
  };
  const film = new Film(ecran, reglages.scenes, {
    photos: reglages.photos,
    dossier: reglages.dossier,
    extension: reglages.extension,
    basCompact: reglages.basCompact,
    // Même couleur que le fond de la page : la photo s'y fond sans raccord visible.
    fond: getComputedStyle(racine).getPropertyValue('--bitume').trim() || '#12161c',
    auPremierDessin: () => racine.classList.add('film-pret'),
  });
  lecteur = film;

  const entete = document.querySelector<HTMLElement>('[data-entete]');
  const route = document.querySelector<HTMLElement>('[data-route]');
  const chapitres = [...document.querySelectorAll<HTMLAnchorElement>('[data-chapitre]')];
  const connexion = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;

  ScrollTrigger.config({ ignoreMobileResize: true });

  const mm = gsap.matchMedia();
  mm.add(
    {
      grand: GRAND,
      compact: `not all and ${GRAND}`,
      reduit: '(prefers-reduced-motion: reduce)',
      moyen: '(max-width: 1199px)',
    },
    (ctx) => {
      const { grand, reduit, moyen } = ctx.conditions as Record<string, boolean>;

      // Moins de mouvement demandé, ou économie de données : affiches fixes, textes visibles, rien d'autre.
      if (reduit || connexion?.saveData) {
        racine.classList.remove('film', 'film-moteur');
        return;
      }
      racine.classList.add('film', 'film-moteur');

      // ---- Scroll adouci, calé sur le ticker de GSAP
      const lenis = new Lenis({ autoRaf: false });
      defilement = lenis;
      lenis.on('scroll', ScrollTrigger.update);
      const battre = (temps: number) => lenis.raf(temps * 1000);
      gsap.ticker.add(battre);
      gsap.ticker.lagSmoothing(0);

      // ---- Film : photos paysage ou portrait ; pour une séquence d'images, une sur deux sur les écrans moyens
      film.configurer(grand ? 'desktop' : 'mobile', grand && moyen ? 2 : 1);
      const dessiner = () => film.rendre();
      gsap.ticker.add(dessiner);

      // ---- Scènes : une timeline par scène, déclarée dans son composant
      sections = [...document.querySelectorAll<HTMLElement>('[data-scene]')];
      const surcharges: (number | null)[] = sections.map(() => null);
      const nettoyages: (() => void)[] = [];
      sections.forEach((scene, index) => {
        const constructeur = constructeurs.get(scene.dataset.scene ?? '');
        if (!constructeur) return;
        const contexte: Contexte = {
          scene,
          plan: scene.querySelector<HTMLElement>('.scene__plan')!,
          grand,
          $: <T extends Element = HTMLElement>(selecteur: string) => [...scene.querySelectorAll<T>(selecteur)],
          chrono: (vars = {}) =>
            gsap
              .timeline({
                defaults: { ease: 'none' },
                ...vars,
                scrollTrigger: { trigger: scene, start: 'top top', end: 'bottom bottom', scrub: true, invalidateOnRefresh: true, ...(vars.scrollTrigger as object) },
              })
              .set({}, {}, 1),
          film: (progression) => {
            surcharges[index] = borne(progression);
          },
          caler: (progression) => film.caler(index, borne(progression)),
          cadre: (bas) => film.cadrer(index, bas),
          basCompact: reglages.basCompact,
          ecran,
        };
        const nettoyage = constructeur(contexte);
        if (nettoyage) nettoyages.push(nettoyage);
      });

      // ---- Repères : où commence chaque scène, et sur quelle distance son plan reste collé
      const mesurer = () => {
        const y = window.scrollY;
        reperes = sections.map((scene) => {
          const plan = scene.querySelector<HTMLElement>('.scene__plan');
          return {
            haut: scene.getBoundingClientRect().top + y,
            plage: Math.max(1, scene.offsetHeight - (plan?.offsetHeight ?? window.innerHeight)),
          };
        });
        film.redimensionner();
      };

      // ---- À chaque mouvement : scène en cours, image du film, en-tête, route de progression, chapitres
      const suivre = () => {
        if (reperes.length === 0) return;
        const y = window.scrollY;
        let index = 0;
        for (let i = 0; i < reperes.length; i++) if (y >= reperes[i].haut - 1) index = i;
        const repere = reperes[index];
        const progression = borne((y - repere.haut) / repere.plage);
        if (index !== active) {
          sections[active]?.classList.remove('est-active');
          sections[index].classList.add('est-active');
          active = index;
          const id = sections[index].dataset.scene;
          chapitres.forEach((lien) => {
            if (lien.dataset.chapitre === id) lien.setAttribute('aria-current', 'true');
            else lien.removeAttribute('aria-current');
          });
        }
        memoire = { scene: index, progression };
        film.afficher(index, surcharges[index] ?? progression, progression);
        // L'en-tête devient plein dès que le zoom de la scène 0 amène du blanc derrière lui.
        entete?.classList.toggle('est-plein', index > 0 || progression > 0.3);
        entete?.classList.toggle('avec-logo', index > 0 || progression > 0.9);
        const total = ScrollTrigger.maxScroll(window) || 1;
        route?.style.setProperty('--p', borne(y / total).toFixed(4));
      };

      ScrollTrigger.addEventListener('refresh', mesurer);
      ScrollTrigger.addEventListener('refresh', suivre);
      const veille = ScrollTrigger.create({ start: 0, end: 'max', onUpdate: suivre });

      // ---- Au clavier : quand le focus entre dans une scène, on va là où son contenu est visible
      const surFocus = (evenement: FocusEvent) => {
        const cible = evenement.target as HTMLElement | null;
        if (!cible?.matches?.(':focus-visible')) return;
        const scene = cible.closest<HTMLElement>('[data-scene]');
        if (!scene || scene === cible) return;
        const i = sections.indexOf(scene);
        if (i < 0 || !reperes[i]) return;
        const y = reperes[i].haut + arrivee(scene) * reperes[i].plage;
        if (Math.abs(window.scrollY - y) > 8) lenis.scrollTo(y, { immediate: true, force: true });
      };
      document.addEventListener('focusin', surFocus);

      const surRedimension = () => film.redimensionner();
      window.addEventListener('resize', surRedimension);

      // Les polices changent la hauteur des textes : on remesure quand elles sont arrivées.
      let monte = true;
      document.fonts?.ready.then(() => {
        if (monte) ScrollTrigger.refresh();
      });

      // ---- Première mesure. Après une rotation, on revient à la même scène, au même endroit.
      const reprise = memoire;
      ScrollTrigger.refresh();
      if (reprise && (reprise.scene > 0 || reprise.progression > 0.02) && reperes[reprise.scene]) {
        const r = reperes[reprise.scene];
        lenis.scrollTo(r.haut + reprise.progression * r.plage, { immediate: true, force: true });
      } else if (location.hash.length > 1) {
        const cible = document.getElementById(decodeURIComponent(location.hash.slice(1)));
        if (cible) lenis.scrollTo(destination(cible), { immediate: true, force: true });
      }
      suivre();

      // ---- Démontage (changement de format ou passage en mode sans animation)
      return () => {
        monte = false;
        ScrollTrigger.removeEventListener('refresh', mesurer);
        ScrollTrigger.removeEventListener('refresh', suivre);
        veille.kill();
        document.removeEventListener('focusin', surFocus);
        window.removeEventListener('resize', surRedimension);
        gsap.ticker.remove(battre);
        gsap.ticker.remove(dessiner);
        nettoyages.forEach((n) => n());
        lenis.destroy();
        defilement = null;
        sections[active]?.classList.remove('est-active');
        active = -1;
        reperes = [];
        racine.classList.remove('film-moteur');
        entete?.classList.remove('est-plein', 'avec-logo');
      };
    },
  );
}

// Les scripts des scènes s'enregistrent chacun au chargement de son module. On ne démarre qu'une fois
// TOUS ces modules exécutés, c'est-à-dire à DOMContentLoaded : partir plus tôt (à la première image,
// par exemple) laisserait sans animation les scènes dont le script n'est pas encore arrivé.
let demarre = false;
const lancer = () => {
  if (demarre) return;
  demarre = true;
  demarrer();
};
if (document.readyState === 'complete') lancer();
else {
  document.addEventListener('DOMContentLoaded', lancer, { once: true });
  // Filet de sécurité si le module est chargé après DOMContentLoaded.
  window.addEventListener('load', lancer, { once: true });
}
