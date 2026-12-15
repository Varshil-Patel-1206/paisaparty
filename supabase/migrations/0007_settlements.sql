-- PaisaParty M5 Manual Settlements Migration
-- Idempotent manual settlement tracking with audit-safe reversal.

CREATE TABLE IF NOT EXISTS public.settlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  party_id uuid NOT NULL REFERENCES public.parties(id) ON DELETE CASCADE,
  payer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  receiver_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  currency text NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  status text NOT NULL DEFAULT 'reported' CHECK (status IN ('reported', 'confirmed', 'reversed')),
  idempotency_key text NOT NULL,
  settled_at date NOT NULL,
  note text,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  reversed_at timestamptz,
  reversed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT settlements_distinct_parties CHECK (payer_id <> receiver_id),
  CONSTRAINT settlements_note_length CHECK (note IS NULL OR char_length(note) <= 240),
  CONSTRAINT settlements_party_idempotency_unique UNIQUE (party_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS settlements_party_settled_idx
  ON public.settlements (party_id, settled_at DESC, created_at DESC);

-- Atomic Idempotent RPC: Record Manual Settlement (SET-01, SET-04)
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

  -- Idempotent insert: if this submission key was already applied, return existing ID once
  INSERT INTO public.settlements (
    party_id, payer_id, receiver_id, amount_paise, currency, status,
    idempotency_key, settled_at, note, created_by
  )
  VALUES (
    p_party_id, p_payer_id, p_receiver_id, p_amount_paise, 'INR', 'reported',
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

  INSERT INTO public.party_activity_logs (party_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    p_party_id,
    v_uid,
    'settlement.recorded',
    'settlement',
    v_settlement_id,
    jsonb_build_object('payer_id', p_payer_id, 'receiver_id', p_receiver_id, 'amount_paise', p_amount_paise)
  );

  RETURN v_settlement_id;
END;
$$;

-- Atomic RPC: Audit-preserving Settlement Reversal
CREATE OR REPLACE FUNCTION public.reverse_party_settlement(
  p_settlement_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_st public.settlements%ROWTYPE;
  v_role text;
  v_party public.parties%ROWTYPE;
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

  IF v_st.status = 'reversed' THEN
    RETURN;
  END IF;

  SELECT * INTO v_party FROM public.parties WHERE id = v_st.party_id;
  v_role := public.get_party_role(v_st.party_id, v_uid);

  IF v_party.status <> 'active' OR v_role IS NULL OR NOT (
    v_role = 'owner'
    OR (v_role = 'admin' AND (v_st.created_by = v_uid OR v_party.admin_can_edit_any_expense = true))
    OR (v_role = 'member' AND v_st.created_by = v_uid)
  ) THEN
    RAISE EXCEPTION 'You do not have permission to reverse this settlement';
  END IF;

  UPDATE public.settlements
  SET status = 'reversed', reversed_at = timezone('utc', now()), reversed_by = v_uid
  WHERE id = p_settlement_id;

  INSERT INTO public.party_activity_logs (party_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    v_st.party_id,
    v_uid,
    'settlement.reversed',
    'settlement',
    p_settlement_id,
    jsonb_build_object('amount_paise', v_st.amount_paise)
  );
END;
$$;

GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT SELECT ON TABLE public.settlements TO authenticated;
GRANT ALL ON TABLE public.settlements TO service_role;
GRANT EXECUTE ON FUNCTION public.record_party_settlement(uuid, uuid, uuid, bigint, date, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reverse_party_settlement(uuid) TO authenticated, service_role;

ALTER TABLE public.settlements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Active party members can read settlements" ON public.settlements;
CREATE POLICY "Active party members can read settlements"
  ON public.settlements
  FOR SELECT
  TO authenticated
  USING (public.is_party_member(party_id, auth.uid()));
