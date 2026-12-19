# Refonte en scroll du site Centristes & Territoires : passage dans Wix

Maquette : `index.html`. Pour ouvrir le calque qui indique, section par section, comment la refaire dans Wix, cliquer sur « Voir les équivalences Wix » (bouton en bas à gauche).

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
| Contributions | `contributions.csv` | 5 contributions avec résumé et lien PDF | Cartes empilées |

Après l'import :
1. Collection Élus : changer le type du champ « Photo » en *Image* et téléverser les portraits du dossier `img/elus/` (ils sont détourés, sur fond transparent).
2. Collection Interventions : changer le champ « Élu (slug) » en *Référence* vers la collection Élus. La photo de l'élu s'affiche alors toute seule à côté de son intervention.
3. Pour ajouter une séance, il suffit de saisir les nouvelles interventions dans le CMS. La mise en page ne bouge pas.

Les actualités restent dans l'application **Wix Blog** déjà en place.

## 3. Section par section

| # | Section | Éléments Wix | Réglages d'animation |
|---|---|---|---|
| 1 | Accueil | Section 100 % hauteur, arrière-plan = `groupe.webp` (hémicycle), voile bleu dégradé, titre | Arrière-plan : effet de scroll *Zoom*. Titre : animation de scroll *Disparaître* + *Monter* |
| 2 | Valeurs | Section de 250 % de hauteur, conteneur *sticky*, 4 titres | Chaque titre : animation de scroll *Révéler* (vers le haut), plages décalées de 20 % |
| 3 | À propos | Grille 2 colonnes, 3 cartes chiffres | Animation d'entrée *Glisser* décalée de 0,1 s par carte |
| 4 | Président | Photo détourée dans un conteneur *sticky*, grand « & » jaune | « & » : effet de scroll *Parallaxe* |
| 5 | Vos élus | Répéteur relié à la collection Élus | Ordinateur : section épinglée + animation de scroll *Panoramique* horizontale. Mobile : grille de 2 colonnes, sans épinglage. Clic sur une carte : page dynamique de l'élu |
| 6 | En séance | Élément *Onglets* (une séance par onglet), colonne gauche *sticky*, Répéteur Interventions | Cartes : animation d'entrée *Fondu* |
| 7 | Vidéos | Élément *Lecteur vidéo* : coller le lien Facebook tel quel (Wix accepte aussi YouTube) | Animation d'entrée *Zoom* |
| 8 | Actualités | Widget *Articles récents* (Blog) + bandeau défilant | Images : effet de scroll *Parallaxe* |
| 9 | Contributions | 5 conteneurs *sticky*, décalage haut de 96, 110, 124, 138 et 152 px | Les cartes s'empilent toutes seules au scroll. Bouton relié au PDF |
| 10 | Agenda | 3 colonnes de texte | Ligne jaune : animation de scroll *Révéler* de gauche à droite |
| 11 | Lettre d'information | Conteneur 2 colonnes, bouton vers le PDF du mois | Entrée *Fondu* |
| 12 | Contact | Formulaire *Wix Forms* déjà en place, liens Facebook et X | Aucune |

## 4. Charte

- Couleurs : bleu nuit `#14235A`, bleu `#2D4F9E`, bleu ciel `#22A9EE`, jaune `#FFD200` (le « & » du logo, la seule couleur d'accent), fond `#F3F6FB`.
- Polices : titres en *Barlow Condensed* (gras 800), textes en *Inter*. Les deux sont des Google Fonts disponibles dans Wix (Thème du site > Polices > Ajouter).
- Une seule chose bouge à la fois : quand un titre s'anime, la photo reste fixe, et inversement.

## 5. Points à vérifier par le groupe

- Les vidéos de la section « Vidéos » sont les 6 vidéos Facebook de la page « Commission permanente du 13 novembre 2026 ». Le site actuel ne dit pas quelle vidéo correspond à quelle intervention : il faut donner un titre à chacune dans le Lecteur vidéo.
- Agenda : les dates (7-8 décembre, 17-18 décembre, 8-9 février) sont celles affichées aujourd'hui sur l'accueil. Elles sont à tenir à jour.
- Territoires des élus : ils sont tirés de leurs biographies (commune ou département). À relire par chaque élu.
- Le compte X affiché sur le site actuel est encore `@Elus_ForceTerri` (ancien nom « La Force de nos Territoires »). À confirmer.
