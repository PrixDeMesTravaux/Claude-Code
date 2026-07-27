-- ============================================================================
-- Migration 0002 : Row Level Security
--
-- Règles (CDC §2.5, §11) :
--  - le client voit ses projets, pièces, devis et demandes
--  - l'artisan voit ses projets privés + les demandes qui lui sont diffusées
--  - le partenaire voit les projets de son portefeuille
--  - l'admin voit tout
--  - les coordonnées client sont cachées avant sélection (vue dédiée)
--  - les données internes (cout MO, temps de pose) ne sont jamais lisibles
--    par le client (vue quote_lines_client)
-- ============================================================================

-- Helpers ---------------------------------------------------------------------

create or replace function auth_role() returns user_role
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid()
$$;

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin')
$$;

create or replace function my_artisan_id() returns uuid
language sql stable security definer set search_path = public as $$
  select a.id from artisans a where a.profile_id = auth.uid()
$$;

create or replace function my_partner_id() returns uuid
language sql stable security definer set search_path = public as $$
  select p.id from partners p where p.profile_id = auth.uid()
$$;

-- L'artisan a-t-il accès à ce projet via une demande diffusée ?
create or replace function artisan_can_see_project(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from request_quotes rq
    join requests r on r.id = rq.request_id
    where r.project_id = pid and rq.artisan_id = my_artisan_id()
  )
$$;

-- Profils ----------------------------------------------------------------------

alter table profiles enable row level security;

create policy "profiles: lecture de son profil" on profiles
  for select using (id = auth.uid() or is_admin());
create policy "profiles: mise à jour de son profil" on profiles
  for update using (id = auth.uid() or is_admin());
create policy "profiles: création à l'inscription" on profiles
  for insert with check (id = auth.uid());

-- Référentiels publics (lecture seule, écriture admin) ---------------------------

alter table trades enable row level security;
alter table room_types enable row level security;
alter table vat_rules enable row level security;
alter table coefficients enable row level security;
alter table ouvrages enable row level security;
alter table scenarios enable row level security;
alter table scenario_items enable row level security;
alter table price_base_versions enable row level security;
alter table seo_pages enable row level security;
alter table blog_posts enable row level security;

create policy "referentiels: lecture publique trades" on trades for select using (true);
create policy "referentiels: lecture publique room_types" on room_types for select using (true);
create policy "referentiels: lecture publique vat_rules" on vat_rules for select using (true);
create policy "referentiels: lecture publique coefficients" on coefficients for select using (true);
create policy "referentiels: lecture publique ouvrages" on ouvrages for select using (true);
create policy "referentiels: lecture publique scenarios" on scenarios for select using (true);
create policy "referentiels: lecture publique scenario_items" on scenario_items for select using (true);
create policy "referentiels: lecture publique versions" on price_base_versions for select using (true);
create policy "seo: lecture publique" on seo_pages for select using (status = 'publie' or is_admin());
create policy "blog: lecture publiée" on blog_posts for select using (status = 'publie' or is_admin());

create policy "referentiels: écriture admin trades" on trades for all using (is_admin());
create policy "referentiels: écriture admin room_types" on room_types for all using (is_admin());
create policy "referentiels: écriture admin vat_rules" on vat_rules for all using (is_admin());
create policy "referentiels: écriture admin coefficients" on coefficients for all using (is_admin());
create policy "referentiels: écriture admin ouvrages" on ouvrages for all using (is_admin());
create policy "referentiels: écriture admin scenarios" on scenarios for all using (is_admin());
create policy "referentiels: écriture admin scenario_items" on scenario_items for all using (is_admin());
create policy "referentiels: écriture admin versions" on price_base_versions for all using (is_admin());
create policy "seo: écriture admin" on seo_pages for all using (is_admin());
create policy "blog: écriture admin" on blog_posts for all using (is_admin());

-- Acteurs -----------------------------------------------------------------------

alter table clients enable row level security;
alter table artisans enable row level security;
alter table artisan_trades enable row level security;
alter table artisan_settings enable row level security;
alter table insurances enable row level security;
alter table partners enable row level security;

create policy "clients: accès à sa fiche" on clients
  for all using (profile_id = auth.uid() or is_admin());

create policy "artisans: accès à sa fiche" on artisans
  for all using (profile_id = auth.uid() or is_admin());
-- Fiche artisan publique limitée : exposer via une vue (artisans_public) si besoin.

create policy "artisan_trades: gestion par l'artisan" on artisan_trades
  for all using (
    artisan_id = my_artisan_id() or is_admin()
  );

create policy "artisan_settings: gestion par l'artisan" on artisan_settings
  for all using (artisan_id = my_artisan_id() or is_admin());

