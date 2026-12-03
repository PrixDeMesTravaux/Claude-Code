// Lecteur du film.
//
// Le film est dessiné dans un <canvas> fixe, à chaque image d'animation, selon la progression du scroll.
// Une scène peut être de deux natures :
//
// - des « plans » : de vraies photos, chacune avec un mouvement de caméra (zoom, glissement) calculé
//   en continu. Rien n'est précalculé : le mouvement est aussi fluide que le scroll. Les plans d'une
//   scène se fondent l'un dans l'autre, et la fin d'une scène se fond dans le début de la suivante ;
// - une séquence d'images WebP numérotées (FrameSequence), pour une vraie vidéo découpée image par image.
//
// Seules la scène en cours et ses voisines sont chargées ; les scènes éloignées sont libérées.

import { borner, decouper, lisser, melanger, rectangle } from '../lib/cadrage.mjs';

export type Jeu = 'desktop' | 'mobile';
/** Caméra : [fx, fy, zoom]. Voir src/lib/cadrage.mjs. */
export type Camera = number[];

export interface PlanFilm {
  /** Nom de la photo, sans extension. */
  photo: string;
  /** Moment de la scène (0 à 1) où le plan commence à apparaître. */
  de: number;
  depart: Camera;
  arrivee: Camera;
  /** Autre version de la photo (sépia…), remplacée par la vraie entre « de » et « a ». */
  variante?: { photo: string; de: number; a: number };
}

export interface SceneFilm {
  id: string;
  /** Scène en vraies photos. */
  plans?: Record<Jeu, PlanFilm[]>;
  /** Galerie : « pellicule » fait défiler les photos à l'horizontale, « fondu » les fond l'une dans l'autre. */
  enchainement?: Partial<Record<Jeu, 'pellicule' | 'fondu'>>;
  /** Où le point visé par la caméra se pose à l'écran. */
  pose?: Partial<Record<Jeu, number[]>>;
  /** Scène en séquence d'images numérotées : nombre d'images par jeu. */
  images?: Record<Jeu, number>;
}

export interface OptionsFilm {
  /** Dossier public des photos, par exemple « /photos ». */
  photos: string;
  /** Dossier public des séquences, par exemple « /frames ». */
  dossier: string;
  /** Extension des fichiers, par exemple « webp ». */
  extension: string;
  /** Part de la hauteur occupée par la photo en format compact (le texte se pose en dessous). */
  basCompact: number;
  /** Couleur du fond, sous la photo. */
  fond: string;
  /** Appelé quand la toute première image est dessinée. */
  auPremierDessin?: () => void;
}

/** Nombre de téléchargements simultanés. */
const SIMULTANES = 6;
/** Densité d'écran maximale prise en compte. */
const DENSITE_MAX = 2;

/** Les images d'une scène. */
export class FrameSequence {
  readonly id: string;
  readonly total: number;
  /** 1 = toutes les images ; 2 = une image sur deux (tablette). */
  readonly pas: number;
  private readonly adresse: (numero: number) => string;
  private readonly images: (HTMLImageElement | null)[];
  private readonly pretes: boolean[];
  private readonly enAttente: (((ok: boolean) => void) | null)[];

  constructor(id: string, total: number, pas: number, adresse: (numero: number) => string) {
    this.id = id;
    this.total = total;
    this.pas = pas;
    this.adresse = adresse;
    this.images = new Array(total).fill(null);
    this.pretes = new Array(total).fill(false);
    this.enAttente = new Array(total).fill(null);
  }

  /** Index de l'image pour une progression de 0 à 1, en respectant le pas. */
  indexPour(progression: number): number {
    const p = Math.min(1, Math.max(0, progression));
    const brut = Math.round(p * (this.total - 1));
    if (this.pas <= 1) return brut;
    const cale = Math.round(brut / this.pas) * this.pas;
    return Math.min(this.total - 1, cale);
  }

