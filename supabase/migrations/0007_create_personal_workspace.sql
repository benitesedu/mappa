create or replace function public.create_personal_workspace(workspace_name text default 'Meu espaço de trabalho')
returns uuid
language plpgsql
security definer set search_path = public
as $$
declare
  new_workspace_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication is required to create a workspace';
  end if;

  insert into public.workspaces (name, created_by)
  values (coalesce(nullif(trim(workspace_name), ''), 'Meu espaço de trabalho'), auth.uid())
  returning id into new_workspace_id;

  return new_workspace_id;
end;
$$;

revoke all on function public.create_personal_workspace(text) from public;
grant execute on function public.create_personal_workspace(text) to authenticated;

comment on function public.create_personal_workspace(text) is 'Creates a personal workspace for the authenticated user.';
