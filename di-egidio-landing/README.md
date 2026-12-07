# Landing page Transports Di Egidio

Page unique en « scrollytelling » : de 1973 à aujourd'hui, de Marange-Silvange à Foetz, dix scènes
pilotées par le défilement, sans coupure. Le film est fait de **vraies photos de la flotte Di Egidio**,
animées en direct par des mouvements de caméra.

> **Démo de prospection.** Le nom, le logo et les photos servent à une présentation privée.
> Ne pas mettre en ligne publiquement sans l'accord de Di Egidio. Tant que `site.demo` vaut `true`
> dans `src/data/scenes.json`, la page porte la balise `noindex` et la mention de démonstration.
>
> **Les photos ne sont pas dans le dépôt Git.** Elles appartiennent à Di Egidio. Le projet les
> télécharge depuis le site public di-egidio.com au premier lancement, dans des dossiers ignorés par Git
> (`sources/`, `public/photos/`, `public/posters/`, `public/clients/`, `public/og-image.jpg`).
> Il en va de même pour les logos des clients (scène 6), qui sont les marques de leurs propriétaires.
> Ne pas les ajouter au dépôt tant que l'entreprise n'a pas donné son accord.

## Lancer le projet

```bash
npm install
npm run dev        # http://localhost:4321
npm run build      # site statique dans dist/
npm run preview    # sert dist/ pour le contrôle final
npm run check      # contrôle TypeScript et Astro
npm run autonome   # toute la page dans un seul fichier : demo/di-egidio-demo.html
npm run apercu     # le même fichier, étiqueté « maquette non officielle », pour un aperçu privé
```

`npm run autonome` fabrique un fichier unique (environ 10 Mo) qui s'ouvre d'un double-clic dans un
navigateur, sans serveur, sans installation et sans connexion. Il sert à montrer la démo sur un autre
ordinateur. Il contient les photos : il reste hors du dépôt Git et ne se diffuse pas publiquement.
Les pages « Mentions légales » et « Confidentialité » n'y sont pas incluses.

Dans l'application Claude Code sur ordinateur, le bouton d'aperçu lance aussi le site : la
configuration `di-egidio-landing` est déclarée dans `.claude/launch.json`, à la racine du dépôt.

Node 22 ou plus récent. Au premier lancement, `npm run dev` et `npm run build` téléchargent les photos
(une connexion internet suffit, environ 20 Mo) et fabriquent les images du site. Les fois suivantes,
rien n'est retéléchargé. Sans connexion, la page s'affiche avec des images grises à la place des photos.

## Où se trouve quoi

| Besoin | Fichier |
| --- | --- |
| Changer un texte, un chiffre, un numéro, un client | `src/data/scenes.json` |
| Changer une couleur, une police, une taille | `src/styles/tokens.css` |
| Modifier l'animation d'une scène | `src/components/scenes/SNN….astro` (une scène = un composant + une timeline) |
| Choisir une photo, régler un mouvement de caméra | `src/data/scenes.json`, clé `plans` de la scène |
| Liste des photos à télécharger | `scripts/photos.json` |
| Lecteur du film (dessin des photos dans le canvas) | `src/components/FrameSequence.ts` |
| Calcul du cadrage, partagé avec le script des photos | `src/lib/cadrage.mjs` |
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

## Les photos du film

Le film n'est pas une vidéo. Chaque scène est faite de un ou plusieurs **plans** : une photo et un
mouvement de caméra. Le navigateur dessine la photo dans un canvas à chaque image, selon la position
de défilement. Le mouvement est donc continu, sans saccade, quelle que soit la vitesse du scroll.

### Régler un plan

Dans `scenes.json`, scène concernée, clé `plans` :

```json
{
  "photo": "03869",
  "de": 0,
  "desktop": [[0.38, 0.52, 1.22], [0.42, 0.5, 1.04]],
  "mobile": [[0.33, 0.52, 1.16], [0.33, 0.52, 1.02]]
}
```

- `photo` : nom de la photo dans `scripts/photos.json`.
- `desktop` et `mobile` : la caméra de départ, puis celle d'arrivée. Une caméra s'écrit
  `[fx, fy, zoom]`. `fx` et `fy` désignent le point de la photo que l'on vise, de 0 à 1 depuis le coin
  haut gauche. `zoom` vaut 1 quand la photo couvre tout juste l'image, 1,2 quand elle est agrandie de 20 %.
- `de` : moment de la scène (0 à 1) où le plan commence à apparaître. Deux plans se fondent l'un dans
  l'autre. La fin d'une scène se fond dans le début de la suivante.
- `pose` (sur la scène) : où le point visé se place à l'écran. `[0.68, 0.5]` le met à droite, pour
  laisser la place au texte à gauche.
- `variante` : une autre version de la même photo (sépia) qui laisse place à l'originale.
- `enchainement` (scène 5) : `pellicule` fait défiler les photos à l'horizontale, `fondu` les enchaîne
  sur place.

