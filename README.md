# PrixDeMesTravaux.fr (Capibat)

Plateforme de mise en relation client ↔ artisans du bâtiment avec **devis instantané** : le
client décrit ses pièces (dimensions, ouvertures, travaux souhaités) et reçoit immédiatement un
devis détaillé, calculé par un **moteur de chiffrage paramétrique** nourri par la base de prix
métiers Capibat. Le projet pré-chiffré est ensuite diffusé aux artisans qualifiés.

## Démarrage

```bash
npm install
npm run dev        # http://localhost:3000 — fonctionne sans configuration (mode démo)
npm test           # tests unitaires du moteur de chiffrage (vitest)
npm run build      # build de production
```

Sans variables d'environnement, l'application tourne en **mode démo** : base de prix locale
(`src/data/*.json`), parcours complet client → devis → diffusion → espace artisan via le
stockage navigateur. Pour activer Supabase : copier `.env.example` en `.env.local`, exécuter les
migrations `supabase/migrations/`, puis `npx tsx scripts/import-base-prix.ts`.

## Parcours de démonstration

1. `/` — landing page (CTA « Estimer mes travaux »)
2. `/estimation` — formulaire multi-étapes : projet, profil/TVA, pièces + dimensions +
   ouvertures, travaux par pièce (57 scénarios), photos/plans, coordonnées, estimation temps réel
3. `/devis` — devis au nom de la plateforme (export PDF via impression), document interne de
   validation (temps de pose, coût MO, points « manuel »), bouton « Diffuser aux artisans »
4. `/espace-artisan` — la demande diffusée apparaît ; « Accepter » la transforme en brouillon
5. `/espace-artisan/devis` — éditeur : lignes, quantités, prix, remise, envoi au nom de
   l'artisan (pied de page « Partenaire de PrixDeMesTravaux.fr »)
6. `/admin` — supervision base de prix (194 ouvrages, 57 scénarios), règles TVA, simulateur

## Architecture

```
src/
├── app/                  Routes (App Router) : landing, pages SEO, estimation, devis,
│   │                     connexion/inscription, espace-client, espace-artisan,
│   │                     espace-partenaire, admin, sitemap.ts, robots.ts
│   └── (seo)/[slug]/     Pages SEO statiques (/prix-*, /devis-*, /estimation-travaux)
├── calculateur/          MOTEUR DE CHIFFRAGE (fonctions pures, testées)
│   ├── metrage.ts        Surfaces sol/murs nets/plafond, périmètre, volume (§7.2)
│   ├── quantites.ts      Résolution donnees_calcul / unite_calcul_fourniture (RG-CALC-01)
│   ├── tva.ts            Table de décision TVA paramétrable (RG-TVA-01)
│   └── moteur.ts         Orchestration, type_forfait (RG-CALC-02), dédoublonnage
│                         « 1 par projet », devis + document interne (RG-CALC-03)
├── data/                 Base de prix exportée des Excel métiers (JSON versionné)
├── types/                Types TS + schémas Zod (contrat JSON du formulaire)
├── services/             Accès catalogue (JSON aujourd'hui, Supabase demain)
├── hooks/                use-estimation (état du parcours, estimation temps réel)
├── components/           UI (style shadcn), header/footer, wizard d'estimation
├── documents/            Devis plateforme + document interne (vues imprimables PDF)
├── seo/                  Config SEO, pages prix, JSON-LD (Organization, FAQ, Service)
├── agents/               Agents IA modulaires (orchestre, métrage, 6 métiers,
│                         validation ; SEO/Blog/Support/Admin en Phase 3)
├── lib/supabase/         Clients browser/server (mode démo si non configuré)
└── proxy.ts              Protection des espaces par rôle (convention Next 16)
supabase/migrations/      0001 schéma complet (40+ tables) · 0002 RLS
scripts/                  import-base-prix.ts (JSON → Supabase, versionné)
tests/                    62 tests : moteur plateforme (33), calculateur artisan (21),
                          pipeline d'agents + méthode de calcul (8)
```

## Pipeline d'agents de chiffrage

Le calcul des ouvrages est réalisé par les agents (`src/agents`) :

```
Agent Orchestre  → récolte dimensions / types de pièces / travaux souhaités,
                   sélectionne les pièces concernées, détermine TVA et mode
Agents métiers   → plomberie, électricité, peinture, plâtrerie/isolation,
                   revêtements, chaufferie, menuiserie, maçonnerie, toiture :
                   chacun sélectionne les OUVRAGES de son corps d'état
Agent Métreur    → structure les lignes, calcule (méthode ci-dessous),
                   PRÉSÉLECTIONNE types de surfaces et fourniture, édite le devis
Agent Validation → points « manuel », incohérences, document interne artisan
```

Le pipeline est déterministe : il produit exactement le même devis que le
moteur direct (testé), et chaque agent reste un module pur exposable via n8n.

