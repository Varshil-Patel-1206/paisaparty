-- PaisaParty M2 Private Personal Finance Migration
-- Strictly owner-isolated personal transactions and custom categories.

CREATE TABLE IF NOT EXISTS public.personal_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  type text NOT NULL CHECK (type IN ('income', 'expense')),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT personal_categories_name_length CHECK (char_length(trim(name)) BETWEEN 1 AND 32)
);

CREATE UNIQUE INDEX IF NOT EXISTS personal_categories_user_type_name_uidx
  ON public.personal_categories (user_id, type, lower(trim(name)));

CREATE TABLE IF NOT EXISTS public.personal_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('income', 'expense')),
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  currency text NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  category text NOT NULL,
  occurred_at date NOT NULL,
  counterparty text,
  note text,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT personal_transactions_category_length CHECK (char_length(trim(category)) BETWEEN 1 AND 32),
  CONSTRAINT personal_transactions_counterparty_length CHECK (counterparty IS NULL OR char_length(counterparty) <= 80),
  CONSTRAINT personal_transactions_note_length CHECK (note IS NULL OR char_length(note) <= 240)
);

CREATE INDEX IF NOT EXISTS personal_transactions_user_occurred_idx
  ON public.personal_transactions (user_id, occurred_at DESC, created_at DESC)
  WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS personal_transactions_user_type_category_idx
  ON public.personal_transactions (user_id, type, category)
  WHERE archived_at IS NULL;

DROP TRIGGER IF EXISTS personal_transactions_set_updated_at ON public.personal_transactions;
CREATE TRIGGER personal_transactions_set_updated_at
  BEFORE UPDATE ON public.personal_transactions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Explicit table privileges (RLS enforces strict owner-only access)
GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.personal_categories TO authenticated;
GRANT ALL ON TABLE public.personal_categories TO service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.personal_transactions TO authenticated;
GRANT ALL ON TABLE public.personal_transactions TO service_role;

-- Row Level Security: default-deny, then owner-only policies
ALTER TABLE public.personal_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.personal_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own personal categories" ON public.personal_categories;
CREATE POLICY "Users read own personal categories"
  ON public.personal_categories
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users create own personal categories" ON public.personal_categories;
CREATE POLICY "Users create own personal categories"
  ON public.personal_categories
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users update own personal categories" ON public.personal_categories;
CREATE POLICY "Users update own personal categories"
  ON public.personal_categories
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users read own personal transactions" ON public.personal_transactions;
CREATE POLICY "Users read own personal transactions"
  ON public.personal_transactions
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users create own personal transactions" ON public.personal_transactions;
CREATE POLICY "Users create own personal transactions"
  ON public.personal_transactions
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users update own personal transactions" ON public.personal_transactions;
CREATE POLICY "Users update own personal transactions"
  ON public.personal_transactions
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
