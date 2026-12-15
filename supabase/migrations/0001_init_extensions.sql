-- PaisaParty M0 Foundation Migration
-- Shared extensions and trigger functions used across later feature migrations.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Automatically keep updated_at current on row modifications.
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = timezone('utc', now());
  RETURN NEW;
END;
$$;
