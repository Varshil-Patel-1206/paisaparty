-- PaisaParty M4.1 Multi-Payer Expenses Migration
-- Allows multiple members to contribute to paying a single shared expense.

CREATE TABLE IF NOT EXISTS public.expense_payers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_id uuid NOT NULL REFERENCES public.party_expenses(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  paid_paise bigint NOT NULL CHECK (paid_paise > 0),
  CONSTRAINT expense_payers_expense_user_unique UNIQUE (expense_id, user_id)
);

CREATE INDEX IF NOT EXISTS expense_payers_expense_idx
  ON public.expense_payers (expense_id);

CREATE INDEX IF NOT EXISTS expense_payers_user_idx
  ON public.expense_payers (user_id);

-- Backfill existing single-payer expenses into expense_payers
INSERT INTO public.expense_payers (expense_id, user_id, paid_paise)
SELECT id, payer_id, total_paise
FROM public.party_expenses
ON CONFLICT (expense_id, user_id) DO NOTHING;

-- Explicit privileges + RLS
GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT SELECT ON TABLE public.expense_payers TO authenticated;
GRANT ALL ON TABLE public.expense_payers TO service_role;

ALTER TABLE public.expense_payers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Active party members can read expense payers" ON public.expense_payers;
CREATE POLICY "Active party members can read expense payers"
  ON public.expense_payers
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.party_expenses pe
      WHERE pe.id = expense_payers.expense_id
        AND public.is_party_member(pe.party_id, auth.uid())
    )
  );

-- Replace 7-arg RPCs cleanly with 8-arg RPCs supporting optional p_payers jsonb
DROP FUNCTION IF EXISTS public.create_party_expense_with_shares(uuid, text, bigint, uuid, date, text, jsonb);
DROP FUNCTION IF EXISTS public.update_party_expense_with_shares(uuid, text, bigint, uuid, date, text, jsonb);

CREATE OR REPLACE FUNCTION public.create_party_expense_with_shares(
  p_party_id uuid,
  p_title text,
  p_total_paise bigint,
  p_payer_id uuid,
  p_occurred_at date,
  p_notes text,
  p_shares jsonb,
  p_payers jsonb DEFAULT NULL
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
  v_payer_sum bigint := 0;
  v_primary_payer_id uuid := p_payer_id;
  v_max_paid bigint := -1;
  v_item jsonb;
  v_share_uid uuid;
  v_share_paise bigint;
  v_split_method text;
  v_payer_uid uuid;
  v_paid_paise bigint;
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

  IF p_shares IS NULL OR jsonb_typeof(p_shares) <> 'array' OR jsonb_array_length(p_shares) = 0 THEN
    RAISE EXCEPTION 'At least one participant share is required';
  END IF;

  -- Determine primary payer if multi-payer array provided
  IF p_payers IS NOT NULL THEN
    IF jsonb_typeof(p_payers) <> 'array' OR jsonb_array_length(p_payers) = 0 THEN
      RAISE EXCEPTION 'At least one payer is required';
    END IF;
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_payers)
    LOOP
      v_payer_uid := (v_item->>'userId')::uuid;
      v_paid_paise := (v_item->>'paidPaise')::bigint;
      IF NOT public.is_party_member(p_party_id, v_payer_uid) THEN
        RAISE EXCEPTION 'All payers must be active Party members';
      END IF;
      IF v_paid_paise IS NULL OR v_paid_paise <= 0 THEN
        RAISE EXCEPTION 'Each payer amount must be positive';
      END IF;
      v_payer_sum := v_payer_sum + v_paid_paise;
      IF v_paid_paise > v_max_paid THEN
        v_max_paid := v_paid_paise;
        v_primary_payer_id := v_payer_uid;
      END IF;
    END LOOP;
    IF v_payer_sum <> p_total_paise THEN
      RAISE EXCEPTION 'Sum of payer amounts (%) must equal total (%) exactly', v_payer_sum, p_total_paise;
    END IF;
  ELSE
    IF NOT public.is_party_member(p_party_id, p_payer_id) THEN
      RAISE EXCEPTION 'Payer must be an active member of this Party';
    END IF;
  END IF;

  INSERT INTO public.party_expenses (
    party_id, title, total_paise, currency, payer_id, created_by, occurred_at, notes
  )
  VALUES (
    p_party_id, v_clean_title, p_total_paise, 'INR', v_primary_payer_id, v_uid, p_occurred_at, v_clean_notes
  )
  RETURNING id INTO v_expense_id;

  IF p_payers IS NOT NULL THEN
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_payers)
    LOOP
      INSERT INTO public.expense_payers (expense_id, user_id, paid_paise)
      VALUES (v_expense_id, (v_item->>'userId')::uuid, (v_item->>'paidPaise')::bigint);
    END LOOP;
  ELSE
    INSERT INTO public.expense_payers (expense_id, user_id, paid_paise)
    VALUES (v_expense_id, p_payer_id, p_total_paise);
  END IF;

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

