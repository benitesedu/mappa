alter table public.maps
add column if not exists share_token text not null default encode(gen_random_bytes(18), 'hex');

create unique index if not exists maps_share_token_unique on public.maps(share_token);

create or replace function public.get_shared_map(target_share_token text)
returns jsonb
language sql
stable
security definer set search_path = public
as $$
  select jsonb_build_object(
    'map', to_jsonb(m),
    'nodes', coalesce((
      select jsonb_agg(to_jsonb(n) order by n.created_at)
      from public.map_nodes n
      where n.map_id = m.id
    ), '[]'::jsonb)
  )
  from public.maps m
  where m.share_token = target_share_token
  limit 1;
$$;

revoke all on function public.get_shared_map(text) from public;
grant execute on function public.get_shared_map(text) to anon, authenticated;

comment on column public.maps.share_token is 'Random opaque token used to open a read-only shared map link.';
comment on function public.get_shared_map(text) is 'Returns only the map and nodes identified by the supplied share token.';