  /**
   * Ordre de chargement : d'abord quelques images réparties sur toute la scène, puis on affine.
   * Un scroll rapide trouve ainsi toujours une image proche à afficher.
   */
  ordre(): number[] {
    const utiles: number[] = [];
    for (let i = 0; i < this.total; i += this.pas) utiles.push(i);
    if (utiles[utiles.length - 1] !== this.total - 1) utiles.push(this.total - 1);
    const vus = new Set<number>();
    const ordre: number[] = [];
    const ajouter = (i: number) => {
      if (!vus.has(i)) {
        vus.add(i);
        ordre.push(i);
      }
    };
    ajouter(utiles[0]);
    ajouter(utiles[utiles.length - 1]);
    for (let saut = 16; saut >= 1; saut = Math.floor(saut / 2)) {
      for (let k = 0; k < utiles.length; k += saut) ajouter(utiles[k]);
    }
    // On ne redemande pas ce qui est déjà chargé ou en cours.
    return ordre.filter((i) => this.images[i] === null);
  }

  /** Télécharge une image. La promesse se résout dans tous les cas, pour ne jamais bloquer la file. */
  telecharger(index: number): Promise<boolean> {
    return new Promise((resoudre) => {
      if (this.images[index]) return resoudre(this.pretes[index]);
      const img = new Image();
      img.decoding = 'async';
      this.images[index] = img;
      const finir = (ok: boolean) => {
        this.enAttente[index] = null;
        this.pretes[index] = ok;
        resoudre(ok);
      };
      this.enAttente[index] = finir;
      img.onload = () => finir(true);
      img.onerror = () => finir(false);
      img.src = this.adresse(index + 1);
    });
  }

  /** L'image demandée si elle est prête, sinon la plus proche déjà chargée. */
  plusProche(index: number): { image: HTMLImageElement; index: number } | null {
    for (let ecart = 0; ecart < this.total; ecart++) {
      const avant = index - ecart;
      const apres = index + ecart;
      if (avant >= 0 && this.pretes[avant]) return { image: this.images[avant]!, index: avant };
      if (apres < this.total && this.pretes[apres]) return { image: this.images[apres]!, index: apres };
    }
    return null;
  }

  /** Libère la mémoire d'une scène éloignée. */
  liberer(): void {
    for (let i = 0; i < this.total; i++) {
      const img = this.images[i];
      if (img) {
        img.onload = null;
        img.onerror = null;
        img.src = '';
      }
      this.images[i] = null;
      // Un téléchargement interrompu doit quand même rendre sa place dans la file.
      this.enAttente[i]?.(false);
      this.pretes[i] = false;
    }
  }
}

/** Part de la fin d'une scène pendant laquelle elle se fond dans la suivante. */
const FONDU_SCENES = 0.07;
/** Écart entre deux photos d'une pellicule, en part de la largeur. */
export const ECART_PELLICULE = 0.012;
/** Glissement de la photo dans son cadre pendant qu'une pellicule défile (effet de profondeur). */
const PROFONDEUR = 0.12;
/** Part basse de la photo qui se fond dans le fond, en format compact. */
const FONDU_BAS = 0.38;

type Source = ImageBitmap | HTMLImageElement;

interface Photo {
  /** L'image prête à dessiner : décompressée une fois pour toutes, pour ne jamais saccader au scroll. */
  source: Source | null;
  l: number;
  h: number;
  /** Vrai quand le chargement est terminé (même en échec : on dessine alors le fond, sans bloquer le film). */
  prete: boolean;
}

interface Zone {
  x: number;
  y: number;
  l: number;
  h: number;
}

/** Le film complet : un canvas, des plans photo ou une séquence par scène. */
export class Film {
  private readonly ecran: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly scenes: SceneFilm[];
  private readonly options: OptionsFilm;
  private sequences: (FrameSequence | null)[] = [];
  private photos = new Map<string, Photo>();
  /** Photos à charger, par ordre d'urgence. Une seule à la fois : deux décompressions ne se gênent jamais. */
  private attente: string[] = [];
  private chargement = false;
  /** Résolue une fois la page affichée : le texte et l'affiche passent avant la première photo du film. */
  private readonly pageAffichee = new Promise<void>((resoudre) => {
    const lancer = () => requestAnimationFrame(() => setTimeout(resoudre, 0));
    if (document.readyState === 'complete') lancer();
    else window.addEventListener('load', lancer, { once: true });
  });
  private jeu: Jeu = 'desktop';
  private file: { sequence: FrameSequence; index: number }[] = [];
  private enCours = 0;
  private courante = -1;
  private cible = { scene: 0, film: 0, reelle: 0 };
  /** Hauteur de la photo imposée par une scène (part de l'écran), sinon la valeur du format. */
  private bas: (number | null)[] = [];
  private aRedessiner = false;
  private premier = false;
  private detruit = false;

