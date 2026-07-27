-- ============================================================================
-- Migration 0003 — Architecture multi-agents (estimation autonome)
--
-- Réutilise projects / rooms (0001). Ajoute les tables propres au pipeline
-- d'agents : descriptions libres, bibliothèque publique, sélections,
-- métré, estimations, lignes, et journal des runs d'agents.
--
-- Conçu pour l'EXTENSIBILITÉ : ajouter un métier ou un agent n'impose aucune
-- modification de schéma (metier et agent sont des colonnes texte libres).
-- ============================================================================

-- Descriptions libres de travaux par pièce (saisie client, étape 3).
create table room_work_descriptions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  room_id uuid not null references rooms(id) on delete cascade,
  description text,
  current_state text,
  /** Réponses aux questions du chef de chantier. */
  answers jsonb not null default '{}',
  updated_at timestamptz not null default now()
);

-- Bibliothèque PUBLIQUE des ouvrages (dénormalisée, tous métiers) — recherche
-- et ajout manuel en estimation publique. Alimentée depuis ouvrages (0001).
create table trade_works_library (
  id text primary key,                 -- = ouvrages.id
  metier text not null,
  phase text,                          -- Travaux préparatoires | Ouvrages | Finitions
  categorie text,
  designation text not null,
  description_simple text,
  unite text,
  prix_indicatif_ht numeric(12,2),
  -- index de recherche plein texte
  search tsvector generated always as (
    to_tsvector('french', coalesce(designation,'') || ' ' || coalesce(categorie,'') || ' ' || coalesce(metier,''))
  ) stored
);
create index idx_twl_search on trade_works_library using gin(search);
create index idx_twl_metier on trade_works_library(metier);

-- Ouvrages retenus pour un projet (sortie agents métiers + ajouts/retraits client).
create table selected_project_works (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  room_id uuid not null references rooms(id) on delete cascade,
  ouvrage_id text not null,            -- réf bibliothèque/ouvrages
  metier text not null,
  /** auto = proposé par l'agent métier ; manual = ajouté par le client. */
  source text not null default 'auto',
  recommended boolean not null default true,
  justification text,
  /** Fourniture personnalisée client (visibilite_fourniture). */
  custom_fourniture jsonb,
  created_at timestamptz not null default now()
);
create index idx_spw_project on selected_project_works(project_id);

-- Métré : quantités calculées par l'agent métreur (résultat intermédiaire mis en cache).
create table measured_project_works (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  ouvrage_id text not null,
  metier text not null,
  phase text,
  designation text not null,
  room_ids jsonb not null default '[]',
  quantity numeric(12,3) not null,
  unit text not null,
  methode text,
  needs_manual_validation boolean not null default false,
  created_at timestamptz not null default now()
);
create index idx_mpw_project on measured_project_works(project_id);

-- Estimations générées par l'agent devis (en-tête).
create table estimates (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  number text not null,
  total_ht numeric(12,2) not null default 0,
  total_vat numeric(12,2) not null default 0,
  total_ttc numeric(12,2) not null default 0,
  vat_by_rate jsonb not null default '[]',
  tva_alert text,
  /** Vue artisan complète (Quote + doc interne). */
  artisan_payload jsonb,
  price_base_version text,
  created_at timestamptz not null default now()
);
create index idx_estimates_project on estimates(project_id);

-- Lignes de l'estimation (vue client : pièce, métier, ouvrage, qté, unité, montant).
create table estimate_lines (
  id uuid primary key default gen_random_uuid(),
  estimate_id uuid not null references estimates(id) on delete cascade,
  room_label text,
  metier text not null,
  phase text,
  designation text not null,
  quantity numeric(12,3) not null,
  unit text not null,
  unit_price_ht numeric(12,2) not null,
  total_ht numeric(12,2) not null,
  vat_rate numeric(5,4) not null,
  position int not null default 0
);
create index idx_estimate_lines_estimate on estimate_lines(estimate_id);

-- Journal des runs d'agents (observabilité + cache + coût IA).
create table ai_agent_runs (
  id uuid primary key default gen_random_uuid(),
  run_id text not null,
  project_id uuid references projects(id) on delete cascade,
  agent text not null,
  version text not null,
  input_hash text not null,
  status text not null,                -- ok | cached | error
  ms numeric(10,2) not null default 0,
  tokens int not null default 0,
  error text,
  created_at timestamptz not null default now()
);
create index idx_agent_runs_project on ai_agent_runs(project_id);
create index idx_agent_runs_cache on ai_agent_runs(agent, input_hash);

-- ----------------------------------------------------------------------------
-- RLS : le propriétaire du projet (ou l'admin) accède à ses données ;
-- la bibliothèque publique est en lecture libre.
-- ----------------------------------------------------------------------------

alter table room_work_descriptions enable row level security;
alter table selected_project_works enable row level security;
alter table measured_project_works enable row level security;
alter table estimates enable row level security;
alter table estimate_lines enable row level security;
alter table ai_agent_runs enable row level security;
alter table trade_works_library enable row level security;

create policy "twl: lecture publique" on trade_works_library for select using (true);
create policy "twl: écriture admin" on trade_works_library for all using (is_admin());

-- Helper : le projet appartient à l'utilisateur courant (ou admin / partenaire).
create or replace function owns_project(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from projects p
    where p.id = pid
      and (p.owner_profile_id = auth.uid() or p.partner_id = my_partner_id() or is_admin())
  )
$$;

create policy "rwd: via projet" on room_work_descriptions for all using (owns_project(project_id));
create policy "spw: via projet" on selected_project_works for all using (owns_project(project_id));
create policy "mpw: via projet" on measured_project_works for all using (owns_project(project_id));
create policy "estimates: via projet" on estimates for all using (owns_project(project_id));
create policy "estimate_lines: via estimation" on estimate_lines for all using (
  exists (select 1 from estimates e where e.id = estimate_id and owns_project(e.project_id))
);
create policy "agent_runs: via projet" on ai_agent_runs for select using (project_id is null or owns_project(project_id));
create policy "agent_runs: insertion authentifiée" on ai_agent_runs for insert with check (auth.uid() is not null);
