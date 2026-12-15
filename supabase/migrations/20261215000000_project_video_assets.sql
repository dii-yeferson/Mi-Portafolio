alter table public.media_assets
  drop constraint if exists media_assets_content_type_check;

alter table public.media_assets
  add constraint media_assets_content_type_check
  check (content_type in (
    'image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif',
    'application/pdf', 'audio/mpeg', 'audio/ogg', 'audio/wav', 'video/mp4'
  )) not valid;

update storage.buckets
set allowed_mime_types = array[
  'image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif',
  'application/pdf', 'audio/mpeg', 'audio/ogg', 'audio/wav', 'video/mp4'
]
where id = 'site-media';

drop policy if exists "Admins upload site media" on storage.objects;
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

drop policy if exists "Admins update site media" on storage.objects;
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
