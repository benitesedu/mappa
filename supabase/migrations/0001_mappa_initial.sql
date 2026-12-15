create extension if not exists pgcrypto;

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 120),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create table public.maps (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  description text not null default '',
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.map_nodes (
  id uuid primary key default gen_random_uuid(),
  map_id uuid not null references public.maps(id) on delete cascade,
  parent_id uuid references public.map_nodes(id) on delete cascade,
  kind text not null check (kind in ('app', 'feature', 'api', 'database')),
  name text not null check (char_length(trim(name)) between 1 and 160),
  description text not null default '',
  meta text,
  link text,
  position_x numeric not null default 0,
  position_y numeric not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.map_connections (
  id uuid primary key default gen_random_uuid(),
  map_id uuid not null references public.maps(id) on delete cascade,
  source_node_id uuid not null references public.map_nodes(id) on delete cascade,
  target_node_id uuid not null references public.map_nodes(id) on delete cascade,
  label text,
  connection_type text not null default 'depends_on' check (connection_type in ('depends_on', 'calls', 'reads', 'writes', 'publishes', 'consumes')),
  created_at timestamptz not null default now(),
  unique (map_id, source_node_id, target_node_id),
  check (source_node_id <> target_node_id)
);

create index maps_workspace_id_idx on public.maps(workspace_id);
create index map_nodes_map_id_idx on public.map_nodes(map_id);
create index map_nodes_parent_id_idx on public.map_nodes(parent_id);
create index map_connections_map_id_idx on public.map_connections(map_id);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger workspaces_set_updated_at
before update on public.workspaces
for each row execute function public.set_updated_at();

create trigger maps_set_updated_at
before update on public.maps
for each row execute function public.set_updated_at();

create trigger map_nodes_set_updated_at
before update on public.map_nodes
for each row execute function public.set_updated_at();

create or replace function public.add_workspace_owner()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.workspace_members(workspace_id, user_id, role)
  values (new.id, new.created_by, 'owner');
  return new;
end;
$$;

create trigger workspaces_add_owner
after insert on public.workspaces
for each row execute function public.add_workspace_owner();

create or replace function public.is_workspace_member(target_workspace_id uuid, target_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select exists (
    select 1 from public.workspace_members
    where workspace_id = target_workspace_id and user_id = target_user_id
  );
$$;

create or replace function public.has_workspace_role(target_workspace_id uuid, target_roles text[], target_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select exists (
    select 1 from public.workspace_members
    where workspace_id = target_workspace_id
      and user_id = target_user_id
      and role = any(target_roles)
  );
$$;

revoke all on function public.is_workspace_member(uuid, uuid) from public;
revoke all on function public.has_workspace_role(uuid, text[], uuid) from public;
grant execute on function public.is_workspace_member(uuid, uuid) to authenticated;
grant execute on function public.has_workspace_role(uuid, text[], uuid) to authenticated;

alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.maps enable row level security;
alter table public.map_nodes enable row level security;
alter table public.map_connections enable row level security;

create policy workspace_members_can_read on public.workspaces
for select to authenticated
using (public.is_workspace_member(id));

create policy users_can_create_workspaces on public.workspaces
for insert to authenticated
with check (created_by = auth.uid());

create policy workspace_admins_can_update on public.workspaces
for update to authenticated
using (public.has_workspace_role(id, array['owner', 'admin']))
with check (public.has_workspace_role(id, array['owner', 'admin']));

create policy workspace_owners_can_delete on public.workspaces
for delete to authenticated
using (public.has_workspace_role(id, array['owner']));

create policy members_can_read_members on public.workspace_members
for select to authenticated
using (public.is_workspace_member(workspace_id));

create policy workspace_admins_manage_members on public.workspace_members
for all to authenticated
using (public.has_workspace_role(workspace_id, array['owner', 'admin']))
with check (public.has_workspace_role(workspace_id, array['owner', 'admin']));

create policy workspace_members_manage_maps on public.maps
for all to authenticated
using (public.is_workspace_member(maps.workspace_id))
with check (created_by = auth.uid() and public.is_workspace_member(maps.workspace_id));

create policy workspace_members_manage_nodes on public.map_nodes
for all to authenticated
using (exists (select 1 from public.maps where maps.id = map_nodes.map_id and public.is_workspace_member(maps.workspace_id)))
with check (exists (select 1 from public.maps where maps.id = map_nodes.map_id and public.is_workspace_member(maps.workspace_id)));

create policy workspace_members_manage_connections on public.map_connections
for all to authenticated
using (exists (select 1 from public.maps where maps.id = map_connections.map_id and public.is_workspace_member(maps.workspace_id)))
with check (exists (select 1 from public.maps where maps.id = map_connections.map_id and public.is_workspace_member(maps.workspace_id)));

comment on table public.workspaces is 'Organizational spaces that contain one or more Mappa maps.';
comment on table public.maps is 'Saved architecture maps belonging to a workspace.';
comment on table public.map_nodes is 'Hierarchical application architecture elements.';
comment on table public.map_connections is 'Non-hierarchical relationships between architecture elements.';
