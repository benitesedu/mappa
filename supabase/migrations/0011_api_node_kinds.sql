alter table public.map_nodes
  drop constraint if exists map_nodes_kind_check;

alter table public.map_nodes
  add constraint map_nodes_kind_check
  check (kind in ('app', 'menu', 'feature', 'api', 'api_query', 'api_persistence', 'database'));
