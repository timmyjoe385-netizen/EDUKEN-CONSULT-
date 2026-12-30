-- Auditable admin review gate for EDUKEN ebook question-count verification.
alter table public.ebook_products
  add column if not exists verification_status text not null default 'pending'
    check (verification_status in ('pending','verified','rejected')),
  add column if not exists verification_notes text not null default '',
  add column if not exists verified_at timestamptz,
  add column if not exists verified_by uuid references auth.users(id) on delete set null;

create index if not exists ebook_products_verification_status_idx
  on public.ebook_products (verification_status, created_at desc);

-- Existing catalogue rows remain pending until an administrator reviews the actual PDF.
update public.ebook_products
set verification_status = 'pending',
    verification_notes = '',
    verified_at = null,
    verified_by = null
where verification_status is distinct from 'pending';

-- The same private bucket stores optional catalogue cover images as well as PDFs.
update storage.buckets
set allowed_mime_types = array['application/pdf','image/png','image/jpeg','image/webp']::text[],
    file_size_limit = 20971520
where id = 'eduken-ebooks';
