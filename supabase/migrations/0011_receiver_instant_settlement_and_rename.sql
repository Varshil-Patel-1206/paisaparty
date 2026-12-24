-- PaisaParty M9: Instant Receiver-Recorded Settlements & Owner Rename Support
-- Rule:
--   - If the RECEIVER records a settlement (confirming they received money from payer):
--     mark status = 'confirmed' immediately with NO approval request to the payer.
--   - If the PAYER (or a 3rd member) records a settlement:
--     mark status = 'pending' and ask ONLY the receiver to confirm they got the money.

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
  v_is_receiver_recording boolean := false;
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

  v_is_receiver_recording := (v_uid = p_receiver_id);

  INSERT INTO public.settlements (
    party_id, payer_id, receiver_id, amount_paise, currency, status,
    idempotency_key, settled_at, note, created_by
  )
  VALUES (
    p_party_id,
    p_payer_id,
    p_receiver_id,
    p_amount_paise,
    'INR',
    CASE WHEN v_is_receiver_recording THEN 'confirmed' ELSE 'pending' END,
    v_clean_key,
    p_settled_at,
    v_clean_note,
    v_uid
  )
  ON CONFLICT (party_id, idempotency_key) DO NOTHING
  RETURNING id INTO v_settlement_id;

  IF v_settlement_id IS NULL THEN
    SELECT id INTO v_settlement_id
    FROM public.settlements
    WHERE party_id = p_party_id AND idempotency_key = v_clean_key;
    RETURN v_settlement_id;
  END IF;

  IF v_is_receiver_recording THEN
    -- Receiver is confirming their own money arrived -> instant confirmation, no approval needed
    INSERT INTO public.party_activity_logs (party_id, actor_id, action, entity_type, entity_id, metadata)
    VALUES (
      p_party_id,
      v_uid,
      'settlement.confirmed',
      'settlement',
      v_settlement_id,
      jsonb_build_object(
        'payer_id', p_payer_id,
        'receiver_id', p_receiver_id,
        'amount_paise', p_amount_paise,
        'instant', true
      )
    );
  ELSE
    -- Payer or third member recorded -> ask ONLY the receiver to confirm they got the money
    INSERT INTO public.settlement_approvals (settlement_id, user_id, decision)
    VALUES (v_settlement_id, p_receiver_id, 'pending')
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
        'approver_id', p_receiver_id
      )
    );
  END IF;

  RETURN v_settlement_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.record_party_settlement(uuid, uuid, uuid, bigint, date, text, text) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