## Méthode de calcul (référence)

- `unite_calcul` : unité affichée sur le devis · `prix_ht_unitaire` : prix
  unitaire de l'ouvrage · `donnees_calcul` : élément multiplicateur de la pose
  · `unite_calcul_fourniture` : élément multiplicateur de la fourniture.
- **Coût main-d'œuvre** = `cout_main_oeuvre × temps_pose × quantité` (interne).
- **« Temps estimé des travaux »** = `temps_pose × durée estimée × prix_ht_unitaire`.
- **« 5 par pièce »** = 5 unités minimum par pièce sélectionnée.
- **« sol et/ou murs »** = les deux surfaces par défaut, choix ajustable.
- **Types de surface référencés** : surface sol, surface murs, surface plafond,
  périmètre, volume — sélectionnables sur chaque ligne de l'éditeur artisan.
- `type_forfait` : « fourniture et pose » = indissociable (fourniture + pose
  toutes deux chiffrées) ; « fourniture et/ou pose » = au choix du client.
- `visibilite_fourniture` : fourniture (nom + photo) affichée au client sur le
  devis ; pilotable ligne par ligne dans l'éditeur artisan.
- Garde-fou import : les `temps_pose` aberrants (numéros de série de dates
  Excel) sont neutralisés et signalés (19 lignes dans la base v0).

## L'éditeur de devis artisan (logique v1 portée)

Chaque ligne conserve son contexte de calcul complet (pièces concernées, types
de surface, bases de calcul, fourniture, MO, temps) et reste recalculable :
pièces du devis gérables, sections titre/sous-titre avec sous-totaux, ajout
depuis la bibliothèque (présélection pièces + surfaces + fourniture + quantité),
« Définir vos travaux » par scénario, remise €/%, TVA par ligne agrégée par
taux, prix artisan = MO × temps (+ fourniture), enregistrement d'une ligne en
bibliothèque personnelle, envoi par e-mail, paramètres entreprise (logo, SIRET,
assurances) repris sur le document, mentions légales « plateforme de mise en
relation — le devis final est signé entre le client et l'artisan ».

## Module Devis / Facturation avancé

- **Ajustements de prix** : ligne à ligne, ou global (%, €, montant HT cible)
  avec répartition au prorata sur les lignes non verrouillées (cadenas par
  ligne). Réconciliation des arrondis par plus forts restes : la somme des
  lignes affichées vaut TOUJOURS exactement la cible, au centime
  (testé sur 1 000 répartitions aléatoires). Un vérificateur de cohérence
  HT / TVA / TTC est affiché en permanence dans l'éditeur.
- **Document interne adaptatif** : recalculé en direct à chaque modification
  des lignes (temps de pose, coût MO, durée, points à valider).
- **Historique complet** : chaque changement journalisé (date, utilisateur,
  champ, avant → après), frappes successives fusionnées.
- **Identité visuelle** : logo, slogan, couleurs, police dans les paramètres,
  appliqués automatiquement aux documents sur 3 modèles — Classique BTP,
  Moderne, Premium. Largeurs de colonnes calculées selon le contenu,
  rendu mobile en cartes, impression PDF propre.
- **GED artisan** (/espace-artisan/documents) : dépôt par glisser-déposer
  (devis, factures, avoirs, plans, photos, administratif — classement
  automatique par type), archivage automatique des documents générés
  (acceptation, envoi, e-mail), recherche plein champ + filtres type /
  statut / client / chantier / période.

## Estimation : sélection fine des ouvrages (parcours client)

- **Filtrage par type de pièce** : à l'étape Travaux, seuls les corps d'état et
  scénarios pertinents pour le type de pièce sont proposés (matrice Capibat,
  feuilles « Type de pièces » et « Ouvragestypes de pièces »).
- **Sélection par ouvrage** : un scénario regroupe plusieurs ouvrages ; le
  client coche ceux qu'il veut (présélection prédictive via la matrice). **Seuls
  les ouvrages cochés sont chiffrés** — `RoomInput.works` porte désormais
  `{ scenarioId, ouvrageIds, customFournitures }` (la forme héritée `string[]`
  reste acceptée par le moteur).
- **Ajout de pièce à tout moment** : bouton « Ajouter une pièce » présent dans
  le panneau latéral, à chaque étape.
- **Fourniture client** (`visibilite_fourniture`) : le client référence sa
  fourniture (désignation, fournisseur, référence, lien, prix HT). Le prix saisi
  **remplace** le tarif par défaut et le moteur applique une marge
  `FOURNITURE_CLIENT_MARGE` (+10 % HT).
- **Présentation du devis** : chapitre = métier, sous-chapitre = feuille
  (Travaux préparatoires / Ouvrages / Finitions) avec sous-totaux, précédé d'un
  **récapitulatif par corps d'état** (`quote.groupsByMetierPhase`).

