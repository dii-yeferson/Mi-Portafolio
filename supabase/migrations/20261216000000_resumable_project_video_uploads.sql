insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'project-videos',
  'project-videos',
  true,
  50000000,
  array['video/mp4']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

update storage.buckets
set allowed_mime_types = array[
  'image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif',
  'application/pdf', 'audio/mpeg', 'audio/ogg', 'audio/wav'
]
where id = 'site-media';

drop policy if exists "Public can read project videos" on storage.objects;
create policy "Public can read project videos"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'project-videos');

drop policy if exists "Admins can create project videos" on storage.objects;
create policy "Admins can create project videos"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'project-videos'
    and (select public.is_admin())
    and (storage.foldername(name))[1] = 'videos'
  );
