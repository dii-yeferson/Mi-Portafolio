-- Dynamic, independent taxonomies for project and certification content.
-- Existing projects.data.category and certifications.data.category are retained
-- as legacy content; assignments below provide the new ID-based relationships.

create or replace function public.normalize_category_name(value text)
returns text
language sql
immutable
strict
parallel safe
set search_path = ''
as $$
  select translate(
    lower(btrim(value)),
    'áàäâãåéèëêíìïîóòöôõúùüûñ',
    'aaaaaaeeeeiiiiooooouuuun'
  );
$$;

create table if not exists public.project_categories (
  id uuid primary key default gen_random_uuid(),
  name_es text not null check (length(btrim(name_es)) between 1 and 80),
  name_en text not null check (length(btrim(name_en)) between 1 and 80),
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists project_categories_slug_key
  on public.project_categories (lower(slug));
create unique index if not exists project_categories_name_es_key
  on public.project_categories (public.normalize_category_name(name_es));
create unique index if not exists project_categories_name_en_key
  on public.project_categories (public.normalize_category_name(name_en));

create table if not exists public.certification_categories (
  id uuid primary key default gen_random_uuid(),
  name_es text not null check (length(btrim(name_es)) between 1 and 80),
  name_en text not null check (length(btrim(name_en)) between 1 and 80),
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists certification_categories_slug_key
  on public.certification_categories (lower(slug));
create unique index if not exists certification_categories_name_es_key
  on public.certification_categories (public.normalize_category_name(name_es));
create unique index if not exists certification_categories_name_en_key
  on public.certification_categories (public.normalize_category_name(name_en));

create table if not exists public.project_category_assignments (
  project_id text not null references public.projects (id) on delete cascade,
  category_id uuid not null references public.project_categories (id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (project_id, category_id)
);
create index if not exists project_category_assignments_category_idx
  on public.project_category_assignments (category_id, project_id);

create table if not exists public.certification_category_assignments (
  certification_id text primary key references public.certifications (id) on delete cascade,
  category_id uuid not null references public.certification_categories (id) on delete restrict,
  created_at timestamptz not null default now()
);
create index if not exists certification_category_assignments_category_idx
  on public.certification_category_assignments (category_id, certification_id);

alter table public.project_categories enable row level security;
alter table public.certification_categories enable row level security;
alter table public.project_category_assignments enable row level security;
alter table public.certification_category_assignments enable row level security;

drop policy if exists "Public can read used project categories" on public.project_categories;
create policy "Public can read used project categories"
  on public.project_categories for select to anon, authenticated
  using (exists (
    select 1
    from public.project_category_assignments assignment
    join public.projects project on project.id = assignment.project_id
    where assignment.category_id = project_categories.id
      and project.status = 'published'
  ));
drop policy if exists "Admins manage project categories" on public.project_categories;
create policy "Admins manage project categories"
  on public.project_categories for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Public can read used certification categories" on public.certification_categories;
create policy "Public can read used certification categories"
  on public.certification_categories for select to anon, authenticated
  using (exists (
    select 1
    from public.certification_category_assignments assignment
    join public.certifications certification on certification.id = assignment.certification_id
    where assignment.category_id = certification_categories.id
      and certification.status = 'published'
  ));
drop policy if exists "Admins manage certification categories" on public.certification_categories;
create policy "Admins manage certification categories"
  on public.certification_categories for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Public can read assignments for published projects"
  on public.project_category_assignments;
create policy "Public can read assignments for published projects"
  on public.project_category_assignments for select to anon, authenticated
  using (exists (
    select 1 from public.projects project
    where project.id = project_category_assignments.project_id
      and project.status = 'published'
  ));
drop policy if exists "Admins manage project category assignments"
  on public.project_category_assignments;
create policy "Admins manage project category assignments"
  on public.project_category_assignments for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Public can read assignments for published certifications"
  on public.certification_category_assignments;
create policy "Public can read assignments for published certifications"
  on public.certification_category_assignments for select to anon, authenticated
  using (exists (
    select 1 from public.certifications certification
    where certification.id = certification_category_assignments.certification_id
      and certification.status = 'published'
  ));
drop policy if exists "Admins manage certification category assignments"
  on public.certification_category_assignments;
create policy "Admins manage certification category assignments"
  on public.certification_category_assignments for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

grant select on public.project_categories, public.certification_categories,
  public.project_category_assignments, public.certification_category_assignments
  to anon, authenticated;
grant insert, update, delete on public.project_categories, public.certification_categories,
  public.project_category_assignments, public.certification_category_assignments
  to authenticated;

create or replace function public.set_project_categories(
  p_project_id text,
  p_category_ids uuid[]
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  requested_count integer;
  found_count integer;
begin
  if not public.is_admin() then
    raise exception 'admin required' using errcode = '42501';
  end if;

  select count(*) into requested_count
  from (select distinct unnest(coalesce(p_category_ids, '{}'::uuid[])) as id) requested;
  select count(*) into found_count
  from public.project_categories category
  where category.id = any(coalesce(p_category_ids, '{}'::uuid[]));
  if requested_count <> found_count then
    raise exception 'project category not found' using errcode = '23503';
  end if;

  delete from public.project_category_assignments where project_id = p_project_id;
  insert into public.project_category_assignments (project_id, category_id)
  select p_project_id, distinct_ids.id
  from (select distinct unnest(coalesce(p_category_ids, '{}'::uuid[])) as id) distinct_ids;
end;
$$;
revoke all on function public.set_project_categories(text, uuid[]) from public, anon;
grant execute on function public.set_project_categories(text, uuid[]) to authenticated;

create or replace function public.set_certification_category(
  p_certification_id text,
  p_category_id uuid
)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'admin required' using errcode = '42501';
  end if;
  if p_category_id is not null and not exists (
    select 1 from public.certification_categories category where category.id = p_category_id
  ) then
    raise exception 'certification category not found' using errcode = '23503';
  end if;

  delete from public.certification_category_assignments
  where certification_id = p_certification_id;
  if p_category_id is not null then
    insert into public.certification_category_assignments (certification_id, category_id)
    values (p_certification_id, p_category_id);
  end if;
end;
$$;
revoke all on function public.set_certification_category(text, uuid) from public, anon;
grant execute on function public.set_certification_category(text, uuid) to authenticated;

create or replace view public.project_category_public
with (security_invoker = true)
as
  select assignment.project_id, category.id as category_id, category.name_es,
    category.name_en, category.slug, category.sort_order
  from public.project_category_assignments assignment
  join public.project_categories category on category.id = assignment.category_id
  join public.projects project on project.id = assignment.project_id
  where project.status = 'published';

create or replace view public.certification_category_public
with (security_invoker = true)
as
  select assignment.certification_id, category.id as category_id, category.name_es,
    category.name_en, category.slug, category.sort_order
  from public.certification_category_assignments assignment
  join public.certification_categories category on category.id = assignment.category_id
  join public.certifications certification on certification.id = assignment.certification_id
  where certification.status = 'published';

grant select on public.project_category_public, public.certification_category_public to anon, authenticated;