En format compact (téléphone), la photo occupe le haut de l'écran sur la part `film.basCompact`
et se fond dans le fond sombre. Le texte se pose en dessous.

### Ajouter ou changer une photo

1. Déclarer la photo dans `scripts/photos.json` (un nom court, le chemin du fichier, le sujet).
   Pour une photo fournie par l'entreprise, déposer le fichier dans `sources/photos/` sous le même
   nom de fichier : le script ne télécharge que ce qui manque.
2. L'utiliser dans un plan de `scenes.json`.
3. Lancer `npm run photos` : le script refait les images du site, les affiches fixes de chaque scène
   (mode sans animation), les logos des clients et l'image de partage.

Les photos du site public font 1920 pixels de large. Pour une mise en ligne, demander les originaux
en haute définition au photographe : l'image restera nette sur les grands écrans et en zoom.

### Poser une vraie séquence vidéo

Le lecteur sait aussi lire une suite d'images WebP numérotées, pour une scène tournée en vidéo.
Dans la scène, remplacer `plans` par `"images": { "desktop": 72, "mobile": 36 }` et déposer les images
dans `public/frames/desktop/s03_0001.webp`… (1920 × 1080) et `public/frames/mobile/s03_0001.webp`…
(1080 × 1920). Remplacer aussi les affiches `public/posters/…/s03.webp`.

La longueur de défilement d'une scène se règle avec `duree` (en hauteurs d'écran, 100 = un écran).

### Scène 6 : la photo découpée et les logos des clients

- La photo en bandes est UNE seule photo (`collage.photo` dans `scenes.json`), découpée par le style :
  les bandes tombent l'une après l'autre et recomposent l'image. `collage.cadre` règle ce qu'on en voit,
  avec la même écriture que les caméras du film (`[fx, fy, zoom]`, pour `desktop` et `mobile`).
- Les logos des clients sont déclarés dans `scripts/photos.json` (`clients`) et reliés à la liste
  `clients` de la scène. Ils viennent de la page d'accueil du site actuel de l'entreprise. Si un logo
  manque, le nom du client s'écrit en toutes lettres à sa place.

Règles du cahier des charges à respecter : les logos des clients n'apparaissent que dans cette
section dédiée, jamais dans le film ; pas de visage reconnaissable sans accord écrit.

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

- **Deux formats.** « Grand » = écran en paysage d'au moins 560 px de large (photo plein écran, texte
  par-dessus). « Compact » = tout le reste (photo en haut, texte en dessous). La requête est la même
  dans `global.css` et dans `moteur.ts`.
- **Sans animation.** Avec `prefers-reduced-motion`, l'économie de données ou sans JavaScript, la page
  affiche une affiche fixe par scène et tous les textes. Aucun contenu ne dépend du film.
- **Chargement.** Seules les photos de la scène en cours et de ses voisines sont en mémoire. Elles sont
  décompressées hors du fil d'affichage, une à la fois, et seulement une fois la page affichée.
  Le canvas est plafonné à une densité de 2.
- **Postuler.** Si `lienExterne` (scène `s08`) contient une adresse, le bouton y renvoie. Sinon il
  ouvre le mini-formulaire.
- **Langues.** Le sélecteur FR est en place, DE et EN sont prévus en phase 2.

## Contrôles faits

Sur la version de build, avec les vraies photos :

- Fluidité : défilement complet à vitesse constante, 60 images par seconde, aucune image de plus de
  34 ms, en 1600 × 900 comme en 390 × 844.
- Lighthouse mobile : performance 92, accessibilité 100, bonnes pratiques 100. Le score SEO (66)
  vient uniquement de la balise `noindex` de la démo.
- Navigation au clavier sur toute la page, anneau de focus visible partout.
- Mode sans animation (`prefers-reduced-motion`) : une photo fixe par scène, tous les textes visibles.
- Aucune erreur dans la console.
- Formats testés : 1366 × 768, 1600 × 900, 390 × 844, 768 × 1024, 844 × 390.

## Avant une mise en ligne

- Accord écrit de Di Egidio, puis `site.demo` à `false`.
- Droits d'usage des photos confirmés par écrit, originaux en haute définition, puis retrait des
  dossiers d'images de `.gitignore` (ou hébergement sur un CDN en changeant `film.photos`).
- Logo vectoriel officiel et couleurs de la charte (`tokens.css`).
- Adresse postale à confirmer : le site actuel de l'entreprise indique « 2 rue Georges Claude,
  57365 Ennery », le cahier des charges « 4 allée des Mineurs, ZAC de Jailly, 57535 Marange-Silvange ».
- « Palme du Transport 2017 » (scène 7) : libellé exact à confirmer.
- Chiffres, noms et logos des clients, certifications et récit familial validés par l'entreprise
  (l'usage d'un logo suppose l'accord du client concerné).
- Adresse de la page Facebook et, s'il y en a une, de la page Postuler du site actuel.
- Mentions légales et politique de confidentialité complétées.
- Webhooks n8n, Turnstile et Plausible branchés et testés.
