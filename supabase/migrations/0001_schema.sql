-- ============================================================================
-- PrixDeMesTravaux.fr (Capibat) — Schéma PostgreSQL / Supabase
-- Migration 0001 : tables principales
--
-- Conventions :
--  - uuid PK par défaut (gen_random_uuid)
--  - timestamps created_at / updated_at
--  - enums PostgreSQL pour les référentiels fermés
--  - les colonnes de la base de prix reprennent STRICTEMENT la nomenclature
--    des fichiers métiers : donnees_calcul, unite_calcul_fourniture,
--    type_forfait, temps_pose, cout_main_oeuvre, prix_fourniture…
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- Référentiels / enums
-- ----------------------------------------------------------------------------

create type user_role as enum ('client', 'artisan', 'partenaire', 'admin');
create type work_nature as enum ('renovation', 'construction', 'extension');
create type client_profile as enum ('particulier', 'entreprise', 'collectivite');
create type supply_mode as enum ('fourniture_pose', 'pose_seule');
create type type_forfait as enum ('fourniture_et_pose', 'fourniture_et_ou_pose');
create type quote_status as enum ('brouillon', 'genere', 'valide', 'envoye', 'accepte', 'refuse', 'expire');
create type request_status as enum ('brouillon', 'diffusee', 'en_reponse', 'cloturee', 'annulee');
create type artisan_response_status as enum ('recue', 'consultee', 'acceptee', 'contre_proposition', 'refusee');
create type verification_status as enum ('en_attente', 'verifie', 'suspendu');
create type partner_type as enum ('agence_immobiliere', 'architecte', 'syndic', 'maitre_oeuvre', 'courtier', 'autre');
create type subscription_status as enum ('essai', 'actif', 'suspendu', 'resilie');
create type event_status as enum ('planifie', 'en_cours', 'termine');
create type attachment_kind as enum ('photo', 'plan', 'document');

-- ----------------------------------------------------------------------------
-- Utilisateurs & profils (auth.users géré par Supabase Auth)
-- ----------------------------------------------------------------------------

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role user_role not null default 'client',
  email text not null,
  first_name text,
  last_name text,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table clients (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  client_profile client_profile not null default 'particulier',
  company_name text,
  billing_address jsonb,
  created_at timestamptz not null default now()
);

create table trades (
  id text primary key,              -- slug : plomberie, electricite…
  label text not null,
  active boolean not null default true
);

