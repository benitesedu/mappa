create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  first_name text not null check (char_length(trim(first_name)) between 1 and 80),
  last_name text not null check (char_length(trim(last_name)) between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, first_name, last_name)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'first_name'), ''), 'Usuário'),
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'last_name'), ''), 'Mappa')
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;

create policy profiles_can_read_own on public.profiles
for select to authenticated
using (id = auth.uid());

create policy profiles_can_update_own on public.profiles
for update to authenticated
using (id = auth.uid())
with check (id = auth.uid());

revoke all on public.profiles from anon;
grant select, update on public.profiles to authenticated;

comment on table public.profiles is 'Public user profile data. Passwords are managed exclusively by Supabase Auth.';
