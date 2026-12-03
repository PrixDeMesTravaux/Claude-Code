// Interface commune, active avec ou sans le film : menu mobile, bouton Appeler,
// navigation par ancres, mesure des clics.

import { naviguer, suspendre } from './moteur';
import { suivre } from './suivi';

// ---------------------------------------------------------------- Menu plein écran (mobile et tablette)

const menu = document.querySelector<HTMLDialogElement>('[data-menu]');
const ouvrirMenu = document.querySelector<HTMLButtonElement>('[data-menu-ouvrir]');

if (menu && ouvrirMenu) {
  ouvrirMenu.addEventListener('click', () => {
    menu.showModal();
    suspendre(true);
  });
  menu.querySelector('[data-menu-fermer]')?.addEventListener('click', () => menu.close());
  menu.addEventListener('close', () => suspendre(false));
  // Passé en grand écran, le menu n'a plus lieu d'être : on le referme.
  window.matchMedia('(min-width: 1000px)').addEventListener('change', (requete) => {
    if (requete.matches && menu.open) menu.close();
  });
}

// ---------------------------------------------------------------- Bouton flottant « Appeler » (mobile)

const appel = document.querySelector<HTMLElement>('[data-appel]');
const boutonAppel = appel?.querySelector<HTMLButtonElement>('[data-appel-bouton]');
const numeros = appel?.querySelector<HTMLElement>('#appel-numeros');

if (appel && boutonAppel && numeros) {
  const basculer = (ouvert: boolean) => {
    numeros.hidden = !ouvert;
    boutonAppel.setAttribute('aria-expanded', String(ouvert));
  };
  boutonAppel.addEventListener('click', () => basculer(Boolean(numeros.hidden)));
  document.addEventListener('click', (evenement) => {
    if (!numeros.hidden && !appel.contains(evenement.target as Node)) basculer(false);
  });
  document.addEventListener('keydown', (evenement) => {
    if (evenement.key === 'Escape' && !numeros.hidden) {
      basculer(false);
      boutonAppel.focus();
    }
  });

  // Le bouton s'efface quand la demande de devis est à l'écran : il ne doit pas recouvrir les champs.
  const devis = document.querySelector('.devis');
  if (devis && 'IntersectionObserver' in window) {
    new IntersectionObserver(
      (entrees) => {
        const visible = entrees.some((e) => e.isIntersecting);
        document.documentElement.classList.toggle('devis-visible', visible);
        if (visible) basculer(false);
      },
      { rootMargin: '-45% 0px -10% 0px' },
    ).observe(devis);
  }
}

// ---------------------------------------------------------------- Ancres

document.addEventListener('click', (evenement) => {
  if (evenement.defaultPrevented || evenement.button !== 0 || evenement.metaKey || evenement.ctrlKey) return;
  const lien = (evenement.target as Element | null)?.closest<HTMLAnchorElement>('a[href^="#"]');
  if (!lien) return;

  if (lien.dataset.suivi) suivre(lien.dataset.suivi);

  const cible = document.getElementById(decodeURIComponent(lien.hash.slice(1)));
  if (!cible) return;
  // Un lien du menu : on referme le menu avant de partir.
  if (menu?.open && lien.closest('[data-menu]')) menu.close();
  // Avec le film, le moteur conduit le trajet. Sans le film, le navigateur fait son saut habituel.
  if (naviguer(cible)) {
    evenement.preventDefault();
    history.replaceState(null, '', lien.hash);
  }
});

// ---------------------------------------------------------------- Mesure des clics (téléphone, liens sortants)

document.addEventListener('click', (evenement) => {
  const element = (evenement.target as Element | null)?.closest<HTMLElement>('[data-suivi]:not(a[href^="#"])');
  if (element?.dataset.suivi) suivre(element.dataset.suivi);
});