  constructor(ecran: HTMLCanvasElement, scenes: SceneFilm[], options: OptionsFilm) {
    this.ecran = ecran;
    // Canvas opaque : le navigateur n'a aucune transparence à composer avec la page.
    this.ctx = ecran.getContext('2d', { alpha: false })!;
    this.scenes = scenes;
    this.options = options;
    this.bas = scenes.map(() => null);
  }

  /** Choisit le jeu d'images et le pas des séquences, puis repart de zéro. À appeler au démarrage et à chaque rotation. */
  configurer(jeu: Jeu, pas: number): void {
    this.sequences.forEach((s) => s?.liberer());
    this.photos.forEach((photo) => this.oublier(photo));
    this.photos.clear();
    this.attente = [];
    this.jeu = jeu;
    this.file = [];
    this.courante = -1;
    this.bas = this.scenes.map(() => null);
    const { dossier, extension } = this.options;
    this.sequences = this.scenes.map((scene) =>
      scene.plans || !scene.images
        ? null
        : new FrameSequence(scene.id, scene.images[jeu], pas, (n) => `${dossier}/${jeu}/${scene.id}_${String(n).padStart(4, '0')}.${extension}`),
    );
    this.redimensionner();
  }

  /** Ajuste la taille du canvas à l'écran et à sa densité (plafonnée à 2). */
  redimensionner(): void {
    const large = this.ecran.clientWidth;
    const haut = this.ecran.clientHeight;
    if (!large || !haut) return;
    const source = this.jeu === 'mobile' ? 1440 : 1920;
    // Inutile de dépasser de beaucoup la définition des photos.
    const densite = Math.max(1, Math.min(window.devicePixelRatio || 1, DENSITE_MAX, (source * 1.5) / large));
    const w = Math.round(large * densite);
    const h = Math.round(haut * densite);
    if (this.ecran.width !== w || this.ecran.height !== h) {
      this.ecran.width = w;
      this.ecran.height = h;
      this.aRedessiner = true;
    }
    // Redimensionner un canvas remet son contexte à zéro : on redemande le meilleur lissage des photos.
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = 'high';
  }

  /**
   * Demande l'affichage d'une scène.
   * @param film progression du film dans la scène (0 à 1) : c'est elle qui anime les plans.
   * @param reelle progression réelle du scroll dans la scène : c'est elle qui déclenche le fondu vers la scène suivante.
   */
  afficher(scene: number, film: number, reelle = film): void {
    if (!this.scenes[scene]) return;
    if (scene !== this.courante) this.changerDeScene(scene);
    if (this.cible.scene === scene && this.cible.film === film && this.cible.reelle === reelle) return;
    this.cible = { scene, film, reelle };
    this.aRedessiner = true;
  }

  /** Fixe la hauteur de la photo d'une scène (part de l'écran, 0 à 1). null : valeur du format. */
  cadrer(scene: number, bas: number | null): void {
    if (this.bas[scene] === bas) return;
    this.bas[scene] = bas;
    if (scene === this.cible.scene) this.aRedessiner = true;
  }

  /** À appeler à chaque image d'animation : dessine si quelque chose a changé. */
  rendre(): void {
    if (!this.aRedessiner || this.detruit) return;
    const { scene, film, reelle } = this.cible;
    const suivante = scene + 1 < this.scenes.length ? lisser(1 - FONDU_SCENES, 1, reelle) : 0;
    // Tant que la scène en cours n'a rien à montrer, on garde l'image précédente.
    if (!this.estPrete(scene, film)) return;
    const complet = suivante === 0 || this.estPrete(scene + 1, 0);
    const { ctx } = this;
    ctx.globalAlpha = 1;
    ctx.fillStyle = this.options.fond;
    ctx.fillRect(0, 0, this.ecran.width, this.ecran.height);
    this.peindre(scene, film, 1);
    if (suivante > 0 && complet) this.peindre(scene + 1, 0, suivante);
    ctx.globalAlpha = 1;
    // S'il manque encore une image (séquence en cours de chargement, scène suivante), on redessinera.
    this.aRedessiner = !complet || !this.estExacte(scene, film);
    if (!this.premier) {
      this.premier = true;
      this.options.auPremierDessin?.();
    }
  }

