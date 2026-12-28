-- Reversible editorial trash: content remains recoverable until explicitly purged.
ALTER TABLE public.opportunities ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE public.admissions ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE public.updates ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE public.faqs ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE public.services ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

CREATE INDEX IF NOT EXISTS opportunities_deleted_at_idx ON public.opportunities (deleted_at) WHERE deleted_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS admissions_deleted_at_idx ON public.admissions (deleted_at) WHERE deleted_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS updates_deleted_at_idx ON public.updates (deleted_at) WHERE deleted_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS faqs_deleted_at_idx ON public.faqs (deleted_at) WHERE deleted_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS services_deleted_at_idx ON public.services (deleted_at) WHERE deleted_at IS NOT NULL;
