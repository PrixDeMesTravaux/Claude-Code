// Lecteur d'images du film.
//
// Pas de lecture vidéo : chaque scène est une suite d'images WebP numérotées, et l'on dessine
// dans un <canvas> l'image qui correspond à la progression du scroll.
//
// - FrameSequence : les images d'une scène (chargement progressif, image la plus proche disponible).
// - Film : le canvas, le choix du jeu d'images (desktop ou mobile), la file de chargement.
//   Seules la scène en cours et la suivante sont chargées ; les scènes éloignées sont libérées.

export type Jeu = 'desktop' | 'mobile';

export interface SceneFilm {
  id: string;
  images: Record<Jeu, number>;
}

export interface OptionsFilm {
  /** Dossier public des séquences, par exemple « /frames ». */
  dossier: string;
  /** Extension des fichiers, par exemple « webp ». */
  extension: string;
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

/** Le film complet : un canvas, une séquence par scène. */
export class Film {
  private readonly ecran: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly scenes: SceneFilm[];
  private readonly options: OptionsFilm;
  private sequences: FrameSequence[] = [];
  private jeu: Jeu = 'desktop';
  private file: { sequence: FrameSequence; index: number }[] = [];
  private enCours = 0;
  private courante = -1;
  private cible = { scene: 0, index: 0 };
  private dessinee = { scene: -1, index: -1 };
  private aRedessiner = false;
  private premier = false;
  private detruit = false;

  constructor(ecran: HTMLCanvasElement, scenes: SceneFilm[], options: OptionsFilm) {
    this.ecran = ecran;
    this.ctx = ecran.getContext('2d', { alpha: false })!;
    this.scenes = scenes;
    this.options = options;
  }

  /** Choisit le jeu d'images et le pas, puis repart de zéro. À appeler au démarrage et à chaque rotation. */
  configurer(jeu: Jeu, pas: number): void {
    this.sequences.forEach((s) => s.liberer());
    this.jeu = jeu;
    this.file = [];
    this.courante = -1;
    this.dessinee = { scene: -1, index: -1 };
    const { dossier, extension } = this.options;
    this.sequences = this.scenes.map(
      (scene) =>
        new FrameSequence(scene.id, scene.images[jeu], pas, (n) => `${dossier}/${jeu}/${scene.id}_${String(n).padStart(4, '0')}.${extension}`),
    );
    this.redimensionner();
  }

  /** Ajuste la taille du canvas à l'écran et à sa densité (plafonnée à 2). */
  redimensionner(): void {
    const large = this.ecran.clientWidth;
    const haut = this.ecran.clientHeight;
    if (!large || !haut) return;
    const source = this.jeu === 'mobile' ? 1080 : 1920;
    // Inutile de dépasser de beaucoup la définition des images sources.
    const densite = Math.max(1, Math.min(window.devicePixelRatio || 1, DENSITE_MAX, (source * 1.5) / large));
    const w = Math.round(large * densite);
    const h = Math.round(haut * densite);
    if (this.ecran.width !== w || this.ecran.height !== h) {
      this.ecran.width = w;
      this.ecran.height = h;
      this.dessinee = { scene: -1, index: -1 };
      this.aRedessiner = true;
    }
  }

  /** Demande l'affichage de l'image correspondant à la progression (0 à 1) d'une scène. */
  afficher(scene: number, progression: number): void {
    const sequence = this.sequences[scene];
    if (!sequence) return;
    this.cible = { scene, index: sequence.indexPour(progression) };
    if (scene !== this.courante) this.changerDeScene(scene);
    this.aRedessiner = true;
  }

  /** À appeler à chaque image d'animation : dessine si nécessaire. */
  rendre(): void {
    if (!this.aRedessiner || this.detruit) return;
    const sequence = this.sequences[this.cible.scene];
    if (!sequence) return;
    const trouve = sequence.plusProche(this.cible.index);
    if (!trouve) return; // rien de chargé pour cette scène : on garde l'image précédente
    if (trouve.index === this.cible.index) this.aRedessiner = false;
    if (this.dessinee.scene === this.cible.scene && this.dessinee.index === trouve.index) return;
    this.dessiner(trouve.image);
    this.dessinee = { scene: this.cible.scene, index: trouve.index };
    if (!this.premier) {
      this.premier = true;
      this.options.auPremierDessin?.();
    }
  }

  /**
   * Ramène une progression (0 à 1) sur celle de l'image réellement affichée.
   * Sert à faire avancer un élément HTML par les mêmes pas que le film.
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
    this.sequences.forEach((s) => s.liberer());
  }

  /** Dessine l'image en couvrant tout le canvas (équivalent de object-fit: cover). */
  private dessiner(image: HTMLImageElement): void {
    const cw = this.ecran.width;
    const ch = this.ecran.height;
    const iw = image.naturalWidth;
    const ih = image.naturalHeight;
    if (!iw || !ih) return;
    const echelle = Math.max(cw / iw, ch / ih);
    const w = iw * echelle;
    const h = ih * echelle;
    this.ctx.drawImage(image, (cw - w) / 2, (ch - h) / 2, w, h);
  }

  /** Charge la scène en cours puis la suivante ; libère celles qui sont à plus d'une scène de distance. */
  private changerDeScene(scene: number): void {
    this.courante = scene;
    this.sequences.forEach((s, i) => {
      if (Math.abs(i - scene) > 1) s.liberer();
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