CREATE OR REPLACE FUNCTION public.update_party_expense_with_shares(
  p_expense_id uuid,
  p_title text,
  p_total_paise bigint,
  p_payer_id uuid,
  p_occurred_at date,
  p_notes text,
  p_shares jsonb,
  p_payers jsonb DEFAULT NULL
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
  v_payer_sum bigint := 0;
  v_primary_payer_id uuid := p_payer_id;
  v_max_paid bigint := -1;
  v_item jsonb;
  v_share_uid uuid;
  v_share_paise bigint;
  v_split_method text;
  v_payer_uid uuid;
  v_paid_paise bigint;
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

  IF p_shares IS NULL OR jsonb_typeof(p_shares) <> 'array' OR jsonb_array_length(p_shares) = 0 THEN
    RAISE EXCEPTION 'At least one participant share is required';
  END IF;

  IF p_payers IS NOT NULL THEN
    IF jsonb_typeof(p_payers) <> 'array' OR jsonb_array_length(p_payers) = 0 THEN
      RAISE EXCEPTION 'At least one payer is required';
    END IF;
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_payers)
    LOOP
      v_payer_uid := (v_item->>'userId')::uuid;
      v_paid_paise := (v_item->>'paidPaise')::bigint;
      IF NOT public.is_party_member(v_existing.party_id, v_payer_uid) THEN
        RAISE EXCEPTION 'All payers must be active Party members';
      END IF;
      IF v_paid_paise IS NULL OR v_paid_paise <= 0 THEN
        RAISE EXCEPTION 'Each payer amount must be positive';
      END IF;
      v_payer_sum := v_payer_sum + v_paid_paise;
      IF v_paid_paise > v_max_paid THEN
        v_max_paid := v_paid_paise;
        v_primary_payer_id := v_payer_uid;
      END IF;
    END LOOP;
    IF v_payer_sum <> p_total_paise THEN
      RAISE EXCEPTION 'Sum of payer amounts (%) must equal total (%) exactly', v_payer_sum, p_total_paise;
    END IF;
  ELSE
    IF NOT public.is_party_member(v_existing.party_id, p_payer_id) THEN
      RAISE EXCEPTION 'Payer must be an active member of this Party';
    END IF;
  END IF;

  UPDATE public.party_expenses
  SET
    title = v_clean_title,
    total_paise = p_total_paise,
    payer_id = v_primary_payer_id,
    occurred_at = p_occurred_at,
    notes = v_clean_notes
  WHERE id = p_expense_id;

  DELETE FROM public.expense_payers WHERE expense_id = p_expense_id;

  IF p_payers IS NOT NULL THEN
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_payers)
    LOOP
      INSERT INTO public.expense_payers (expense_id, user_id, paid_paise)
      VALUES (p_expense_id, (v_item->>'userId')::uuid, (v_item->>'paidPaise')::bigint);
    END LOOP;
  ELSE
    INSERT INTO public.expense_payers (expense_id, user_id, paid_paise)
    VALUES (p_expense_id, p_payer_id, p_total_paise);
  END IF;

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

GRANT EXECUTE ON FUNCTION public.create_party_expense_with_shares(uuid, text, bigint, uuid, date, text, jsonb, jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_party_expense_with_shares(uuid, text, bigint, uuid, date, text, jsonb, jsonb) TO authenticated, service_role;
