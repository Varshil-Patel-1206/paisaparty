-- PaisaParty M7 Settlement Approval Workflow
-- New settlements remain 'pending' until other active split members approve.

-- 1. Expand settlements status constraint to support pending & rejected
ALTER TABLE public.settlements
  DROP CONSTRAINT IF EXISTS settlements_status_check;

ALTER TABLE public.settlements
  ADD CONSTRAINT settlements_status_check
  CHECK (status IN ('pending', 'reported', 'confirmed', 'rejected', 'reversed'));

-- 2. Track per-member approvals for each pending settlement
CREATE TABLE IF NOT EXISTS public.settlement_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  settlement_id uuid NOT NULL REFERENCES public.settlements(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  decision text NOT NULL DEFAULT 'pending' CHECK (decision IN ('pending', 'approved', 'rejected')),
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT settlement_approvals_unique UNIQUE (settlement_id, user_id)
);

CREATE INDEX IF NOT EXISTS settlement_approvals_settlement_idx
  ON public.settlement_approvals (settlement_id);

CREATE INDEX IF NOT EXISTS settlement_approvals_user_pending_idx
  ON public.settlement_approvals (user_id, settlement_id)
  WHERE decision = 'pending';

GRANT SELECT ON TABLE public.settlement_approvals TO authenticated;
GRANT ALL ON TABLE public.settlement_approvals TO service_role;

ALTER TABLE public.settlement_approvals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Active party members can read settlement approvals" ON public.settlement_approvals;
CREATE POLICY "Active party members can read settlement approvals"
  ON public.settlement_approvals
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.settlements s
      WHERE s.id = settlement_approvals.settlement_id
        AND public.is_party_member(s.party_id, auth.uid())
    )
  );

