-- Keep buyer profile timestamps consistent with the Google signup upsert.
ALTER TABLE public.buyer_profiles
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
