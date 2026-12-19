# Refonte en scroll du site Centristes & Territoires : passage dans Wix

Maquette : `index.html` (générée par `python3 build.py` à partir de `gabarit.html`, `site.css`, `site.js` et des données du dossier `sources/`). Pour ouvrir le calque qui indique, section par section, comment la refaire dans Wix, cliquer sur « Voir les équivalences Wix » (bouton en bas à gauche).

## 1. Ce qu'il faut savoir avant de commencer

- Wix n'importe pas une page HTML pour en faire un site modifiable. La maquette sert de modèle : la page se reconstruit dans l'éditeur, section par section, avec les éléments natifs de Wix. Une fois reconstruite, elle se modifie entièrement à la souris, sans code.
- Le mieux est de passer le site sur **Wix Studio**, qui a les animations de scroll, les éléments « sticky » et les sections épinglées. L'éditeur Wix classique fait les effets d'arrière-plan (parallaxe, zoom, révélation) et les animations d'entrée, mais il est plus limité pour la piste horizontale des élus et les cartes empilées.
- Chaque effet de la maquette a été choisi pour exister dans Wix Studio. Le tableau ci-dessous donne le réglage à appliquer.
- Les contenus (textes, photos, vidéos, PDF) sont ceux du site actuel. Rien n'a été inventé.

## 2. Contenus modifiables par le CMS (le plus simple au quotidien)

Les fichiers du dossier `wix-cms/` s'importent dans Wix : Tableau de bord > CMS > Créer une collection > Importer un CSV.

| Collection | Fichier | Contenu | Utilisation |
|---|---|---|---|
| Élus | `elus.csv` | 16 fiches : nom, fonction, territoire, commissions, biographie, ordre | Répéteur « Vos élus » + page dynamique par élu |
| Interventions | `interventions.csv` | 19 interventions (plénière des 12-13 nov. 2026, commission permanente du 13 nov. 2026) | Répéteur « En séance », filtré par séance |
| Vidéos | `videos.csv` | 653 vidéos reprises des 74 pages de séance du site (2021 à 2026) : titre, séance, type, date, élu, résumé, lien, vignette | Vidéothèque filtrable |
| Contributions | `contributions.csv` | 5 contributions avec résumé et lien PDF | Cartes empilées |

Après l'import :
1. Collection Élus : changer le type du champ « Photo » en *Image* et téléverser les portraits du dossier `img/elus/` (détourés, fond transparent).
2. Collections Interventions et Vidéos : changer le champ « Élu (slug) » en *Référence* vers la collection Élus. La photo et le nom de l'élu s'affichent alors tout seuls.
3. Collection Vidéos : 372 vidéos sont des fichiers MP4 déjà présents dans le Gestionnaire de médias du site, 281 sont des liens Facebook. Le champ « Lien vidéo » contient l'adresse actuelle de chacune. Les vignettes à l'unité sont dans `img/posters/` (la maquette les affiche par planches de 48, `img/planches/`) (nom du fichier dans la colonne « Vignette »).
4. Pour ajouter une séance, il suffit de saisir les nouvelles lignes dans le CMS. La mise en page ne bouge pas.

Les actualités restent dans l'application **Wix Blog** déjà en place. Les photos (`img/photos/`), communiqués (`img/presse/`) et motions (`img/docs/`) sont les images déjà en ligne sur le site : elles sont dans le Gestionnaire de médias, il n'y a rien à téléverser.

## 3. Section par section

Les noms d'effets ci-dessous sont ceux de Wix Studio en français. L'intitulé exact peut varier d'une version de l'éditeur à l'autre : à vérifier dans le panneau Animations > Défilement.

