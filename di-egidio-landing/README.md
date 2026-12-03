# Landing page Transports Di Egidio

Page unique en « scrollytelling » : un camion roule de Marange-Silvange (1973) à Foetz (aujourd'hui),
dix scènes pilotées par le défilement, sans coupure.

> **Démo de prospection.** Le nom, le logo et les visuels servent à une présentation privée.
> Ne pas mettre en ligne publiquement sans l'accord de Di Egidio. Tant que `site.demo` vaut `true`
> dans `src/data/scenes.json`, la page porte la balise `noindex` et la mention de démonstration.

## Lancer le projet

```bash
npm install
npm run dev        # http://localhost:4321
npm run build      # site statique dans dist/
npm run preview    # sert dist/ pour le contrôle final
npm run check      # contrôle TypeScript et Astro
```

Node 22 ou plus récent. Au premier lancement, `npm run dev` et `npm run build` génèrent les images
de remplacement du film si le dossier `public/frames` est vide.

## Où se trouve quoi

| Besoin | Fichier |
| --- | --- |
| Changer un texte, un chiffre, un numéro, un client | `src/data/scenes.json` |
| Changer une couleur, une police, une taille | `src/styles/tokens.css` |
| Modifier l'animation d'une scène | `src/components/scenes/SNN….astro` (une scène = un composant + une timeline) |
| Lecteur d'images du film | `src/components/FrameSequence.ts` |
| Moteur de défilement (Lenis, ScrollTrigger, navigation) | `src/scripts/moteur.ts` |
| Formulaire de devis | `src/components/QuoteForm.astro` et `src/scripts/formulaire.ts` |
| Mini-formulaire de candidature | `src/components/Candidature.astro` |
| Mentions légales, confidentialité (brouillons à compléter) | `src/pages/` |

Aucun texte n'est écrit en dur dans les composants : tout vient de `scenes.json`. Les clés qui
commencent par `_` sont des notes pour la personne qui modifie le fichier.

### Modifier un chiffre

Dans `scenes.json`, scène `s03`, tableau `compteurs` : changer `valeur`. Le compteur animé, le texte
de la version sans animation et la description de la page à mettre à jour sont au même endroit
(`site.description`).

## Remplacer les images du film

Le film est une suite d'images WebP numérotées, dessinées sur un canvas selon la position de
défilement. Les images livrées avec le projet sont des **images de remplacement** produites par
`scripts/placeholder-frames.mjs`. Elles tiennent le cadrage et le rythme en attendant les vrais rendus.

Pour poser une vraie séquence :

1. Exporter la scène en WebP, une image par fichier :
   - `public/frames/desktop/s03_0001.webp`, `s03_0002.webp`… en 1920 × 1080 ;
   - `public/frames/mobile/s03_0001.webp`… en 1080 × 1920.
2. Reporter le nombre d'images dans `scenes.json`, scène concernée, clé `images` (`desktop` et `mobile`).
3. Remplacer l'affiche fixe `public/posters/desktop/s03.webp` et `public/posters/mobile/s03.webp`
   (affichée sans animation, en économie de données, et pendant le chargement).
4. Retirer `public/frames/` et `public/posters/` de `.gitignore` pour versionner les vraies images,
   ou les servir depuis un CDN en changeant `film.dossier`.

`npm run frames` régénère toutes les images de remplacement et **écrase** le dossier : ne pas le
lancer une fois les vraies séquences en place. Les commandes `dev` et `build` utilisent l'option
`--si-absent`, qui ne touche à rien si des images existent.

La longueur de défilement d'une scène se règle avec `duree` (en hauteurs d'écran, 100 = un écran).

Règle du cahier des charges à respecter au montage : pas de logo client dans le film (ils sont cités
en texte dans la scène 6 uniquement), pas de visage reconnaissable sans accord écrit.

## Variables d'environnement

Copier `.env.example` en `.env`. Aucune valeur n'est écrite dans le code.

| Variable | Rôle |
| --- | --- |
| `PUBLIC_SITE_URL` | Adresse publique, pour l'adresse canonique et l'image de partage |
| `PUBLIC_QUOTE_WEBHOOK` | Webhook n8n des demandes de devis (JSON) |
| `PUBLIC_APPLY_WEBHOOK` | Webhook n8n des candidatures (multipart, CV joint) |
| `PUBLIC_TURNSTILE_SITEKEY` | Clé de site Cloudflare Turnstile |
| `PUBLIC_PLAUSIBLE_DOMAIN` | Domaine Plausible (mesure sans cookie) |

Sans webhook, les formulaires tournent en **mode démonstration** : la validation et la confirmation
fonctionnent, rien n'est envoyé. C'est le comportement voulu pour la présentation.

Les variables `PUBLIC_*` sont lisibles dans le navigateur. Une adresse de webhook n'est donc pas un
secret. Côté n8n, il faut :

- autoriser l'origine du site (CORS) sur le nœud Webhook ;
- vérifier le jeton Turnstile (`turnstile` dans le corps) avec la clé secrète, qui reste dans n8n ;
- ignorer toute demande dont le champ piège `site_web` est rempli ;
- ne déclencher aucun envoi automatique au client final sans validation humaine.

## Comportements à connaître

- **Deux formats.** « Grand » = écran en paysage d'au moins 560 px de large (images 16:9).
  « Compact » = tout le reste (images 9:16, mise en page mobile). La requête est la même dans
  `global.css` et dans `moteur.ts`.
- **Sans animation.** Avec `prefers-reduced-motion`, l'économie de données ou sans JavaScript, la page
  affiche une affiche fixe par scène et tous les textes. Aucun contenu ne dépend du film.
- **Chargement.** Seules la scène en cours et la suivante sont chargées. Le canvas est plafonné à une
  densité de 2.
- **Postuler.** Si `lienExterne` (scène `s08`) contient une adresse, le bouton y renvoie. Sinon il
  ouvre le mini-formulaire.
- **Langues.** Le sélecteur FR est en place, DE et EN sont prévus en phase 2.

## Contrôles faits

Sur la version de build, avec les images de remplacement :

- Lighthouse mobile : performance 95, accessibilité 100, bonnes pratiques 100. Le score SEO (66)
  vient uniquement de la balise `noindex` de la démo.
- Navigation au clavier sur toute la page, anneau de focus visible partout.
- Rotation portrait / paysage : la scène en cours est conservée.
- Aucune erreur dans la console.
- Formats testés : 1366 × 768, 1920 × 1080, 390 × 844, 768 × 1024, 844 × 390.

Les scores de performance seront à refaire avec les vraies séquences, plus lourdes que les images
de remplacement.

## Avant une mise en ligne

- Accord écrit de Di Egidio, puis `site.demo` à `false`.
- Logo vectoriel officiel et couleurs de la livrée (`film.livree`, `tokens.css`).
- Vraies séquences, affiches et photos de réalisations.
- Chiffres, noms des clients, certifications et récit familial validés par l'entreprise.
- Adresse de la page Facebook et, s'il y en a une, de la page Postuler du site actuel.
- Mentions légales et politique de confidentialité complétées.
- Webhooks n8n, Turnstile et Plausible branchés et testés.
