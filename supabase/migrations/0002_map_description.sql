alter table public.maps
add column if not exists description text not null default '';

comment on column public.maps.description is 'Purpose and scope of the architecture map.';