## Architecture multi-agents (cœur de l'estimation)

Pipeline JSON → JSON, chaque agent à périmètre strict (`src/agents`).

```
Chef de chantier ─▶ Agents métiers (×6, parallèle) ─▶ Métreur ─▶ Devis
 (comprend,            (sélectionnent les ouvrages,     (quantifie)  (chiffre,
  questionne)           fichier métier ISOLÉ)                         vues client+artisan)
```

- **Chef de chantier** (`stages/chef-chantier.ts`) — analyse les descriptions
  libres, détecte les métiers (mots-clés + matrice pièce), repère manques et
  incohérences, pose **uniquement les questions utiles**. Aucun ouvrage.
  Entrée `ChefInput` → sortie `ChefOutput`.
- **Agents métiers** (`stages/trade-agent.ts`, factory) — un par métier. **Ne
  charge QUE son fichier** (`src/data/trades/<metier>.json`, ~20-42 ouvrages au
  lieu de 194) via `ctx.loadTrade`. Sélectionne préparatoires/ouvrages/
  finitions et **justifie** chaque choix. Refuse tout appel hors métier.
  `TradeAgentInput` → `TradeAgentOutput`.
- **Métreur** (`stages/metreur.ts`) — expert bâtiment : analyse → retient les
  lignes pertinentes → **demande des précisions** (via le chef) pour tout
  ambigu (n'invente rien) → quantifie. Filtre les **répétitions fonctionnelles**
  (travaux équivalents en double, garde le plus proche du marché) et **flague
  les prix hors marché** (`stages/market.ts` : médiane catalogue par
  métier/unité ; analyse marché live web/API à brancher). Réutilise le moteur
  déterministe. `MetreurInputContract` → `MetreurOutputContract`.
- **Devis** (`stages/devis.ts`) — groupe pièce/métier, TVA 20/10/5,5 %,
  HT/TVA/TTC, vue **client** (lisible) + vue **artisan** (Quote + doc interne),
  **alerte TVA** si le taux est incertain. → `DevisOutput`.

**Socle** (`agents/core`) : `registerAgent` (extensibilité), `runAgent`
(cache par empreinte d'entrée + journal `ai_agent_runs`), `loadTrade` (import
dynamique = un chunk par métier), `LLMClient` (heuristique par défaut,
**0 token** ; Claude branchable via `NEXT_PUBLIC_AI_ENABLED`, mêmes contrats).

### Stratégie de réduction des coûts IA
- jamais tous les fichiers métiers en même temps — `loadTrade(metier)` n'en
  charge qu'un (chunk dédié) ;
- cache par empreinte d'entrée (`runAgent`) → pas de recalcul à entrée égale ;
- **ré-exécution sélective** (`pipeline.ts`) : le client modifie la liste
  d'ouvrages → `estimate()` seul (Métreur+Devis) ; une description change →
  `proposeWorksForTrade(metier)` (1 agent) ; jamais toute la chaîne ;
- résultats intermédiaires persistés (tables `selected/measured/estimates` +
  `ai_agent_runs`) pour réutilisation.

### Ajouter un métier (ou un agent)
1. fichier données `src/data/trades/<metier>.json` (généré par l'export) ;
2. 1 ligne dans `agents/core/trade-loader.ts` (`importers`) ;
3. 1 ligne dans `trade-agent.ts` (`TRADE_LABELS`).
Aucun changement de schéma SQL (metier/agent = colonnes texte).

### Tables Supabase (migration 0003)
`room_work_descriptions`, `trade_works_library`, `selected_project_works`,
`measured_project_works`, `estimates`, `estimate_lines`, `ai_agent_runs`
(+ `projects`/`rooms` de 0001), RLS par propriétaire de projet.

## Matrice Capibat dans le moteur (`services/normes.ts`)

- **Coefficient de complexité par pièce** (feuille « Type de pièces ») appliqué
  au **prix de pose** et au coût MO/temps (pas à la géométrie ni aux
  fournitures). Ex. salle de bain ×1,3, cuisine ×1,1, chambre ×1.
- **Normes électriques** par type de pièce : prises min (relevé à 8 au-delà de
  28 m²), 16/20/32 A, RJ45, spots (1/1,5 m²), circuit dédié.
- **Normes chauffage** : puissance kW = volume × coefficient (élec/gaz) ; **VMC**
  obligatoire/recommandée. Le métreur **exige la VMC** en pièce humide (précision
  si absente) et expose les normes par pièce (`MetreurOutputContract.normes`),
  affichées dans le rapport (étape Rapport).
- Résolution tolérante des libellés (salle-de-bain-principale ↔ salle-de-bain).

## Le moteur de chiffrage (cœur du système)

Le moteur respecte **strictement** les colonnes des fichiers métiers :
`metier, categorie, designation, description, unite_calcul, prix_ht_unitaire, donnees_calcul,
temps_pose, cout_main_oeuvre, fournitures, prix_fourniture, unite_calcul_fourniture, type_forfait`.

- **Quantités** : la pose est quantifiée par `donnees_calcul`, la fourniture par
  `unite_calcul_fourniture` — bases possiblement différentes pour un même ouvrage.
  `1 par pièce` ×N pièces · `1 par projet` =1 · `surface murs/sol/plafond`, `périmètre` =
  somme sur les pièces concernées · `manuel` = hypothèse + **validation obligatoire**.
  Variantes réelles de la base gérées : `5 par pièce`, `surface sols /4`, `marche`,
  `temps estimé des travaux`, `surface murs et/ou plafonds`…
- **type_forfait** : `fourniture et pose` → ligne écartée si demande en pose seule ;
  `fourniture et/ou pose` → s'adapte (pose seule ⇒ fourniture à la charge du client).
- **TVA** : table de décision priorisée — 10 % rénovation particulier >2 ans, 5,5 %
  énergétique (option), 20 % neuf/extension/entreprise/collectivité. Taux et règle
  déclenchée historisés sur le devis ; agrégation par taux, ligne par ligne.
- **Séparation des documents** : le devis client n'affiche jamais coût MO, coût par salarié ni
  marge. Le document interne (artisan/validation) contient bases de calcul, temps de pose,
  coût MO, durée par équipe, points à valider, incohérences de métrage.
- **Traçabilité & déterminisme** : chaque ligne référence ouvrage, scénario, base de calcul et
  version de base de prix ; mêmes entrées + même version ⇒ même devis (testé).

Normalisation à l'import (`_tools/export-data.js` → `src/data/`) : les valeurs brutes des
colonnes sont **conservées** (`raw`) à côté de la forme normalisée ; toute valeur ambiguë ou
inconnue bascule en `manuel` avec avertissement plutôt que d'inventer une règle.

## Base de données (Supabase)

- `0001_schema.sql` : profils/rôles (client, artisan, partenaire, admin), artisans
  (SIRET, assurances, zones, paramètres documents), partenaires (droits, commission),
  base de prix versionnée (ouvrages, scénarios, types de pièces, coefficients, vat_rules),
  projets/pièces/travaux/pièces jointes, devis + lignes (+ colonnes internes), documents de
  validation, demandes/réponses/sélections (≤3), ERP artisan (articles, devis, factures,
  achats, contacts, agenda), abonnements, commissions, blog/SEO, audit.
- `0002_rls.sql` : client → ses projets ; artisan → son ERP privé + demandes reçues ;
  partenaire → son portefeuille ; admin → tout. **Coordonnées client masquées avant
  sélection** (vue `request_contacts`) ; **données internes jamais exposées au client**
  (vue `quote_lines_client`).

## Plan de développement

### Phase 1 — MVP (ce dépôt, fonctionnel en mode démo)
- ✅ Landing page + pages SEO (/prix-*, /devis-*) + sitemap/robots/JSON-LD
- ✅ Moteur de métrage + import base prix + moteur de chiffrage testé (33 tests)
- ✅ Formulaire client multi-étapes + estimation temps réel + devis PDF plateforme
- ✅ Document interne de validation
- ✅ Espace artisan simple : demandes, acceptation, brouillon devis modifiable, envoi à son nom
- ✅ Auth + rôles (Supabase, scaffolding) + schéma + RLS
- 🔜 Brancher la persistance Supabase sur les services (catalogue, projets, demandes)

### Phase 2 — ERP & partenaires
- ERP artisan complet : bibliothèque d'articles, factures (acompte/situation/avoir),
  clients/fournisseurs, achats · documents personnalisables (logo, couleurs, cachet, signature)
- Agenda chantier (durées issues des temps de pose) · upload fichiers (Storage + EXIF)
- Espace partenaire complet (portefeuille, droits par profil) · admin avancé
  (vérification artisans, matching supervisé, import Excel en ligne)

### Phase 3 — Agents IA & monétisation
- Agents LLM : SEO, Blog, Support, Admin (interfaces prêtes dans src/agents)
- Blog géré en base + génération automatisée · pages villes
- Paiement, abonnements artisans, commissions sur chantier signé
- Connecteurs : comptabilité, OCR facturettes, signature électronique, n8n

## Données sources

`src/data/` est généré depuis les fichiers Excel du dossier parent par
`_tools/export-data.js` : 194 ouvrages (6 métiers), 57 scénarios travaux (302 lignes),
24 types de pièces (coefficients, matrice métiers), normes électriques et chauffage par
type de pièce. Relancer l'export après mise à jour des Excel :
`node ../_tools/export-data.js ./src/data`.
