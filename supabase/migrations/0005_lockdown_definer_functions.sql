-- Migration 0005 — Verrouillage des fonctions SECURITY DEFINER.
-- Ces helpers servent UNIQUEMENT à l'évaluation des policies RLS (exécutées
-- par le système, pas par l'appelant). On retire donc le droit EXECUTE aux
-- rôles exposés par l'API (anon, authenticated, public) pour qu'ils ne soient
-- pas appelables via /rest/v1/rpc — sans impacter les policies.

revoke execute on function public.auth_role() from public, anon, authenticated;
revoke execute on function public.is_admin() from public, anon, authenticated;
revoke execute on function public.my_artisan_id() from public, anon, authenticated;
revoke execute on function public.my_partner_id() from public, anon, authenticated;
revoke execute on function public.owns_project(uuid) from public, anon, authenticated;
revoke execute on function public.artisan_can_see_project(uuid) from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