  /**
   * Ramène une progression (0 à 1) sur celle de l'image réellement affichée.
   * Utile pour une séquence d'images ; avec des plans photo, le mouvement est continu.
   */
  caler(scene: number, progression: number): number {
    const sequence = this.sequences[scene];
    if (!sequence || sequence.total < 2) return progression;
    return sequence.indexPour(progression) / (sequence.total - 1);
  }

  /** Vrai quand l'image demandée est bien celle qui est à l'écran. */
  get aJour(): boolean {
    return !this.aRedessiner;
  }

  detruire(): void {
    this.detruit = true;
    this.file = [];
    this.sequences.forEach((s) => s?.liberer());
    this.photos.forEach((photo) => this.oublier(photo));
    this.photos.clear();
    this.attente = [];
  }

  // ---------------------------------------------------------------- Dessin

  /** Zone de l'écran occupée par la photo d'une scène. */
  private zone(scene: number): Zone {
    const bas = this.bas[scene] ?? (this.jeu === 'mobile' ? this.options.basCompact : 1);
    return { x: 0, y: 0, l: this.ecran.width, h: Math.round(this.ecran.height * borner(bas, 0.1, 1)) };
  }

  /** Dessine une scène à une progression donnée, avec une opacité d'ensemble. */
  private peindre(scene: number, progression: number, opacite: number): void {
    const description = this.scenes[scene];
    const zone = this.zone(scene);
    const { ctx } = this;
    ctx.save();
    ctx.beginPath();
    ctx.rect(zone.x, zone.y, zone.l, zone.h);
    ctx.clip();
    const sequence = this.sequences[scene];
    if (sequence) {
      const trouve = sequence.plusProche(sequence.indexPour(progression));
      if (trouve) this.poser(trouve.image, trouve.image.naturalWidth, trouve.image.naturalHeight, zone, [0.5, 0.5, 1], [0.5, 0.5], opacite);
    } else if (description.plans) {
      const plans = description.plans[this.jeu];
      const pose = description.pose?.[this.jeu] ?? [0.5, 0.5];
      const mode = description.enchainement?.[this.jeu];
      if (mode) this.peindreGalerie(plans, mode, zone, pose, progression, opacite);
      else this.peindrePlans(plans, zone, pose, progression, opacite);
    }
    // En format compact, le bas de la photo se fond dans le fond : le texte vient se poser dessous.
    if (zone.h < this.ecran.height) {
      const degrade = ctx.createLinearGradient(0, zone.h * (1 - FONDU_BAS), 0, zone.h);
      degrade.addColorStop(0, this.transparent());
      degrade.addColorStop(1, this.options.fond);
      ctx.globalAlpha = opacite;
      ctx.fillStyle = degrade;
      ctx.fillRect(zone.x, zone.h * (1 - FONDU_BAS) - 1, zone.l, zone.h * FONDU_BAS + 2);
    }
    ctx.restore();
  }

  /** Plans qui se succèdent en fondu, chacun avec sa caméra. */
  private peindrePlans(plans: PlanFilm[], zone: Zone, pose: number[], progression: number, opacite: number): void {
    for (const visible of decouper(plans, progression)) {
      const plan = plans[visible.index];
      const alpha = opacite * visible.opacite;
      if (plan.variante && progression < plan.variante.a) {
        this.poserPhoto(plan.variante.photo, zone, visible.camera, pose, alpha);
        const virage = lisser(plan.variante.de, plan.variante.a, progression);
        if (virage > 0) this.poserPhoto(plan.photo, zone, visible.camera, pose, alpha * virage);
      } else {
        this.poserPhoto(plan.photo, zone, visible.camera, pose, alpha);
      }
    }
  }

