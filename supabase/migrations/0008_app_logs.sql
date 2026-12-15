create table if not exists public.app_logs (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  screen text not null check (char_length(trim(screen)) between 1 and 120),
  button text,
  action text not null check (char_length(trim(action)) between 1 and 160),
  occurred_at timestamptz not null default now(),
  source text not null default 'frontend' check (source in ('frontend', 'bff', 'system')),
  technical_error text,
  bff_request jsonb,
  bff_action text,
  bff_response jsonb,
  bff_status integer,
  success boolean,
  duration_ms integer check (duration_ms is null or duration_ms >= 0),
  metadata jsonb not null default '{}'::jsonb
);

create index if not exists app_logs_occurred_at_idx on public.app_logs(occurred_at desc);
create index if not exists app_logs_user_id_idx on public.app_logs(user_id, occurred_at desc);
create index if not exists app_logs_request_id_idx on public.app_logs(request_id);
create index if not exists app_logs_screen_action_idx on public.app_logs(screen, action, occurred_at desc);

create or replace function public.trim_app_logs()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  delete from public.app_logs
  where id in (
    select id
    from public.app_logs
    order by occurred_at desc, id desc
    offset 100
  );
  return null;
end;
$$;

drop trigger if exists app_logs_limit_100 on public.app_logs;
create trigger app_logs_limit_100
after insert on public.app_logs
for each statement execute function public.trim_app_logs();

create or replace function public.record_app_log(
  p_screen text,
  p_action text,
  p_button text default null,
  p_technical_error text default null,
  p_bff_request jsonb default null,
  p_bff_action text default null,
  p_bff_response jsonb default null,
  p_bff_status integer default null,
  p_success boolean default null,
  p_duration_ms integer default null,
  p_metadata jsonb default '{}'::jsonb,
  p_request_id uuid default gen_random_uuid()
)
returns uuid
language plpgsql
security definer set search_path = public
as $$
declare
  new_log_id uuid;
begin
  insert into public.app_logs (
    request_id, user_id, screen, button, action, source, technical_error,
    bff_request, bff_action, bff_response, bff_status, success, duration_ms, metadata
  )
  values (
    p_request_id, auth.uid(), trim(p_screen), nullif(trim(p_button), ''), trim(p_action),
    'frontend', p_technical_error, p_bff_request, p_bff_action, p_bff_response,
    p_bff_status, p_success, p_duration_ms, coalesce(p_metadata, '{}'::jsonb)
  )
  returning id into new_log_id;

  return new_log_id;
end;
$$;

alter table public.app_logs enable row level security;
revoke all on public.app_logs from anon, authenticated;
revoke all on function public.record_app_log(text, text, text, text, jsonb, text, jsonb, integer, boolean, integer, jsonb, uuid) from public;
grant execute on function public.record_app_log(text, text, text, text, jsonb, text, jsonb, integer, boolean, integer, jsonb, uuid) to anon, authenticated;

comment on table public.app_logs is 'Technical and user-action trace with a rolling retention of 100 records.';
comment on column public.app_logs.bff_request is 'Sanitized request payload sent to the BFF. Never store secrets or passwords.';
comment on column public.app_logs.bff_response is 'Sanitized BFF response payload.';
