-- PaisaParty M8: Multi-owner Delete Approvals + Receiver-Only Settlement Confirmation
-- Self-contained & idempotent: safe to run even if 0008 or 0009 were not executed earlier.

-- ============================================================
-- 1. Foundations from 0008 (Multi-Owner & Delete Policies)
-- ============================================================
CREATE OR REPLACE FUNCTION public.is_party_owner(p_party_id uuid, p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.party_members pm
    WHERE pm.party_id = p_party_id
      AND pm.user_id = p_user_id
      AND pm.role = 'owner'
      AND pm.status = 'active'
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_party_owner(uuid, uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "Only owner can update party settings" ON public.parties;
CREATE POLICY "Only owner can update party settings"
  ON public.parties
  FOR UPDATE
  TO authenticated
  USING (public.is_party_owner(id, auth.uid()))
  WITH CHECK (public.is_party_owner(id, auth.uid()));

GRANT DELETE ON TABLE public.parties TO authenticated;

DROP POLICY IF EXISTS "Only owner can delete party" ON public.parties;
CREATE POLICY "Only owner can delete party"
  ON public.parties
  FOR DELETE
  TO authenticated
  USING (owner_id = auth.uid() OR public.is_party_owner(id, auth.uid()));

DROP POLICY IF EXISTS "Authorized managers can update member roles or status" ON public.party_members;
CREATE POLICY "Authorized managers can update member roles or status"
  ON public.party_members
  FOR UPDATE
  TO authenticated
  USING (
    public.can_manage_party_members(party_id, auth.uid())
    OR (user_id = auth.uid() AND role <> 'owner')
  )
  WITH CHECK (
    (public.can_manage_party_members(party_id, auth.uid()) AND role <> 'owner')
    OR (user_id = auth.uid() AND role <> 'owner' AND status = 'left')
  );

CREATE OR REPLACE FUNCTION public.set_party_co_owner(
  p_party_id uuid,
  p_target_user_id uuid,
  p_make_owner boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_party public.parties%ROWTYPE;
  v_target_role text;
  v_other_owner_id uuid;
  v_target_username text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_party FROM public.parties WHERE id = p_party_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Party not found'; END IF;
  IF v_party.status <> 'active' THEN RAISE EXCEPTION 'Archived Parties are read-only'; END IF;
  IF NOT public.is_party_owner(p_party_id, v_uid) THEN
    RAISE EXCEPTION 'Only an Owner can manage Party ownership';
  END IF;

  SELECT pm.role, pr.username
  INTO v_target_role, v_target_username
  FROM public.party_members pm
  LEFT JOIN public.profiles pr ON pr.id = pm.user_id
  WHERE pm.party_id = p_party_id AND pm.user_id = p_target_user_id AND pm.status = 'active'
  FOR UPDATE OF pm;

  IF NOT FOUND THEN RAISE EXCEPTION 'Target user must be an active member of this Party'; END IF;

  IF p_make_owner THEN
    IF v_target_role = 'owner' THEN RETURN; END IF;
    UPDATE public.party_members
    SET role = 'owner'
    WHERE party_id = p_party_id AND user_id = p_target_user_id AND status = 'active';

    INSERT INTO public.party_activity_logs (party_id, actor_id, action, entity_type, entity_id, metadata)
    VALUES (p_party_id, v_uid, 'party.owner_added', 'party_member', p_target_user_id,
      jsonb_build_object('username', coalesce(v_target_username, '')));
  ELSE
    IF v_target_role <> 'owner' THEN RETURN; END IF;
    SELECT user_id INTO v_other_owner_id
    FROM public.party_members
    WHERE party_id = p_party_id AND status = 'active' AND role = 'owner' AND user_id <> p_target_user_id
    ORDER BY joined_at ASC LIMIT 1;

    IF v_other_owner_id IS NULL THEN
      RAISE EXCEPTION 'A Party must keep at least one Owner';
    END IF;

    IF v_party.owner_id = p_target_user_id THEN
      UPDATE public.parties SET owner_id = v_other_owner_id WHERE id = p_party_id;
    END IF;

    UPDATE public.party_members
    SET role = 'admin'
    WHERE party_id = p_party_id AND user_id = p_target_user_id AND status = 'active';

    INSERT INTO public.party_activity_logs (party_id, actor_id, action, entity_type, entity_id, metadata)
    VALUES (p_party_id, v_uid, 'party.owner_removed', 'party_member', p_target_user_id,
      jsonb_build_object('username', coalesce(v_target_username, '')));
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.set_party_co_owner(uuid, uuid, boolean) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.transfer_party_ownership(
  p_party_id uuid,
  p_new_owner_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_party public.parties%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  SELECT * INTO v_party FROM public.parties WHERE id = p_party_id FOR UPDATE;
  IF NOT FOUND OR NOT public.is_party_owner(p_party_id, v_uid) THEN
    RAISE EXCEPTION 'Only an active Owner can transfer ownership';
  END IF;
  IF p_new_owner_id = v_uid THEN
    RAISE EXCEPTION 'Choose another active member to transfer ownership';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.party_members
    WHERE party_id = p_party_id AND user_id = p_new_owner_id AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'Target user must be an active member of this Party';
  END IF;

  IF v_party.owner_id = v_uid THEN
    UPDATE public.parties SET owner_id = p_new_owner_id WHERE id = p_party_id;
  END IF;

  UPDATE public.party_members SET role = 'owner'
  WHERE party_id = p_party_id AND user_id = p_new_owner_id AND status = 'active';

  UPDATE public.party_members SET role = 'admin'
  WHERE party_id = p_party_id AND user_id = v_uid AND status = 'active';

  INSERT INTO public.party_activity_logs (party_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES (p_party_id, v_uid, 'party.ownership_transferred', 'party', p_party_id,
    jsonb_build_object('new_owner_id', p_new_owner_id));
END;
$$;

GRANT EXECUTE ON FUNCTION public.transfer_party_ownership(uuid, uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.leave_party_member(p_party_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_party public.parties%ROWTYPE;
  v_my_role text;
  v_other_owner_id uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  SELECT * INTO v_party FROM public.parties WHERE id = p_party_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Party not found'; END IF;
  IF v_party.status <> 'active' THEN RAISE EXCEPTION 'Archived Parties are read-only'; END IF;

  SELECT role INTO v_my_role
  FROM public.party_members
  WHERE party_id = p_party_id AND user_id = v_uid AND status = 'active'
  FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'You are not an active member of this Party'; END IF;

  IF v_my_role = 'owner' THEN
    SELECT user_id INTO v_other_owner_id
    FROM public.party_members
    WHERE party_id = p_party_id AND user_id <> v_uid AND role = 'owner' AND status = 'active'
    ORDER BY joined_at ASC LIMIT 1;

    IF v_other_owner_id IS NULL THEN
      RAISE EXCEPTION 'You are the only Owner. Add another Owner or delete the Party instead.';
    END IF;

    IF v_party.owner_id = v_uid THEN
      UPDATE public.parties SET owner_id = v_other_owner_id WHERE id = p_party_id;
    END IF;
  END IF;

  UPDATE public.party_members
  SET status = 'left', role = CASE WHEN role = 'owner' THEN 'admin' ELSE role END
  WHERE party_id = p_party_id AND user_id = v_uid;

  INSERT INTO public.party_activity_logs (party_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES (p_party_id, v_uid, 'member.left', 'party_member', v_uid, '{}'::jsonb);
END;
$$;

GRANT EXECUTE ON FUNCTION public.leave_party_member(uuid) TO authenticated, service_role;

-- ============================================================
-- 2. Multi-Owner Party Delete Approval Workflow
--    - Single owner -> deletes immediately
--    - Multiple owners -> ALL active owners must approve
-- ============================================================
CREATE TABLE IF NOT EXISTS public.party_delete_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  party_id uuid NOT NULL REFERENCES public.parties(id) ON DELETE CASCADE,
  requested_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE UNIQUE INDEX IF NOT EXISTS party_delete_requests_one_pending_idx
  ON public.party_delete_requests (party_id)
  WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS public.party_delete_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES public.party_delete_requests(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  decision text NOT NULL DEFAULT 'pending' CHECK (decision IN ('pending', 'approved', 'rejected')),
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT party_delete_approvals_unique UNIQUE (request_id, user_id)
);

GRANT SELECT ON TABLE public.party_delete_requests TO authenticated;
GRANT ALL ON TABLE public.party_delete_requests TO service_role;
GRANT SELECT ON TABLE public.party_delete_approvals TO authenticated;
GRANT ALL ON TABLE public.party_delete_approvals TO service_role;

ALTER TABLE public.party_delete_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.party_delete_approvals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Active party members can read delete requests" ON public.party_delete_requests;
CREATE POLICY "Active party members can read delete requests"
  ON public.party_delete_requests
  FOR SELECT
  TO authenticated
  USING (public.is_party_member(party_id, auth.uid()));

DROP POLICY IF EXISTS "Active party members can read delete approvals" ON public.party_delete_approvals;
CREATE POLICY "Active party members can read delete approvals"
  ON public.party_delete_approvals
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.party_delete_requests r
      WHERE r.id = party_delete_approvals.request_id
        AND public.is_party_member(r.party_id, auth.uid())
    )
  );

-- Replace delete_party RPC (drop old void return signature safely first)
DROP FUNCTION IF EXISTS public.delete_party(uuid);
CREATE OR REPLACE FUNCTION public.delete_party(p_party_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_owner_count integer := 0;
  v_request_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.is_party_owner(p_party_id, v_uid) THEN
    RAISE EXCEPTION 'Only an Owner can delete this Party';
  END IF;

  SELECT count(*)::integer INTO v_owner_count
  FROM public.party_members
  WHERE party_id = p_party_id
    AND role = 'owner'
    AND status = 'active';

  -- Sole owner: delete immediately
  IF v_owner_count <= 1 THEN
    DELETE FROM public.parties WHERE id = p_party_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Party not found';
    END IF;
    RETURN 'deleted';
  END IF;

  -- Multiple owners: create or reuse a unanimous delete request
  SELECT id INTO v_request_id
  FROM public.party_delete_requests
  WHERE party_id = p_party_id
    AND status = 'pending'
  LIMIT 1;

  IF v_request_id IS NULL THEN
    INSERT INTO public.party_delete_requests (party_id, requested_by, status)
    VALUES (p_party_id, v_uid, 'pending')
    RETURNING id INTO v_request_id;

    INSERT INTO public.party_delete_approvals (request_id, user_id, decision, decided_at)
    SELECT
      v_request_id,
      pm.user_id,
      CASE WHEN pm.user_id = v_uid THEN 'approved' ELSE 'pending' END,
      CASE WHEN pm.user_id = v_uid THEN timezone('utc', now()) ELSE NULL END
    FROM public.party_members pm
    WHERE pm.party_id = p_party_id
      AND pm.role = 'owner'
      AND pm.status = 'active';

    INSERT INTO public.party_activity_logs (party_id, actor_id, action, entity_type, entity_id, metadata)
    VALUES (
      p_party_id,
      v_uid,
      'party.delete_requested',
      'party',
      p_party_id,
      jsonb_build_object('owners_required', v_owner_count)
    );
  END IF;

  RETURN 'pending_approval';
END;
$$;

GRANT EXECUTE ON FUNCTION public.delete_party(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.respond_to_party_delete(
  p_request_id uuid,
  p_approve boolean
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_req public.party_delete_requests%ROWTYPE;
  v_remaining integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_req
  FROM public.party_delete_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Delete request not found';
  END IF;

  IF NOT public.is_party_owner(v_req.party_id, v_uid) THEN
    RAISE EXCEPTION 'Only an active Owner can respond to delete requests';
  END IF;

  IF v_req.status <> 'pending' THEN
    RETURN v_req.status;
  END IF;

  -- Ensure caller has an approval row (handles newly promoted co-owner)
  INSERT INTO public.party_delete_approvals (request_id, user_id, decision, decided_at)
  VALUES (
    p_request_id,
    v_uid,
    CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,
    timezone('utc', now())
  )
  ON CONFLICT (request_id, user_id)
  DO UPDATE SET
    decision = EXCLUDED.decision,
    decided_at = EXCLUDED.decided_at;

  IF NOT p_approve THEN
    UPDATE public.party_delete_requests
    SET status = 'rejected'
    WHERE id = p_request_id;

    INSERT INTO public.party_activity_logs (party_id, actor_id, action, entity_type, entity_id, metadata)
    VALUES (v_req.party_id, v_uid, 'party.delete_rejected', 'party', v_req.party_id, '{}'::jsonb);

    RETURN 'rejected';
  END IF;

  -- Count active owners who have NOT approved yet
  SELECT count(*)::integer INTO v_remaining
  FROM public.party_members pm
  LEFT JOIN public.party_delete_approvals da
    ON da.request_id = p_request_id AND da.user_id = pm.user_id
  WHERE pm.party_id = v_req.party_id
    AND pm.role = 'owner'
    AND pm.status = 'active'
    AND coalesce(da.decision, 'pending') <> 'approved';

  IF v_remaining = 0 THEN
    DELETE FROM public.parties WHERE id = v_req.party_id;
    RETURN 'deleted';
  END IF;

  INSERT INTO public.party_activity_logs (party_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    v_req.party_id,
    v_uid,
    'party.delete_approved',
    'party',
    v_req.party_id,
    jsonb_build_object('remaining_owners', v_remaining)
  );

  RETURN 'pending';
END;
$$;

GRANT EXECUTE ON FUNCTION public.respond_to_party_delete(uuid, boolean) TO authenticated, service_role;

-- ============================================================
-- 3. Settlement Approval: ONLY Counterparty Approves
--    - Payer records payment -> Receiver approves "I got the money"
--    - Receiver records payment -> Payer approves "I paid"
--    - Third member records -> Receiver approves "I got the money"
-- ============================================================
ALTER TABLE public.settlements
  DROP CONSTRAINT IF EXISTS settlements_status_check;

ALTER TABLE public.settlements
  ADD CONSTRAINT settlements_status_check
  CHECK (status IN ('pending', 'reported', 'confirmed', 'rejected', 'reversed'));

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
  v_approver_id uuid;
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

  -- Direct counterparty confirmation:
  -- If receiver logged it themselves -> payer must confirm.
  -- Otherwise (payer or third member logged it) -> receiver must confirm they got the money.
  v_approver_id := CASE
    WHEN v_uid = p_receiver_id THEN p_payer_id
    ELSE p_receiver_id
  END;

  INSERT INTO public.settlement_approvals (settlement_id, user_id, decision)
  VALUES (v_settlement_id, v_approver_id, 'pending')
  ON CONFLICT (settlement_id, user_id) DO NOTHING;

  INSERT INTO public.party_activity_logs (party_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    p_party_id,
    v_uid,
    'settlement.requested',
    'settlement',
    v_settlement_id,
    jsonb_build_object(
      'payer_id', p_payer_id,
      'receiver_id', p_receiver_id,
      'amount_paise', p_amount_paise,
      'approver_id', v_approver_id
    )
  );

  RETURN v_settlement_id;
END;
$$;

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
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;

  SELECT * INTO v_st FROM public.settlements WHERE id = p_settlement_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Settlement not found'; END IF;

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
    RAISE EXCEPTION 'Only the confirming member can approve or decline this settlement';
  END IF;

  UPDATE public.settlement_approvals
  SET
    decision = CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,
    decided_at = timezone('utc', now())
  WHERE settlement_id = p_settlement_id AND user_id = v_uid;

  IF NOT p_approve THEN
    UPDATE public.settlements SET status = 'rejected' WHERE id = p_settlement_id;
    INSERT INTO public.party_activity_logs (party_id, actor_id, action, entity_type, entity_id, metadata)
    VALUES (v_st.party_id, v_uid, 'settlement.rejected', 'settlement', p_settlement_id,
      jsonb_build_object('amount_paise', v_st.amount_paise));
    RETURN 'rejected';
  END IF;

  SELECT count(*)::integer INTO v_pending_left
  FROM public.settlement_approvals
  WHERE settlement_id = p_settlement_id AND decision = 'pending';

  IF v_pending_left = 0 THEN
    UPDATE public.settlements SET status = 'confirmed' WHERE id = p_settlement_id;
    INSERT INTO public.party_activity_logs (party_id, actor_id, action, entity_type, entity_id, metadata)
    VALUES (v_st.party_id, v_uid, 'settlement.confirmed', 'settlement', p_settlement_id,
      jsonb_build_object('amount_paise', v_st.amount_paise));
    RETURN 'confirmed';
  END IF;

  RETURN 'pending';
END;
$$;

GRANT EXECUTE ON FUNCTION public.record_party_settlement(uuid, uuid, uuid, bigint, date, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.respond_to_settlement(uuid, boolean) TO authenticated, service_role;

-- Refresh PostgREST schema cache immediately
NOTIFY pgrst, 'reload schema';