create policy "insurances: gestion par l'artisan" on insurances
  for all using (artisan_id = my_artisan_id() or is_admin());

create policy "partners: accès à sa fiche" on partners
  for all using (profile_id = auth.uid() or is_admin());

-- Projets, pièces, PJ -------------------------------------------------------------

alter table projects enable row level security;
alter table rooms enable row level security;
alter table project_works enable row level security;
alter table project_work_rooms enable row level security;
alter table attachments enable row level security;

create policy "projects: propriétaire" on projects
  for all using (
    owner_profile_id = auth.uid()
    or partner_id = my_partner_id()
    or is_admin()
  );
create policy "projects: artisan via demande" on projects
  for select using (artisan_can_see_project(id));

create policy "rooms: via projet" on rooms
  for all using (
    exists (
      select 1 from projects p
      where p.id = project_id
        and (p.owner_profile_id = auth.uid() or p.partner_id = my_partner_id() or is_admin())
    )
  );
create policy "rooms: artisan via demande" on rooms
  for select using (artisan_can_see_project(project_id));

create policy "project_works: via projet" on project_works
  for all using (
    exists (
      select 1 from projects p
      where p.id = project_id
        and (p.owner_profile_id = auth.uid() or p.partner_id = my_partner_id() or is_admin())
    )
  );
create policy "project_works: artisan via demande" on project_works
  for select using (artisan_can_see_project(project_id));

create policy "project_work_rooms: via project_works" on project_work_rooms
  for all using (
    exists (select 1 from project_works pw where pw.id = project_work_id)
  );

create policy "attachments: via projet" on attachments
  for all using (
    exists (
      select 1 from projects p
      where p.id = project_id
        and (p.owner_profile_id = auth.uid() or p.partner_id = my_partner_id() or is_admin())
    )
  );
create policy "attachments: artisan via demande" on attachments
  for select using (artisan_can_see_project(project_id));

-- Devis ----------------------------------------------------------------------------

alter table quotes enable row level security;
alter table quote_lines enable row level security;
alter table validation_docs enable row level security;

create policy "quotes: propriétaire du projet" on quotes
  for all using (
    exists (
      select 1 from projects p
      where p.id = project_id
        and (p.owner_profile_id = auth.uid() or p.partner_id = my_partner_id() or is_admin())
    )
  );
create policy "quotes: artisan via demande ou émetteur" on quotes
  for select using (artisan_id = my_artisan_id() or artisan_can_see_project(project_id));

create policy "quote_lines: via devis" on quote_lines
  for all using (
    exists (select 1 from quotes q where q.id = quote_id)
  );
-- NOTE RG-CALC-03 : les colonnes internal_temps_pose / internal_cout_mo ne
-- doivent JAMAIS être exposées au client. Les clients lisent via la vue
-- quote_lines_client (ci-dessous) ; l'API applicative n'interroge la table
-- brute que pour les rôles artisan/admin.

create or replace view quote_lines_client as
  select id, quote_id, ouvrage_id, scenario_id, metier, phase, room_ids,
         designation, description, kind, quantity, unit, unit_price_ht,
         total_ht, vat_rate, needs_manual_validation, position
  from quote_lines;

create policy "validation_docs: artisan et admin uniquement" on validation_docs
  for select using (
    is_admin()
    or exists (
      select 1 from quotes q
      where q.id = quote_id
        and (q.artisan_id = my_artisan_id() or artisan_can_see_project(q.project_id))
    )
  );
create policy "validation_docs: écriture admin" on validation_docs
  for insert with check (is_admin() or auth_role() = 'artisan');

-- Demandes, réponses, sélection ------------------------------------------------------

alter table requests enable row level security;
alter table request_quotes enable row level security;
alter table selections enable row level security;
alter table messages enable row level security;

create policy "requests: propriétaire du projet" on requests
  for all using (
    exists (
      select 1 from projects p
      where p.id = project_id
        and (p.owner_profile_id = auth.uid() or p.partner_id = my_partner_id() or is_admin())
    )
  );
create policy "requests: artisan destinataire" on requests
  for select using (
    exists (select 1 from request_quotes rq where rq.request_id = id and rq.artisan_id = my_artisan_id())
  );

create policy "request_quotes: artisan destinataire" on request_quotes
  for all using (artisan_id = my_artisan_id() or is_admin());
create policy "request_quotes: client lecture des réponses" on request_quotes
  for select using (
    exists (
      select 1 from requests r join projects p on p.id = r.project_id
      where r.id = request_id
        and (p.owner_profile_id = auth.uid() or p.partner_id = my_partner_id())
    )
  );

