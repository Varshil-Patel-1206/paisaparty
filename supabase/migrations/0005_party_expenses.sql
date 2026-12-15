-- PaisaParty M4 Shared Expenses & Expense Shares Migration

CREATE TABLE IF NOT EXISTS public.party_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  party_id uuid NOT NULL REFERENCES public.parties(id) ON DELETE CASCADE,
  title text NOT NULL,
  total_paise bigint NOT NULL CHECK (total_paise > 0),
  currency text NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  payer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  occurred_at date NOT NULL,
  notes text,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT party_expenses_title_length CHECK (char_length(trim(title)) BETWEEN 1 AND 100),
  CONSTRAINT party_expenses_notes_length CHECK (notes IS NULL OR char_length(notes) <= 240)
);

CREATE INDEX IF NOT EXISTS party_expenses_party_occurred_idx
  ON public.party_expenses (party_id, occurred_at DESC, created_at DESC)
  WHERE archived_at IS NULL;

CREATE TABLE IF NOT EXISTS public.expense_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_id uuid NOT NULL REFERENCES public.party_expenses(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  share_paise bigint NOT NULL CHECK (share_paise >= 0),
  split_method text NOT NULL DEFAULT 'equal' CHECK (split_method IN ('equal', 'fixed', 'percentage')),
  CONSTRAINT expense_shares_expense_user_unique UNIQUE (expense_id, user_id)
);

CREATE INDEX IF NOT EXISTS expense_shares_expense_idx
  ON public.expense_shares (expense_id);

CREATE INDEX IF NOT EXISTS expense_shares_user_idx
  ON public.expense_shares (user_id);

