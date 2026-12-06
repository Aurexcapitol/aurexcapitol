-- =============================================================================
-- 0500 · Private storage buckets (spec 3.13)
--
-- All three buckets are PRIVATE and have NO client policies on
-- storage.objects, so the browser can neither list, read nor write them
-- directly. Instead, trusted server code (after checking session, ownership
-- and admin/TOTP status):
--   * issues a signed UPLOAD url for a server-chosen path `{user_id}/{uuid}.{ext}`
--   * issues 15-minute signed READ urls for review (admin) or own files.
-- This keeps zero public URLs and makes paths impossible to forge.
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('kyc-docs', 'kyc-docs', false, 10485760,
    array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf']),
  ('deposit-proofs', 'deposit-proofs', false, 10485760,
    array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf']),
  ('ticket-attachments', 'ticket-attachments', false, 10485760,
    array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
