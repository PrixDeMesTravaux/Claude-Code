-- Migration 0004 — Création automatique du profil à l'inscription Supabase Auth.
-- Le rôle (client|artisan|partenaire) et l'identité proviennent des métadonnées
-- transmises lors de auth.signUp({ options: { data: { role, first_name, last_name } } }).

create or replace function handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public, auth
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  r user_role;
begin
  begin
    r := (meta->>'role')::user_role;
  exception when others then
    r := 'client';
  end;
  if r is null then r := 'client'; end if;
  -- Jamais d'auto-attribution du rôle admin à l'inscription.
  if r = 'admin' then r := 'client'; end if;

  insert into public.profiles (id, role, email, first_name, last_name, phone)
  values (
    new.id,
    r,
    coalesce(new.email, meta->>'email', ''),
    meta->>'first_name',
    meta->>'last_name',
    meta->>'phone'
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();