DROP TRIGGER IF EXISTS party_expenses_set_updated_at ON public.party_expenses;
CREATE TRIGGER party_expenses_set_updated_at
  BEFORE UPDATE ON public.party_expenses
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Permission helpers (SECURITY DEFINER)
CREATE OR REPLACE FUNCTION public.can_add_party_expense(p_party_id uuid, p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.party_members pm
    JOIN public.parties p ON p.id = pm.party_id
    WHERE pm.party_id = p_party_id
      AND pm.user_id = p_user_id
      AND pm.status = 'active'
      AND p.status = 'active'
      AND (
        pm.role IN ('owner', 'admin')
        OR (pm.role = 'member' AND p.members_can_add_expenses = true)
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.can_edit_party_expense(p_expense_id uuid, p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.party_expenses pe
    JOIN public.parties p ON p.id = pe.party_id
    JOIN public.party_members pm ON pm.party_id = pe.party_id AND pm.user_id = p_user_id
    WHERE pe.id = p_expense_id
      AND pm.status = 'active'
      AND p.status = 'active'
      AND (
        pm.role = 'owner'
        OR (pm.role = 'admin' AND (pe.created_by = p_user_id OR p.admin_can_edit_any_expense = true))
        OR (pm.role = 'member' AND pe.created_by = p_user_id)
      )
  );
$$;

-- Atomic RPC: Create Expense + Shares + Audit Log
CREATE OR REPLACE FUNCTION public.create_party_expense_with_shares(
  p_party_id uuid,
  p_title text,
  p_total_paise bigint,
  p_payer_id uuid,
  p_occurred_at date,
  p_notes text,
  p_shares jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_clean_title text := trim(coalesce(p_title, ''));
  v_clean_notes text := nullif(trim(coalesce(p_notes, '')), '');
  v_expense_id uuid;
  v_share_sum bigint := 0;
  v_share_count int := 0;
  v_item jsonb;
  v_share_uid uuid;
  v_share_paise bigint;
  v_split_method text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.can_add_party_expense(p_party_id, v_uid) THEN
    RAISE EXCEPTION 'You do not have permission to add expenses to this Party';
  END IF;

  IF char_length(v_clean_title) < 1 OR char_length(v_clean_title) > 100 THEN
    RAISE EXCEPTION 'Expense title must be between 1 and 100 characters';
  END IF;

  IF p_total_paise IS NULL OR p_total_paise <= 0 THEN
    RAISE EXCEPTION 'Expense total must be greater than zero';
  END IF;

  IF NOT public.is_party_member(p_party_id, p_payer_id) THEN
    RAISE EXCEPTION 'Payer must be an active member of this Party';
  END IF;

  IF p_shares IS NULL OR jsonb_typeof(p_shares) <> 'array' OR jsonb_array_length(p_shares) = 0 THEN
    RAISE EXCEPTION 'At least one participant share is required';
  END IF;

  INSERT INTO public.party_expenses (
    party_id, title, total_paise, currency, payer_id, created_by, occurred_at, notes
  )
  VALUES (
    p_party_id, v_clean_title, p_total_paise, 'INR', p_payer_id, v_uid, p_occurred_at, v_clean_notes
  )
  RETURNING id INTO v_expense_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_shares)
  LOOP
    v_share_uid := (v_item->>'userId')::uuid;
    v_share_paise := (v_item->>'sharePaise')::bigint;
    v_split_method := coalesce(v_item->>'splitMethod', 'equal');

    IF NOT public.is_party_member(p_party_id, v_share_uid) THEN
      RAISE EXCEPTION 'All split participants must be active Party members';
    END IF;

    IF v_share_paise IS NULL OR v_share_paise < 0 THEN
      RAISE EXCEPTION 'Share amounts cannot be negative';
    END IF;

    IF v_split_method NOT IN ('equal', 'fixed', 'percentage') THEN
      RAISE EXCEPTION 'Invalid split method';
    END IF;

    INSERT INTO public.expense_shares (expense_id, user_id, share_paise, split_method)
    VALUES (v_expense_id, v_share_uid, v_share_paise, v_split_method);

    v_share_sum := v_share_sum + v_share_paise;
    v_share_count := v_share_count + 1;
  END LOOP;

  IF v_share_count = 0 OR v_share_sum <> p_total_paise THEN
    RAISE EXCEPTION 'Sum of shares (%) must equal total (%) exactly', v_share_sum, p_total_paise;
  END IF;

  INSERT INTO public.party_activity_logs (party_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    p_party_id,
    v_uid,
    'expense.created',
    'party_expense',
    v_expense_id,
    jsonb_build_object('title', v_clean_title, 'total_paise', p_total_paise)
  );

  RETURN v_expense_id;
END;
$$;

-- Atomic RPC: Update Expense + Replace Shares + Audit Log
CREATE OR REPLACE FUNCTION public.update_party_expense_with_shares(
  p_expense_id uuid,
  p_title text,
  p_total_paise bigint,
  p_payer_id uuid,
  p_occurred_at date,
  p_notes text,
  p_shares jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_existing public.party_expenses%ROWTYPE;
  v_clean_title text := trim(coalesce(p_title, ''));
  v_clean_notes text := nullif(trim(coalesce(p_notes, '')), '');
  v_share_sum bigint := 0;
  v_share_count int := 0;
  v_item jsonb;
  v_share_uid uuid;
  v_share_paise bigint;
  v_split_method text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_existing
  FROM public.party_expenses
  WHERE id = p_expense_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Expense not found';
  END IF;

  IF NOT public.can_edit_party_expense(p_expense_id, v_uid) THEN
    RAISE EXCEPTION 'You do not have permission to edit this expense';
  END IF;

  IF char_length(v_clean_title) < 1 OR char_length(v_clean_title) > 100 THEN
    RAISE EXCEPTION 'Expense title must be between 1 and 100 characters';
  END IF;

  IF p_total_paise IS NULL OR p_total_paise <= 0 THEN
    RAISE EXCEPTION 'Expense total must be greater than zero';
  END IF;

  IF NOT public.is_party_member(v_existing.party_id, p_payer_id) THEN
    RAISE EXCEPTION 'Payer must be an active member of this Party';
  END IF;

  IF p_shares IS NULL OR jsonb_typeof(p_shares) <> 'array' OR jsonb_array_length(p_shares) = 0 THEN
    RAISE EXCEPTION 'At least one participant share is required';
  END IF;

  UPDATE public.party_expenses
  SET
    title = v_clean_title,
    total_paise = p_total_paise,
    payer_id = p_payer_id,
    occurred_at = p_occurred_at,
    notes = v_clean_notes
  WHERE id = p_expense_id;

  DELETE FROM public.expense_shares WHERE expense_id = p_expense_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_shares)
  LOOP
    v_share_uid := (v_item->>'userId')::uuid;
    v_share_paise := (v_item->>'sharePaise')::bigint;
    v_split_method := coalesce(v_item->>'splitMethod', 'equal');

    IF NOT public.is_party_member(v_existing.party_id, v_share_uid) THEN
      RAISE EXCEPTION 'All split participants must be active Party members';
    END IF;

    IF v_share_paise IS NULL OR v_share_paise < 0 THEN
      RAISE EXCEPTION 'Share amounts cannot be negative';
    END IF;

    IF v_split_method NOT IN ('equal', 'fixed', 'percentage') THEN
      RAISE EXCEPTION 'Invalid split method';
    END IF;

    INSERT INTO public.expense_shares (expense_id, user_id, share_paise, split_method)
    VALUES (p_expense_id, v_share_uid, v_share_paise, v_split_method);

    v_share_sum := v_share_sum + v_share_paise;
    v_share_count := v_share_count + 1;
  END LOOP;

  IF v_share_count = 0 OR v_share_sum <> p_total_paise THEN
    RAISE EXCEPTION 'Sum of shares (%) must equal total (%) exactly', v_share_sum, p_total_paise;
  END IF;

  INSERT INTO public.party_activity_logs (party_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    v_existing.party_id,
    v_uid,
    'expense.updated',
    'party_expense',
    p_expense_id,
    jsonb_build_object(
      'title', v_clean_title,
      'previous_total_paise', v_existing.total_paise,
      'total_paise', p_total_paise
    )
  );
END;
$$;

-- Atomic RPC: Archive / Restore Expense + Audit Log
CREATE OR REPLACE FUNCTION public.archive_party_expense(
  p_expense_id uuid,
  p_archive boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_existing public.party_expenses%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_existing
  FROM public.party_expenses
  WHERE id = p_expense_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Expense not found';
  END IF;

  IF NOT public.can_edit_party_expense(p_expense_id, v_uid) THEN
    RAISE EXCEPTION 'You do not have permission to archive this expense';
  END IF;

  UPDATE public.party_expenses
  SET archived_at = CASE WHEN p_archive THEN timezone('utc', now()) ELSE NULL END
  WHERE id = p_expense_id;

  INSERT INTO public.party_activity_logs (party_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    v_existing.party_id,
    v_uid,
    CASE WHEN p_archive THEN 'expense.archived' ELSE 'expense.restored' END,
    'party_expense',
    p_expense_id,
    jsonb_build_object('title', v_existing.title, 'total_paise', v_existing.total_paise)
  );
END;
$$;

-- Explicit table & function privileges
GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT SELECT ON TABLE public.party_expenses, public.expense_shares TO authenticated;
GRANT ALL ON TABLE public.party_expenses, public.expense_shares TO service_role;

GRANT EXECUTE ON FUNCTION public.can_add_party_expense(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_edit_party_expense(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_party_expense_with_shares(uuid, text, bigint, uuid, date, text, jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_party_expense_with_shares(uuid, text, bigint, uuid, date, text, jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.archive_party_expense(uuid, boolean) TO authenticated, service_role;

-- Row Level Security: default-deny, active members can view
ALTER TABLE public.party_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_shares ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Active party members can read party expenses" ON public.party_expenses;
CREATE POLICY "Active party members can read party expenses"
  ON public.party_expenses
  FOR SELECT
  TO authenticated
  USING (public.is_party_member(party_id, auth.uid()));

DROP POLICY IF EXISTS "Active party members can read expense shares" ON public.expense_shares;
CREATE POLICY "Active party members can read expense shares"
  ON public.expense_shares
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.party_expenses pe
      WHERE pe.id = expense_shares.expense_id
        AND public.is_party_member(pe.party_id, auth.uid())
    )
  );
