alter table public.map_nodes
add column if not exists created_by uuid references auth.users(id) on delete set null;

update public.map_nodes n
set created_by = m.created_by
from public.maps m
where n.map_id = m.id
  and n.created_by is null;

alter table public.map_nodes
alter column created_by set default auth.uid();

alter table public.map_nodes
alter column created_by set not null;

create index if not exists map_nodes_created_by_idx on public.map_nodes(created_by);

create or replace function public.prevent_node_creator_change()
returns trigger
language plpgsql
as $$
begin
  if new.created_by <> old.created_by then
    raise exception 'The creator of a map element cannot be changed';
  end if;
  return new;
end;
$$;

drop trigger if exists map_nodes_protect_creator on public.map_nodes;
create trigger map_nodes_protect_creator
before update on public.map_nodes
for each row execute function public.prevent_node_creator_change();

drop policy if exists workspace_members_manage_nodes on public.map_nodes;

create policy workspace_members_read_nodes on public.map_nodes
for select to authenticated
using (exists (
  select 1 from public.maps
  where maps.id = map_nodes.map_id
    and public.is_workspace_member(maps.workspace_id)
));

create policy workspace_members_insert_nodes on public.map_nodes
for insert to authenticated
with check (
  created_by = auth.uid()
  and exists (
    select 1 from public.maps
    where maps.id = map_nodes.map_id
      and public.is_workspace_member(maps.workspace_id)
  )
);

create policy workspace_members_update_nodes on public.map_nodes
for update to authenticated
using (exists (
  select 1 from public.maps
  where maps.id = map_nodes.map_id
    and public.is_workspace_member(maps.workspace_id)
))
with check (exists (
  select 1 from public.maps
  where maps.id = map_nodes.map_id
    and public.is_workspace_member(maps.workspace_id)
));

create policy workspace_members_delete_nodes on public.map_nodes
for delete to authenticated
using (exists (
  select 1 from public.maps
  where maps.id = map_nodes.map_id
    and public.is_workspace_member(maps.workspace_id)
));

comment on column public.map_nodes.created_by is 'Authenticated user that created the map element.';