create table artisans (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  company_name text not null,
  siret text,
  address jsonb,
  phone text,
  email text,
  intervention_zone jsonb,          -- départements / rayon / codes postaux
  verification verification_status not null default 'en_attente',
  capacity_note text,
  rating numeric(3,2),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table artisan_trades (
  artisan_id uuid not null references artisans(id) on delete cascade,
  trade_id text not null references trades(id),
  primary key (artisan_id, trade_id)
);

create table artisan_settings (
  artisan_id uuid primary key references artisans(id) on delete cascade,
  logo_url text,
  doc_colors jsonb,                 -- couleurs documents
  stamp_url text,                   -- cachet
  signature_url text,
  message_templates jsonb,
  general_conditions text,
  iban text,
  bic text,
  show_duration_on_quote boolean not null default false
);

create table insurances (
  id uuid primary key default gen_random_uuid(),
  artisan_id uuid not null references artisans(id) on delete cascade,
  kind text not null,               -- decennale | rc_pro
  insurer text,
  policy_number text,
  valid_until date,
  document_url text,
  verified boolean not null default false
);

create table partners (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  partner_type partner_type not null default 'autre',
  company_name text not null,
  siret text,
  sector jsonb,                     -- secteur géographique
  rights jsonb,                     -- droits configurables (diffusion, déblocage…)
  commission_rate numeric(5,4),
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- Base de prix : ouvrages, scénarios, articles
-- ----------------------------------------------------------------------------

create table price_base_versions (
  id text primary key,              -- ex : capibat-v0-2026-06
  imported_at timestamptz not null default now(),
  source_files jsonb,
  notes text
);

create table ouvrages (
  id text primary key,              -- slug stable issu de l'import
  version_id text not null references price_base_versions(id),
  phase text,                       -- Travaux préparatoires | Ouvrages | Finitions
  metier text not null references trades(id),
  categorie text,
  designation text not null,
  description text,
  unite_calcul text not null,       -- u, m2, ml, fft, fft_j, ens, marche, m3
  prix_unitaire_ht numeric(12,2),
  donnees_calcul jsonb not null,    -- { base, multiplier, manual, raw }
  temps_pose numeric(8,2),          -- heures par unité (interne)
  cout_main_oeuvre numeric(8,2),    -- €/h (interne — jamais devis client)
  fourniture_label text,
  fourniture_url text,
  prix_fourniture_unitaire numeric(12,2),
  unite_calcul_fourniture jsonb not null,
  type_forfait type_forfait not null,
  visibilite_fourniture boolean not null default false,
  photo_produit text,
  warnings jsonb not null default '[]',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table scenarios (
  id text primary key,              -- slug du scénario
  version_id text not null references price_base_versions(id),
  name text not null,
  metiers jsonb not null default '[]',
  active boolean not null default true
);

create table scenario_items (
  id uuid primary key default gen_random_uuid(),
  scenario_id text not null references scenarios(id) on delete cascade,
  ouvrage_id text references ouvrages(id),
  -- copie des colonnes de calcul au moment de l'import (traçabilité versionnée)
  payload jsonb not null,
  position int not null default 0
);

create table room_types (
  id text primary key,
  label text not null,
  unite text,
  coefficient numeric(6,3) not null default 1,
  categorie text,
  atmosphere text,                  -- humide | seche
  remarques text,
  metiers jsonb not null default '{}',
  active boolean not null default true
);

-- Coefficients paramétrables (gamme, finition, région) — CDC §7.1 étape 7
create table coefficients (
  id uuid primary key default gen_random_uuid(),
  kind text not null,               -- gamme | finition | region
  key text not null,
  label text,
  value numeric(8,4) not null default 1,
  active boolean not null default true
);

-- Moteur TVA : table de décision externalisée (RG-TVA-01)
create table vat_rules (
  id text primary key,
  profile text not null,            -- particulier | entreprise | collectivite | *
  nature text not null,             -- renovation | construction | extension | *
  condition text,                   -- dwelling_over_2_years | energy_improvement
  rate numeric(5,4) not null,
  label text not null,
  priority int not null default 100,
  active boolean not null default true
);

-- ----------------------------------------------------------------------------
-- Projets, pièces, demandes
-- ----------------------------------------------------------------------------

create table projects (
  id uuid primary key default gen_random_uuid(),
  owner_profile_id uuid not null references profiles(id),
  partner_id uuid references partners(id),       -- projet créé par un partenaire (RG-PART-01)
  is_private_artisan boolean not null default false, -- estimation privée artisan : hors diffusion/commission
  name text not null,
  work_nature work_nature not null,
  client_profile client_profile not null,
  supply_install supply_mode not null,
  dwelling_over_2_years boolean,
  energy_improvement boolean,
  billing_address jsonb,
  site_address jsonb,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table rooms (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  room_type_id text references room_types(id),
  name text not null,
  length_m numeric(8,3) not null,
  width_m numeric(8,3) not null,
  height_m numeric(8,3) not null,
  openings jsonb not null default '[]',
  current_state text,
  description text,
  metrics jsonb,                    -- grandeurs calculées (cache)
  position int not null default 0
);

-- Travaux sélectionnés (scénarios) et pièces concernées
create table project_works (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  scenario_id text not null references scenarios(id)
);

create table project_work_rooms (
  project_work_id uuid not null references project_works(id) on delete cascade,
  room_id uuid not null references rooms(id) on delete cascade,
  primary key (project_work_id, room_id)
);

create table attachments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  kind attachment_kind not null,
  storage_path text not null,       -- bucket privé Supabase Storage
  file_name text not null,
  uploaded_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- Devis & document interne
-- ----------------------------------------------------------------------------

create table quotes (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  project_id uuid not null references projects(id) on delete cascade,
  issuer text not null default 'platform',  -- platform | artisan
  artisan_id uuid references artisans(id),  -- si devis artisan
  parent_quote_id uuid references quotes(id), -- brouillon artisan issu du devis plateforme
  status quote_status not null default 'genere',
  validity_days int not null default 30,
  vat_rate numeric(5,4) not null,
  vat_rule_id text,                 -- règle TVA déclenchée (audit RG-TVA-01)
  totals jsonb not null,            -- { totalHt, vatByRate[], totalVat, totalTtc }
  price_base_version text references price_base_versions(id),
  show_duration boolean not null default false,
  warnings jsonb not null default '[]',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table quote_lines (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references quotes(id) on delete cascade,
  ouvrage_id text references ouvrages(id),
  scenario_id text references scenarios(id),
  metier text,
  phase text,
  room_ids jsonb not null default '[]',
  designation text not null,
  description text,
  kind text not null default 'pose',        -- pose | fourniture | pose_et_fourniture
  quantity numeric(12,3) not null,
  unit text not null,
  unit_price_ht numeric(12,2) not null,
  total_ht numeric(12,2) not null,
  vat_rate numeric(5,4) not null,
  pose_ht numeric(12,2) not null default 0,
  fourniture_ht numeric(12,2) not null default 0,
  calc_basis jsonb,                 -- traçabilité : bases pose + fourniture (§7.7)
  needs_manual_validation boolean not null default false,
  manual_reasons jsonb not null default '[]',
  -- données internes (RG-CALC-03) : protégées par RLS, jamais exposées client
  internal_temps_pose numeric(10,2) not null default 0,
  internal_cout_mo numeric(12,2) not null default 0,
  position int not null default 0
);

create table validation_docs (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references quotes(id) on delete cascade,
  payload jsonb not null,           -- ValidationDoc complet
  validated_by uuid references profiles(id),
  validated_at timestamptz,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- Diffusion, matching, sélection
-- ----------------------------------------------------------------------------

create table requests (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  quote_id uuid references quotes(id),
  status request_status not null default 'brouillon',
  diffused_at timestamptz,
  created_at timestamptz not null default now()
);

-- Réponses artisans à une demande
create table request_quotes (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references requests(id) on delete cascade,
  artisan_id uuid not null references artisans(id),
  status artisan_response_status not null default 'recue',
  artisan_quote_id uuid references quotes(id),   -- devis modifié au nom de l'artisan
  message text,
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  unique (request_id, artisan_id)
);

-- Sélection (≤ 3) : débloque mutuellement les coordonnées
create table selections (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references requests(id) on delete cascade,
  artisan_id uuid not null references artisans(id),
  selected_at timestamptz not null default now(),
  unique (request_id, artisan_id)
);

create table messages (
  id uuid primary key default gen_random_uuid(),
  request_id uuid references requests(id) on delete cascade,
  sender_profile_id uuid not null references profiles(id),
  body text not null,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- ERP artisan : bibliothèque, devis/factures propres, contacts, achats, agenda
-- ----------------------------------------------------------------------------

create table erp_items (
  id uuid primary key default gen_random_uuid(),
  artisan_id uuid not null references artisans(id) on delete cascade,
  libelle text not null,
  description text,
  metier text references trades(id),
  unite text not null default 'u',
  prix_vente_ht numeric(12,2) not null default 0,
  cout_achat numeric(12,2),
  marge numeric(8,4),
  donnees_calcul jsonb,             -- même logique que la base plateforme
  unite_calcul_fourniture jsonb,
  type_forfait type_forfait not null default 'fourniture_et_ou_pose',
  temps_pose numeric(8,2),
  cout_main_oeuvre numeric(8,2),
  tva numeric(5,4),
  actif boolean not null default true,
  created_at timestamptz not null default now()
);

create table erp_contacts (
  id uuid primary key default gen_random_uuid(),
  artisan_id uuid not null references artisans(id) on delete cascade,
  kind text not null default 'client',  -- client | fournisseur
  name text not null,
  email text,
  phone text,
  address jsonb,
  notes text
);

create table erp_quotes (
  id uuid primary key default gen_random_uuid(),
  artisan_id uuid not null references artisans(id) on delete cascade,
  contact_id uuid references erp_contacts(id),
  request_quote_id uuid references request_quotes(id), -- si issu d'une demande plateforme
  number text not null,
  status quote_status not null default 'brouillon',
  sections jsonb not null default '[]',
  discount numeric(12,2) not null default 0,
  deposit_pct numeric(5,2),
  conditions text,
  totals jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table erp_quote_lines (
  id uuid primary key default gen_random_uuid(),
  erp_quote_id uuid not null references erp_quotes(id) on delete cascade,
  erp_item_id uuid references erp_items(id),
  section text,
  designation text not null,
  description text,
  quantity numeric(12,3) not null default 1,
  unit text not null default 'u',
  unit_price_ht numeric(12,2) not null default 0,
  vat_rate numeric(5,4) not null default 0.2,
  discount_pct numeric(5,2) not null default 0,
  position int not null default 0
);

create table erp_invoices (
  id uuid primary key default gen_random_uuid(),
  artisan_id uuid not null references artisans(id) on delete cascade,
  erp_quote_id uuid references erp_quotes(id),
  kind text not null default 'facture', -- facture | acompte | situation | avoir
  number text not null,
  status text not null default 'brouillon',
  lines jsonb not null default '[]',
  totals jsonb,
  due_date date,
  created_at timestamptz not null default now()
);

create table erp_purchases (
  id uuid primary key default gen_random_uuid(),
  artisan_id uuid not null references artisans(id) on delete cascade,
  supplier_contact_id uuid references erp_contacts(id),
  label text not null,
  amount_ht numeric(12,2),
  vat numeric(12,2),
  document_url text,                -- scan de facture (OCR plus tard)
  purchased_at date,
  created_at timestamptz not null default now()
);

create table site_plans (
  id uuid primary key default gen_random_uuid(),
  artisan_id uuid not null references artisans(id) on delete cascade,
  project_id uuid references projects(id),
  name text not null,
  start_date date,
  end_date date,
  estimated_days numeric(8,2),      -- issu du calcul temps de pose
  status event_status not null default 'planifie',
  created_at timestamptz not null default now()
);

create table calendar_events (
  id uuid primary key default gen_random_uuid(),
  artisan_id uuid not null references artisans(id) on delete cascade,
  site_plan_id uuid references site_plans(id) on delete cascade,
  kind text not null default 'tache',  -- chantier | rdv | jalon | tache
  title text not null,
  starts_at timestamptz not null,
  ends_at timestamptz,
  assignees jsonb not null default '[]',
  status event_status not null default 'planifie'
);

create table document_sends (
  id uuid primary key default gen_random_uuid(),
  sender_profile_id uuid not null references profiles(id),
  document_kind text not null,      -- devis | facture | rapport
  document_id uuid not null,
  recipient_email text,
  sent_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- Modèle économique : abonnements, commissions
-- ----------------------------------------------------------------------------

create table subscriptions (
  id uuid primary key default gen_random_uuid(),
  artisan_id uuid not null references artisans(id) on delete cascade,
  plan text not null default 'decouverte',  -- decouverte | standard | premium
  status subscription_status not null default 'essai',
  started_at timestamptz not null default now(),
  ends_at timestamptz,
  meta jsonb
);

create table commissions (
  id uuid primary key default gen_random_uuid(),
  request_quote_id uuid references request_quotes(id),
  artisan_id uuid not null references artisans(id),
  partner_id uuid references partners(id),  -- commission d'apport éventuelle
  base_amount numeric(12,2) not null,
  rate numeric(5,4) not null,
  amount numeric(12,2) not null,
  status text not null default 'a_facturer', -- a_facturer | facturee | payee
  created_at timestamptz not null default now()
);

create table platform_invoices (
  id uuid primary key default gen_random_uuid(),
  artisan_id uuid references artisans(id),
  partner_id uuid references partners(id),
  number text not null unique,
  lines jsonb not null default '[]',
  totals jsonb,
  status text not null default 'brouillon',
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- Contenu : blog & SEO
-- ----------------------------------------------------------------------------

create table blog_posts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  excerpt text,
  body_md text,
  meta_title text,
  meta_description text,
  status text not null default 'brouillon', -- brouillon | publie
  author_profile_id uuid references profiles(id),
  generated_by_agent boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table seo_pages (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  payload jsonb not null,           -- structure SeoPage (title, faq, priceRanges…)
  status text not null default 'publie',
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- Audit
-- ----------------------------------------------------------------------------

create table audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_profile_id uuid references profiles(id),
  action text not null,
  entity text not null,
  entity_id text,
  payload jsonb,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- Index
-- ----------------------------------------------------------------------------

create index idx_projects_owner on projects(owner_profile_id);
create index idx_projects_partner on projects(partner_id);
create index idx_rooms_project on rooms(project_id);
create index idx_quotes_project on quotes(project_id);
create index idx_quote_lines_quote on quote_lines(quote_id);
create index idx_requests_project on requests(project_id);
create index idx_request_quotes_artisan on request_quotes(artisan_id);
create index idx_request_quotes_request on request_quotes(request_id);
create index idx_ouvrages_metier on ouvrages(metier);
create index idx_scenario_items_scenario on scenario_items(scenario_id);
create index idx_erp_quotes_artisan on erp_quotes(artisan_id);
create index idx_calendar_artisan on calendar_events(artisan_id);
create index idx_audit_entity on audit_logs(entity, entity_id);

-- ----------------------------------------------------------------------------
-- Seed minimal des référentiels
-- ----------------------------------------------------------------------------

insert into trades (id, label) values
  ('plomberie', 'Plomberie'),
  ('electricite', 'Électricité'),
  ('peinture', 'Peinture'),
  ('platrerie_isolation', 'Plâtrerie / Isolation'),
  ('revetement_sols_murs', 'Revêtement des sols et murs'),
  ('chaufferie_aeration', 'Chaufferie / Aération'),
  ('menuiserie', 'Menuiserie'),
  ('maconnerie', 'Maçonnerie'),
  ('toiture', 'Toiture');

insert into vat_rules (id, profile, nature, condition, rate, label, priority) values
  ('tva-055-energie', 'particulier', 'renovation', 'energy_improvement', 0.055,
   'TVA 5,5 % — travaux d''amélioration énergétique éligibles (logement > 2 ans)', 10),
  ('tva-10-renovation', 'particulier', 'renovation', 'dwelling_over_2_years', 0.10,
   'TVA 10 % — rénovation d''un logement achevé depuis plus de 2 ans (particulier)', 20),
  ('tva-20-renovation-recent', 'particulier', 'renovation', null, 0.20,
   'TVA 20 % — rénovation d''un logement de moins de 2 ans', 30),
  ('tva-20-construction', '*', 'construction', null, 0.20, 'TVA 20 % — construction neuve', 40),
  ('tva-20-extension', '*', 'extension', null, 0.20, 'TVA 20 % — extension', 40),
  ('tva-20-defaut', '*', '*', null, 0.20, 'TVA 20 % — taux normal', 100);