  /** Galerie : la progression 0 à 1 parcourt les photos de la première à la dernière. */
  private peindreGalerie(plans: PlanFilm[], mode: 'pellicule' | 'fondu', zone: Zone, pose: number[], progression: number, opacite: number): void {
    const dernier = plans.length - 1;
    const position = borner(progression) * dernier;
    const premier = Math.min(Math.max(0, dernier - 1), Math.floor(position));
    for (const i of [premier, premier + 1]) {
      const plan = plans[i];
      if (!plan) continue;
      const ecart = i - position;
      const camera = melanger(plan.depart, plan.arrivee, borner((1 - ecart) / 2));
      if (mode === 'fondu') {
        // La photo tient l'écran, puis cède la place à la suivante sur le dernier tiers du trajet.
        const alpha = i === premier ? 1 : lisser(0.62, 1, position - premier);
        if (alpha > 0) this.poserPhoto(plan.photo, zone, camera, pose, opacite * alpha);
        continue;
      }
      if (Math.abs(ecart) >= 1 + ECART_PELLICULE) continue;
      const decalage = ecart * zone.l * (1 + ECART_PELLICULE);
      const cadre = { ...zone, x: zone.x + decalage };
      const { ctx } = this;
      ctx.save();
      ctx.beginPath();
      ctx.rect(cadre.x, cadre.y, cadre.l, cadre.h);
      ctx.clip();
      // La photo glisse un peu moins vite que son cadre : elle semble plus loin que lui.
      this.poserPhoto(plan.photo, cadre, camera, pose, opacite, -decalage * PROFONDEUR);
      ctx.restore();
    }
  }

  private poserPhoto(nom: string, zone: Zone, camera: Camera, pose: number[], opacite: number, glissement = 0): void {
    const photo = this.photos.get(nom);
    if (photo?.prete && photo.source) this.poser(photo.source, photo.l, photo.h, zone, camera, pose, opacite, glissement);
  }

  /** Dessine une image pour qu'elle couvre la zone, selon la caméra. Les positions restent décimales : le mouvement est continu. */
  private poser(image: Source, iw: number, ih: number, zone: Zone, camera: Camera, pose: number[], opacite: number, glissement = 0): void {
    if (!iw || !ih || opacite <= 0) return;
    const r = rectangle(iw, ih, zone, camera, pose);
    this.ctx.globalAlpha = Math.min(1, opacite);
    this.ctx.drawImage(image, r.x + glissement, r.y, r.l, r.h);
  }

