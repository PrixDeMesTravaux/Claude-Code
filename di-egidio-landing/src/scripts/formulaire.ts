// Outils communs aux deux formulaires (devis et candidature) : contrôle des champs côté client,
// messages d'erreur accessibles, piège à robots.
// Le contrôle côté client aide la personne qui remplit ; il ne remplace pas le contrôle côté serveur.

export type Champ = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

export interface Messages {
  requis: string;
  email: string;
  telephone: string;
  consentement: string;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Renvoie le message d'erreur d'un champ, ou une chaîne vide s'il est correct. */
export function controler(champ: Champ, messages: Messages): string {
  if (champ instanceof HTMLInputElement && champ.type === 'checkbox') {
    return champ.required && !champ.checked ? messages.consentement : '';
  }
  const valeur = champ.value.trim();
  if (!valeur) return champ.required ? messages.requis : '';
  if (champ.type === 'email' && !EMAIL.test(valeur)) return messages.email;
  if (champ.type === 'tel') {
    const chiffres = valeur.replace(/[\s().+-]/g, '');
    if (!/^\d{8,15}$/.test(chiffres)) return messages.telephone;
  }
  return '';
}

/** Affiche (ou efface) l'erreur d'un champ. L'élément d'erreur porte l'identifiant « <id du champ>-erreur ». */
export function signaler(champ: Champ, message: string): void {
  const zone = document.getElementById(`${champ.id}-erreur`);
  if (message) champ.setAttribute('aria-invalid', 'true');
  else champ.removeAttribute('aria-invalid');
  if (zone) {
    zone.textContent = message;
    zone.hidden = !message;
  }
}

/** Les champs contrôlés d'un formulaire (le piège à robots est exclu). */
export function champs(formulaire: HTMLFormElement): Champ[] {
  return [...formulaire.querySelectorAll<Champ>('input:not([type="hidden"]):not([data-piege]), select, textarea')].filter(
    (champ) => !champ.closest('[data-hors-controle]'),
  );
}

/** Contrôle tout le formulaire. Place le focus sur le premier champ en erreur. */
export function toutControler(formulaire: HTMLFormElement, messages: Messages): boolean {
  let premier: Champ | null = null;
  for (const champ of champs(formulaire)) {
    const message = controler(champ, messages);
    signaler(champ, message);
    if (message && !premier) premier = champ;
  }
  premier?.focus();
  return premier === null;
}

/** Contrôle chaque champ quand on le quitte ; efface l'erreur dès qu'elle est corrigée. */
export function surveiller(formulaire: HTMLFormElement, messages: Messages): void {
  for (const champ of champs(formulaire)) {
    champ.addEventListener('blur', () => signaler(champ, controler(champ, messages)));
    const corriger = () => {
      if (champ.hasAttribute('aria-invalid') && !controler(champ, messages)) signaler(champ, '');
    };
    champ.addEventListener('input', corriger);
    champ.addEventListener('change', corriger);
  }
}

/** Vrai si le champ piège (invisible pour un humain) a été rempli : c'est un robot. */
export function estUnRobot(formulaire: HTMLFormElement): boolean {
  const piege = formulaire.querySelector<HTMLInputElement>('[data-piege]');
  return Boolean(piege?.value);
}

/** Charge le script Cloudflare Turnstile quand le formulaire approche de l'écran. */
export function chargerTurnstile(formulaire: HTMLFormElement): void {
  if (!formulaire.querySelector('.cf-turnstile')) return;
  const charger = () => {
    if (document.querySelector('script[data-turnstile]')) return;
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
    script.async = true;
    script.defer = true;
    script.dataset.turnstile = '';
    document.head.append(script);
  };
  if (!('IntersectionObserver' in window)) return charger();
  const observateur = new IntersectionObserver(
    (entrees) => {
      if (entrees.some((e) => e.isIntersecting)) {
        observateur.disconnect();
        charger();
      }
    },
    { rootMargin: '600px' },
  );
  observateur.observe(formulaire);
}

/** Le jeton Turnstile du formulaire, ou une chaîne vide. */
export function jetonTurnstile(formulaire: HTMLFormElement): string {
  return formulaire.querySelector<HTMLInputElement>('[name="cf-turnstile-response"]')?.value ?? '';
}
