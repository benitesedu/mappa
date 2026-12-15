grant usage on schema public to authenticated;

grant select, insert, update, delete on public.workspaces to authenticated;
grant select, insert, update, delete on public.workspace_members to authenticated;
grant select, insert, update, delete on public.maps to authenticated;
grant select, insert, update, delete on public.map_nodes to authenticated;
grant select, insert, update, delete on public.map_connections to authenticated;

grant usage, select on all sequences in schema public to authenticated;
