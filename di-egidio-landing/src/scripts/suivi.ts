// Mesure d'audience, sans cookie (Plausible). Ne fait rien si le script n'est pas chargé :
// il ne l'est que lorsque PUBLIC_PLAUSIBLE_DOMAIN est renseigné.

/** Enregistre un événement (clic sur un bouton d'appel, devis envoyé, etc.). */
export function suivre(evenement: string): void {
  window.plausible?.(evenement);
}
