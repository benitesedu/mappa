create or replace function public.mappa_health_check()
returns jsonb
language sql
stable
as $$
  select jsonb_build_object('status', 'ok');
$$;

revoke all on function public.mappa_health_check() from public;
grant execute on function public.mappa_health_check() to anon, authenticated;

comment on function public.mappa_health_check() is 'Public connectivity check for the Mappa application.';