-- 3. Update record_party_settlement RPC:
--    Inserts new settlements as 'pending' and asks permission from other members included in active splits.
CREATE OR REPLACE FUNCTION public.record_party_settlement(
  p_party_id uuid,
  p_payer_id uuid,
  p_receiver_id uuid,
  p_amount_paise bigint,
  p_settled_at date,
  p_note text,
  p_idempotency_key text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_role text;
  v_party_status text;
  v_clean_note text := nullif(trim(coalesce(p_note, '')), '');
  v_clean_key text := trim(coalesce(p_idempotency_key, ''));
  v_settlement_id uuid;
  v_inserted_new boolean := false;
  v_approver_count integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT p.status, pm.role
  INTO v_party_status, v_role
  FROM public.parties p
  JOIN public.party_members pm ON pm.party_id = p.id AND pm.user_id = v_uid
  WHERE p.id = p_party_id AND pm.status = 'active';

  IF v_role IS NULL OR v_party_status <> 'active' OR v_role NOT IN ('owner', 'admin', 'member') THEN
    RAISE EXCEPTION 'You do not have permission to record settlements in this Party';
  END IF;

  IF p_payer_id = p_receiver_id THEN
    RAISE EXCEPTION 'Payer and receiver must be different members';
  END IF;

  IF NOT public.is_party_member(p_party_id, p_payer_id) OR NOT public.is_party_member(p_party_id, p_receiver_id) THEN
    RAISE EXCEPTION 'Both payer and receiver must be active Party members';
  END IF;

  IF p_amount_paise IS NULL OR p_amount_paise <= 0 THEN
    RAISE EXCEPTION 'Settlement amount must be greater than zero';
  END IF;

  IF char_length(v_clean_key) < 8 THEN
    RAISE EXCEPTION 'Valid idempotency key is required';
  END IF;

  INSERT INTO public.settlements (
    party_id, payer_id, receiver_id, amount_paise, currency, status,
    idempotency_key, settled_at, note, created_by
  )
  VALUES (
    p_party_id, p_payer_id, p_receiver_id, p_amount_paise, 'INR', 'pending',
    v_clean_key, p_settled_at, v_clean_note, v_uid
  )
  ON CONFLICT (party_id, idempotency_key) DO NOTHING
  RETURNING id INTO v_settlement_id;

  IF v_settlement_id IS NULL THEN
    SELECT id INTO v_settlement_id
    FROM public.settlements
    WHERE party_id = p_party_id AND idempotency_key = v_clean_key;
    RETURN v_settlement_id;
  END IF;

  v_inserted_new := true;

  -- Require approval from other active split participants (plus payer/receiver if not the creator)
  INSERT INTO public.settlement_approvals (settlement_id, user_id, decision)
  SELECT DISTINCT v_settlement_id, participant_id, 'pending'
  FROM (
    -- Counterparties directly involved in this settlement
    SELECT p_payer_id AS participant_id
    UNION
    SELECT p_receiver_id AS participant_id
    UNION
    -- Other active members included in active expense splits or payments in this Party
    SELECT es.user_id AS participant_id
    FROM public.expense_shares es
    JOIN public.party_expenses pe ON pe.id = es.expense_id
    WHERE pe.party_id = p_party_id
      AND pe.archived_at IS NULL
    UNION
    SELECT ep.user_id AS participant_id
    FROM public.expense_payers ep
    JOIN public.party_expenses pe ON pe.id = ep.expense_id
    WHERE pe.party_id = p_party_id
      AND pe.archived_at IS NULL
  ) candidates
  JOIN public.party_members pm
    ON pm.party_id = p_party_id
   AND pm.user_id = candidates.participant_id
   AND pm.status = 'active'
  WHERE candidates.participant_id <> v_uid;

  GET DIAGNOSTICS v_approver_count = ROW_COUNT;

  IF v_approver_count = 0 THEN
    -- Solo member fallback
    UPDATE public.settlements
    SET status = 'confirmed'
    WHERE id = v_settlement_id;
  END IF;

  IF v_inserted_new THEN
    INSERT INTO public.party_activity_logs (party_id, actor_id, action, entity_type, entity_id, metadata)
    VALUES (
      p_party_id,
      v_uid,
      CASE WHEN v_approver_count = 0 THEN 'settlement.recorded' ELSE 'settlement.requested' END,
      'settlement',
      v_settlement_id,
      jsonb_build_object(
        'payer_id', p_payer_id,
        'receiver_id', p_receiver_id,
        'amount_paise', p_amount_paise,
        'approvers_required', v_approver_count
      )
    );
  END IF;

  RETURN v_settlement_id;
END;
$$;

-- 4. Atomic RPC: Approve or Decline a pending settlement
CREATE OR REPLACE FUNCTION public.respond_to_settlement(
  p_settlement_id uuid,
  p_approve boolean
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_st public.settlements%ROWTYPE;
  v_party public.parties%ROWTYPE;
  v_pending_left integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_st
  FROM public.settlements
  WHERE id = p_settlement_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Settlement not found';
  END IF;

  SELECT * INTO v_party FROM public.parties WHERE id = v_st.party_id;
  IF v_party.status <> 'active' THEN
    RAISE EXCEPTION 'Archived Parties are read-only';
  END IF;

  IF NOT public.is_party_member(v_st.party_id, v_uid) THEN
    RAISE EXCEPTION 'Only active Party members can respond to settlements';
  END IF;

  IF v_st.status <> 'pending' THEN
    RETURN v_st.status;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.settlement_approvals
    WHERE settlement_id = p_settlement_id AND user_id = v_uid
  ) THEN
    RAISE EXCEPTION 'You are not listed as an approver for this settlement';
  END IF;

  UPDATE public.settlement_approvals
  SET
    decision = CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,
    decided_at = timezone('utc', now())
  WHERE settlement_id = p_settlement_id
    AND user_id = v_uid;

  IF NOT p_approve THEN
    UPDATE public.settlements
    SET status = 'rejected'
    WHERE id = p_settlement_id;

    INSERT INTO public.party_activity_logs (party_id, actor_id, action, entity_type, entity_id, metadata)
    VALUES (
      v_st.party_id,
      v_uid,
      'settlement.rejected',
      'settlement',
      p_settlement_id,
      jsonb_build_object('amount_paise', v_st.amount_paise)
    );

    RETURN 'rejected';
  END IF;

  SELECT count(*)::integer INTO v_pending_left
  FROM public.settlement_approvals
  WHERE settlement_id = p_settlement_id
    AND decision = 'pending';

  IF v_pending_left = 0 THEN
    UPDATE public.settlements
    SET status = 'confirmed'
    WHERE id = p_settlement_id;

    INSERT INTO public.party_activity_logs (party_id, actor_id, action, entity_type, entity_id, metadata)
    VALUES (
      v_st.party_id,
      v_uid,
      'settlement.confirmed',
      'settlement',
      p_settlement_id,
      jsonb_build_object('amount_paise', v_st.amount_paise)
    );

    RETURN 'confirmed';
  END IF;

  RETURN 'pending';
END;
$$;

GRANT EXECUTE ON FUNCTION public.record_party_settlement(uuid, uuid, uuid, bigint, date, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.respond_to_settlement(uuid, boolean) TO authenticated, service_role;
