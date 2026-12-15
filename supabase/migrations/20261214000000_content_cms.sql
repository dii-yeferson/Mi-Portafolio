create extension if not exists pgcrypto;

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.reject_public_auth_signup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.invited_at is null then
    raise exception 'Public sign-up is disabled for this project' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.reject_public_auth_signup() from public, anon, authenticated;

drop trigger if exists reject_public_auth_signup on auth.users;
create trigger reject_public_auth_signup
  before insert on auth.users
  for each row execute function public.reject_public_auth_signup();

create table if not exists public.site_settings (
  id text primary key,
  status text not null default 'published' check (status in ('draft', 'published', 'archived')),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.projects (
  id text primary key,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  sort_order integer not null default 100,
  featured boolean not null default false,
  likes_base integer not null default 0 check (likes_base >= 0),
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists projects_published_slug_key
  on public.projects (slug)
  where status = 'published';
create index if not exists projects_public_order_idx
  on public.projects (sort_order, created_at desc)
  where status = 'published';

create table if not exists public.certifications (
  id text primary key,
  title text not null,
  status text not null default 'published' check (status in ('draft', 'published', 'archived')),
  sort_order integer not null default 100,
  issue_date date,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.social_links (
  id text primary key,
  platform_name text not null,
  status text not null default 'published' check (status in ('draft', 'published', 'archived')),
  visible boolean not null default true,
  sort_order integer not null default 100,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.recommendations (
  id text primary key,
  status text not null default 'pending'
    check (status in ('draft', 'pending', 'approved', 'hidden', 'archived')),
  author_key text unique,
  author_name text not null,
  submitted_at timestamptz not null default now(),
  sort_order integer not null default 100,
  data jsonb not null default '{}'::jsonb
);
create index if not exists recommendations_public_order_idx
  on public.recommendations (sort_order, submitted_at desc)
  where status = 'approved';

create table if not exists public.ambient_music (
  id text primary key,
  status text not null default 'published' check (status in ('draft', 'published', 'archived')),
  enabled boolean not null default false,
  youtube_url text,
  audio_path text,
  volume integer not null default 20 check (volume between 0 and 100),
  updated_at timestamptz not null default now(),
  constraint ambient_music_youtube_https check (
    youtube_url is null or youtube_url ~ '^https://(www\.)?(youtube\.com|youtu\.be)/'
  )
);

create table if not exists public.project_likes (
  slug text primary key,
  count integer not null default 0 check (count >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  storage_path text not null unique,
  content_type text not null check (content_type in (
    'image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif',
    'application/pdf', 'audio/mpeg', 'audio/ogg', 'audio/wav', 'video/mp4'
  )),
  byte_size bigint not null check (byte_size >= 0),
  metadata jsonb not null default '{}'::jsonb,
  is_public boolean not null default true,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_users
    where user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

create or replace function public.adjust_project_like(p_slug text, p_delta integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_count integer;
begin
  if p_delta not in (-1, 1) then
    raise exception 'invalid like delta' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.projects
    where slug = p_slug and status = 'published'
  ) then
    raise exception 'project not found' using errcode = 'P0002';
  end if;

  insert into public.project_likes (slug, count)
  values (p_slug, greatest(0, p_delta))
  on conflict (slug) do update
  set count = greatest(0, public.project_likes.count + p_delta),
      updated_at = now()
  returning count into new_count;

  return new_count;
end;
$$;

revoke all on function public.adjust_project_like(text, integer) from public;
grant execute on function public.adjust_project_like(text, integer) to anon, authenticated;

create or replace function public.submit_recommendation(
  p_author_key text,
  p_author_name text,
  p_relationship text,
  p_role text,
  p_organization text,
  p_profile_url text,
  p_message text,
  p_language text,
  p_author_photo_url text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_author_key !~ '^[a-f0-9]{32,128}$'
    or length(trim(p_author_name)) not between 1 and 120
    or p_relationship not in ('teacher', 'mentor', 'classmate', 'colleague', 'manager', 'client')
    or length(trim(p_role)) not between 2 and 80
    or length(coalesce(p_organization, '')) > 80
    or length(trim(p_message)) not between 40 and 700
    or p_language not in ('es', 'en')
    or (p_profile_url is not null and p_profile_url !~ '^https://([a-z]{2,3}\.)?(www\.)?linkedin\.com/in/[A-Za-z0-9%_-]{3,100}/?$')
    or (p_author_photo_url is not null and p_author_photo_url !~ '^https://')
  then
    raise exception 'invalid recommendation' using errcode = '22023';
  end if;

  insert into public.recommendations (
    id, status, author_key, author_name, submitted_at, sort_order, data
  ) values (
    'recommendation-' || p_author_key,
    'pending',
    p_author_key,
    trim(p_author_name),
    now(),
    100,
    jsonb_build_object(
      'relationship', p_relationship,
      'role', trim(p_role),
      'organization', nullif(trim(coalesce(p_organization, '')), ''),
      'profileUrl', p_profile_url,
      'message', trim(p_message),
      'language', p_language,
      'verifiedWith', 'linkedin',
      'authorPhotoUrl', p_author_photo_url
    )
  )
  on conflict (author_key) do nothing;

  return found;
end;
$$;

revoke all on function public.submit_recommendation(text, text, text, text, text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.submit_recommendation(text, text, text, text, text, text, text, text, text)
  to service_role;

alter table public.admin_users enable row level security;
alter table public.site_settings enable row level security;
alter table public.projects enable row level security;
alter table public.certifications enable row level security;
alter table public.social_links enable row level security;
alter table public.recommendations enable row level security;
alter table public.ambient_music enable row level security;
alter table public.project_likes enable row level security;
alter table public.media_assets enable row level security;

create policy "Admins can read their own membership"
  on public.admin_users for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Public can read site settings"
  on public.site_settings for select to anon, authenticated using (status = 'published');
create policy "Admins manage site settings"
  on public.site_settings for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "Public can read published projects"
  on public.projects for select to anon, authenticated using (status = 'published');
create policy "Admins manage projects"
  on public.projects for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "Public can read published certifications"
  on public.certifications for select to anon, authenticated using (status = 'published');
create policy "Admins manage certifications"
  on public.certifications for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "Public can read visible social links"
  on public.social_links for select to anon, authenticated
  using (status = 'published' and visible);
create policy "Admins manage social links"
  on public.social_links for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "Public can read approved recommendations"
  on public.recommendations for select to anon, authenticated using (status = 'approved');
create policy "Admins manage recommendations"
  on public.recommendations for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "Public can read ambient music"
  on public.ambient_music for select to anon, authenticated using (status = 'published');
create policy "Admins manage ambient music"
  on public.ambient_music for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "Public can read like counts"
  on public.project_likes for select to anon, authenticated
  using (
    exists (
      select 1 from public.projects
      where projects.slug = project_likes.slug and projects.status = 'published'
    )
  );

create policy "Public can read public asset metadata"
  on public.media_assets for select to anon, authenticated using (is_public);
create policy "Admins manage media metadata"
  on public.media_assets for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

grant select on public.site_settings, public.projects, public.certifications,
  public.social_links, public.recommendations, public.ambient_music,
  public.project_likes, public.media_assets to anon, authenticated;
grant select on public.admin_users to authenticated;
grant insert, update, delete on public.site_settings, public.projects,
  public.certifications, public.social_links, public.recommendations,
  public.ambient_music, public.media_assets to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'site-media',
  'site-media',
  true,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif',
    'application/pdf', 'audio/mpeg', 'audio/ogg', 'audio/wav', 'video/mp4']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "Public can read site media"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'site-media');
create policy "Admins upload site media"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'site-media'
    and (select public.is_admin())
    and (metadata->>'mimetype') in (
      'image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif',
      'application/pdf', 'audio/mpeg', 'audio/ogg', 'audio/wav', 'video/mp4'
    )
  );
create policy "Admins update site media"
  on storage.objects for update to authenticated
  using (bucket_id = 'site-media' and (select public.is_admin()))
  with check (
    bucket_id = 'site-media'
    and (select public.is_admin())
    and (metadata->>'mimetype') in (
      'image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif',
      'application/pdf', 'audio/mpeg', 'audio/ogg', 'audio/wav', 'video/mp4'
    )
  );
create policy "Admins delete site media"
  on storage.objects for delete to authenticated
  using (bucket_id = 'site-media' and (select public.is_admin()));