  /** La couleur du fond, totalement transparente (pour les dégradés). */
  private transparent(): string {
    const hex = this.options.fond.replace('#', '');
    const [r, v, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return `rgba(${r}, ${v}, ${b}, 0)`;
  }

  // ---------------------------------------------------------------- Chargement

  /** Noms des photos qu'une scène peut montrer. */
  private photosDe(scene: number): string[] {
    const plans = this.scenes[scene]?.plans?.[this.jeu] ?? [];
    return plans.flatMap((plan) => (plan.variante ? [plan.variante.photo, plan.photo] : [plan.photo]));
  }

  /** Photos nécessaires pour dessiner une scène à une progression donnée. */
  private photosVisibles(scene: number, progression: number): string[] {
    const description = this.scenes[scene];
    const plans = description?.plans?.[this.jeu];
    if (!plans) return [];
    if (description.enchainement?.[this.jeu]) {
      const position = borner(progression) * (plans.length - 1);
      const premier = Math.floor(position);
      return [plans[premier], position > premier ? plans[premier + 1] : undefined].flatMap((plan) => (plan ? [plan.photo] : []));
    }
    return decouper(plans, progression).flatMap(({ index }) => {
      const plan = plans[index];
      return plan.variante && progression < plan.variante.a ? [plan.variante.photo, plan.photo] : [plan.photo];
    });
  }

  /** Vrai si la scène a de quoi être dessinée (au moins une image approchante pour une séquence). */
  private estPrete(scene: number, progression: number): boolean {
    const sequence = this.sequences[scene];
    if (sequence) return sequence.plusProche(sequence.indexPour(progression)) !== null;
    return this.photosVisibles(scene, progression).every((nom) => this.photos.get(nom)?.prete);
  }

  /** Vrai si ce qui est dessiné est exactement ce qui était demandé. */
  private estExacte(scene: number, progression: number): boolean {
    const sequence = this.sequences[scene];
    if (!sequence) return true;
    const index = sequence.indexPour(progression);
    return sequence.plusProche(index)?.index === index;
  }

  /** Charge la photo suivante de la file d'attente, puis celle d'après. */
  private chargerSuivante(): void {
    if (this.chargement || this.detruit) return;
    const nom = this.attente.shift();
    if (nom === undefined) return;
    if (this.photos.has(nom)) return this.chargerSuivante();
    const photo: Photo = { source: null, l: 0, h: 0, prete: false };
    this.photos.set(nom, photo);
    this.chargement = true;
    // Les photos de la scène en cours passent devant ; celles des scènes voisines se chargent en tâche de fond.
    const urgente = this.photosDe(this.courante).includes(nom);
    this.obtenir(`${this.options.photos}/${this.jeu}/${nom}.${this.options.extension}`, urgente).then((source) => {
      this.chargement = false;
      if (this.photos.get(nom) === photo) {
        photo.source = source;
        photo.l = source ? source.width : 0;
        photo.h = source ? source.height : 0;
        photo.prete = true;
        this.aRedessiner = true;
      } else if (source && 'close' in source) {
        // La photo a été libérée entre-temps (scroll rapide, rotation) : on rend la mémoire tout de suite.
        source.close();
      }
      this.chargerSuivante();
    });
  }

  /**
   * Télécharge et décompresse une photo. La décompression se fait hors du fil d'affichage
   * (createImageBitmap sur le fichier) : elle ne coûte aucune image au scroll.
   */
  private async obtenir(adresse: string, urgente: boolean): Promise<Source | null> {
    if ('createImageBitmap' in window) {
      try {
        const reponse = await fetch(adresse, { priority: urgente ? 'auto' : 'low' });
        if (reponse.ok) return await createImageBitmap(await reponse.blob());
      } catch {
        // On retombe sur une balise image classique.
      }
    }
    return new Promise((resoudre) => {
      const image = new Image();
      image.decoding = 'async';
      image.onload = () => {
        if (image.decode) image.decode().then(() => resoudre(image), () => resoudre(image));
        else resoudre(image);
      };
      image.onerror = () => resoudre(null);
      image.src = adresse;
    });
  }

  private oublier(photo: Photo): void {
    if (photo.source && 'close' in photo.source) photo.source.close();
    photo.source = null;
    photo.prete = false;
  }

  /** Charge la scène en cours et ses voisines ; libère celles qui sont à plus d'une scène de distance. */
  private changerDeScene(scene: number): void {
    this.courante = scene;
    // ---- Photos : la scène en cours d'abord, puis la suivante, puis la précédente
    const utiles = new Set<string>();
    for (const i of [scene, scene + 1, scene - 1]) for (const nom of this.photosDe(i)) utiles.add(nom);
    for (const [nom, photo] of this.photos) {
      if (utiles.has(nom)) continue;
      this.oublier(photo);
      this.photos.delete(nom);
    }
    this.attente = [...utiles].filter((nom) => !this.photos.has(nom));
    this.pageAffichee.then(() => this.chargerSuivante());
    // ---- Séquences d'images
    this.sequences.forEach((s, i) => {
      if (Math.abs(i - scene) > 1) s?.liberer();
    });
    this.file = [];
    for (const i of [scene, scene + 1]) {
      const sequence = this.sequences[i];
      if (!sequence) continue;
      for (const index of sequence.ordre()) this.file.push({ sequence, index });
    }
    this.pomper();
  }

  private pomper(): void {
    while (this.enCours < SIMULTANES && this.file.length > 0) {
      const { sequence, index } = this.file.shift()!;
      this.enCours++;
      sequence.telecharger(index).then(() => {
        this.enCours--;
        if (this.detruit) return;
        if (sequence === this.sequences[this.cible.scene]) this.aRedessiner = true;
        this.pomper();
      });
    }
  }
}