create policy "selections: client du projet" on selections
  for all using (
    exists (
      select 1 from requests r join projects p on p.id = r.project_id
      where r.id = request_id
        and (p.owner_profile_id = auth.uid() or p.partner_id = my_partner_id() or is_admin())
    )
  );
create policy "selections: artisan sélectionné lecture" on selections
  for select using (artisan_id = my_artisan_id());

-- Coordonnées client : cachées avant sélection.
-- Les artisans ne lisent JAMAIS profiles/clients directement (aucune policy ne
-- le permet) ; ils passent par cette vue qui ne révèle l'identité qu'après
-- sélection mutuelle.
create or replace view request_contacts as
  select r.id as request_id,
         rq.artisan_id,
         case when s.id is not null then pr.first_name else null end as first_name,
         case when s.id is not null then pr.last_name else null end as last_name,
         case when s.id is not null then pr.email else null end as email,
         case when s.id is not null then pr.phone else null end as phone,
         (s.id is not null) as unlocked
  from requests r
  join projects p on p.id = r.project_id
  join profiles pr on pr.id = p.owner_profile_id
  join request_quotes rq on rq.request_id = r.id
  left join selections s on s.request_id = r.id and s.artisan_id = rq.artisan_id;

create policy "messages: participants" on messages
  for all using (
    sender_profile_id = auth.uid()
    or is_admin()
    or exists (
      select 1 from requests r join projects p on p.id = r.project_id
      where r.id = request_id and p.owner_profile_id = auth.uid()
    )
    or exists (
      select 1 from request_quotes rq
      where rq.request_id = request_id and rq.artisan_id = my_artisan_id()
    )
  );

-- ERP artisan (strictement privé) -----------------------------------------------------

alter table erp_items enable row level security;
alter table erp_contacts enable row level security;
alter table erp_quotes enable row level security;
alter table erp_quote_lines enable row level security;
alter table erp_invoices enable row level security;
alter table erp_purchases enable row level security;
alter table site_plans enable row level security;
alter table calendar_events enable row level security;
alter table document_sends enable row level security;

create policy "erp_items: privé artisan" on erp_items
  for all using (artisan_id = my_artisan_id() or is_admin());
create policy "erp_contacts: privé artisan" on erp_contacts
  for all using (artisan_id = my_artisan_id() or is_admin());
create policy "erp_quotes: privé artisan" on erp_quotes
  for all using (artisan_id = my_artisan_id() or is_admin());
create policy "erp_quote_lines: via devis" on erp_quote_lines
  for all using (
    exists (select 1 from erp_quotes q where q.id = erp_quote_id and (q.artisan_id = my_artisan_id() or is_admin()))
  );
create policy "erp_invoices: privé artisan" on erp_invoices
  for all using (artisan_id = my_artisan_id() or is_admin());
create policy "erp_purchases: privé artisan" on erp_purchases
  for all using (artisan_id = my_artisan_id() or is_admin());
create policy "site_plans: privé artisan" on site_plans
  for all using (artisan_id = my_artisan_id() or is_admin());
create policy "calendar_events: privé artisan" on calendar_events
  for all using (artisan_id = my_artisan_id() or is_admin());
create policy "document_sends: émetteur" on document_sends
  for all using (sender_profile_id = auth.uid() or is_admin());

-- Modèle économique --------------------------------------------------------------------

alter table subscriptions enable row level security;
alter table commissions enable row level security;
alter table platform_invoices enable row level security;

create policy "subscriptions: lecture artisan, gestion admin" on subscriptions
  for select using (artisan_id = my_artisan_id() or is_admin());
create policy "subscriptions: écriture admin" on subscriptions
  for all using (is_admin());

create policy "commissions: lecture intéressés" on commissions
  for select using (artisan_id = my_artisan_id() or partner_id = my_partner_id() or is_admin());
create policy "commissions: écriture admin" on commissions
  for all using (is_admin());

create policy "platform_invoices: lecture intéressés" on platform_invoices
  for select using (artisan_id = my_artisan_id() or partner_id = my_partner_id() or is_admin());
create policy "platform_invoices: écriture admin" on platform_invoices
  for all using (is_admin());

-- Audit ----------------------------------------------------------------------------------

alter table audit_logs enable row level security;
create policy "audit: lecture admin" on audit_logs for select using (is_admin());
create policy "audit: insertion authentifiée" on audit_logs
  for insert with check (auth.uid() is not null);

-- Storage : bucket privé "attachments" ----------------------------------------------------
-- À créer dans Supabase Storage avec policies équivalentes :
--   lecture : propriétaire du projet, partenaire rattaché, artisan destinataire de la demande
--   écriture : propriétaire du projet
-- (les policies storage.objects se configurent dans le dashboard ou par SQL storage.)