| # | Section | Éléments Wix | Réglages d'animation |
|---|---|---|---|
| 1 | Accueil | Section pleine hauteur épinglée, arrière-plan vidéo (`video/hero.mp4`, montage muet d'interventions), voile bleu, titre sur deux lignes | Fond : effet de scroll *Rétrécir* avec coins arrondis. Ligne 1 du titre : *Déplacer* vers la gauche. Ligne 2 : *Déplacer* vers la droite |
| 2 | Bandeau jaune | Élément *Texte défilant* | Vitesse réglable dans l'élément |
| 3 | Valeurs | Section de 4 écrans de haut, conteneur *sticky*, 4 photos superposées, 4 titres | Photos : effet *Révéler* du bas vers le haut, une par tranche de scroll. Titres : opacité 20 % à 100 % |
| 4 | À propos | Grille 2 colonnes, 3 cartes chiffres | Animation d'entrée *Glisser*, décalée de 0,1 s par carte |
| 5 | Président | Photo détourée dans un conteneur *sticky*, grand « & » jaune, citation, 2 boutons | « & » : *Parallaxe* + *Rotation*. Titre : *Révéler* ligne par ligne |
| 6 | Vos élus | Répéteur relié à la collection Élus | Ordinateur : section épinglée + *Panoramique* horizontal, carte en entrée *Inclinaison 3D*. Mobile : grille de 2 colonnes, sans épinglage. Clic : page dynamique de l'élu |
| 7 | En séance | Élément *Onglets* (une séance par onglet), colonne gauche *sticky*, Répéteur Interventions | Cartes : entrée *Fondu vers le haut* |
| 8 | Vidéothèque | Répéteur relié à la collection Vidéos, filtres (année, type de séance, élu), bouton « Charger plus », *Lecteur vidéo* dans une lightbox | Section : effet de scroll *Agrandir* à l'arrivée. Vignettes : entrée décalée |
| 9 | Galerie | Deux galeries *Bande* (Pro Gallery), une troisième pour les visuels d'amendements | *Panoramique* en sens opposés. Clic : plein écran natif |
| 10 | Actualités | Widget *Articles récents* (Blog) + liste horizontale | Images : *Parallaxe* |
| 11 | Contributions | 5 conteneurs *sticky*, décalage haut de 96, 110, 124, 138 et 152 px | Les cartes s'empilent au scroll. Carte recouverte : *Rétrécir*. Bouton relié au PDF |
| 12 | Presse | Galerie *Bande* des communiqués, chaque image pivotée de 2 à 4 degrés, puis bande des motions et vœux | *Panoramique*. Clic : plein écran |
| 13 | Agenda | 3 colonnes de texte | Ligne jaune : *Révéler* de gauche à droite |
| 14 | Lettre d'information | Conteneur 2 colonnes, bouton vers le PDF du mois | Image : *Zoom* arrière |
| 15 | Contact | Formulaire *Wix Forms* déjà en place, liens Facebook et X | Grand « & » de fond : *Rotation* |

Dans la maquette, 8 extraits de 30 secondes (plénière du 25 juin 2026) et le montage d'accueil se lisent directement. Les 645 autres vidéos s'ouvrent par un lien vers le fichier actuel ou vers Facebook. Dans Wix, toutes se lisent dans la page avec le Lecteur vidéo.

## 4. Charte

- Couleurs : bleu nuit `#14235A`, bleu `#2D4F9E`, bleu ciel `#22A9EE`, jaune `#FFD200` (le « & » du logo, la seule couleur d'accent), fond `#F3F6FB`.
- Polices : titres en *Barlow Condensed* (gras 800), textes en *Inter*. Les deux sont des Google Fonts disponibles dans Wix (Thème du site > Polices > Ajouter).
- Une seule chose bouge à la fois : quand un titre s'anime, la photo reste fixe, et inversement.

## 5. Points à vérifier par le groupe

- Vidéothèque : 65 vidéos ne sont rattachées à aucun élu actuel (anciens membres du groupe, motions, vidéos de séance). Elles restent dans la liste, sans portrait. À trier.
- Le rattachement vidéo / élu a été fait à partir du titre de chaque vidéo sur le site. À relire sur un échantillon.
- Agenda : les dates (7-8 décembre, 17-18 décembre, 8-9 février) sont celles affichées aujourd'hui sur l'accueil. Elles sont à tenir à jour.
- Territoires des élus : ils sont tirés de leurs biographies (commune ou département). À relire par chaque élu.
- Le compte X affiché sur le site actuel est encore `@Elus_ForceTerri` (ancien nom « La Force de nos Territoires »). À confirmer.
- Le montage vidéo d'accueil est un assemblage de 8 interventions du 25 juin 2026. Il peut être remplacé par n'importe quelle vidéo du groupe.
