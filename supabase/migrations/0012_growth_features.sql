-- PaisaParty M10: Growth & Experience Pack
-- Includes:
--   1. Profile UPI ID, Monthly Budget Cap, and Expo Push Token
--   2. Party Shareable Invite Token (QR Code / Link Join)
--   3. In-App Notifications Table + Automatic Triggers (Invites, Expenses, Settlements, Deletes)

-- ============================================================
-- 1. Profile fields: UPI ID, Monthly Budget, Push Token
-- ============================================================
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS upi_id text,
  ADD COLUMN IF NOT EXISTS monthly_budget_paise bigint,
  ADD COLUMN IF NOT EXISTS expo_push_token text;

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_monthly_budget_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_monthly_budget_check
  CHECK (monthly_budget_paise IS NULL OR monthly_budget_paise > 0);

-- ============================================================
-- 2. Party Shareable Invite Token (QR Code / Link Join)
-- ============================================================
ALTER TABLE public.parties
  ADD COLUMN IF NOT EXISTS invite_token text;

UPDATE public.parties
SET invite_token = encode(gen_random_bytes(8), 'hex')
WHERE invite_token IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS parties_invite_token_uidx
  ON public.parties (invite_token)
  WHERE invite_token IS NOT NULL;

CREATE OR REPLACE FUNCTION public.ensure_party_invite_token()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.invite_token IS NULL OR trim(NEW.invite_token) = '' THEN
    NEW.invite_token := encode(gen_random_bytes(8), 'hex');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS parties_set_invite_token ON public.parties;
CREATE TRIGGER parties_set_invite_token
  BEFORE INSERT ON public.parties
  FOR EACH ROW
  EXECUTE FUNCTION public.ensure_party_invite_token();

-- Safe preview RPC for /join/[token] (no private expense data exposed)
CREATE OR REPLACE FUNCTION public.get_party_invite_preview(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_party public.parties%ROWTYPE;
  v_count integer := 0;
  v_already_member boolean := false;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_party
  FROM public.parties
  WHERE invite_token = trim(coalesce(p_token, ''))
    AND status = 'active'
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT count(*)::integer INTO v_count
  FROM public.party_members
  WHERE party_id = v_party.id AND status = 'active';

  SELECT EXISTS (
    SELECT 1 FROM public.party_members
    WHERE party_id = v_party.id AND user_id = auth.uid() AND status = 'active'
  ) INTO v_already_member;

  RETURN jsonb_build_object(
    'id', v_party.id,
    'name', v_party.name,
    'description', v_party.description,
    'member_count', v_count,
    'already_member', v_already_member
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_party_invite_preview(text) TO authenticated, service_role;

-- Join Party immediately using a valid share token / QR code
CREATE OR REPLACE FUNCTION public.join_party_by_token(p_token text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_party public.parties%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_party
  FROM public.parties
  WHERE invite_token = trim(coalesce(p_token, ''))
    AND status = 'active'
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid or expired Party invite link';
  END IF;

  INSERT INTO public.party_members (party_id, user_id, role, status, joined_at)
  VALUES (v_party.id, v_uid, 'member', 'active', timezone('utc', now()))
  ON CONFLICT (party_id, user_id)
  DO UPDATE SET
    status = 'active',
    joined_at = CASE WHEN party_members.status = 'active' THEN party_members.joined_at ELSE timezone('utc', now()) END;

  INSERT INTO public.party_activity_logs (party_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    v_party.id,
    v_uid,
    'invitation.accepted',
    'party_member',
    v_uid,
    jsonb_build_object('role', 'member', 'via', 'qr_link')
  );

  RETURN v_party.id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.join_party_by_token(text) TO authenticated, service_role;

-- Regenerate QR/link token (Owners only)
CREATE OR REPLACE FUNCTION public.regenerate_party_invite_token(p_party_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_new_token text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.is_party_owner(p_party_id, v_uid) THEN
    RAISE EXCEPTION 'Only an Owner can reset the Party invite link';
  END IF;

  v_new_token := encode(gen_random_bytes(8), 'hex');
  UPDATE public.parties
  SET invite_token = v_new_token
  WHERE id = p_party_id;

  RETURN v_new_token;
END;
$$;

GRANT EXECUTE ON FUNCTION public.regenerate_party_invite_token(uuid) TO authenticated, service_role;

-- ============================================================
-- 3. Notifications Table + Automatic Triggers
-- ============================================================
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  party_id uuid REFERENCES public.parties(id) ON DELETE CASCADE,
  type text NOT NULL DEFAULT 'general' CHECK (
    type IN (
      'settlement_request',
      'settlement_confirmed',
      'party_invite',
      'expense_added',
      'delete_request',
      'general'
    )
  ),
  title text NOT NULL,
  body text NOT NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS notifications_user_created_idx
  ON public.notifications (user_id, created_at DESC);

GRANT SELECT, UPDATE ON TABLE public.notifications TO authenticated;
GRANT ALL ON TABLE public.notifications TO service_role;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own notifications" ON public.notifications;
CREATE POLICY "Users can read own notifications"
  ON public.notifications
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can update own notifications" ON public.notifications;
CREATE POLICY "Users can update own notifications"
  ON public.notifications
  FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Trigger: notify invited user on new Party invitation
CREATE OR REPLACE FUNCTION public.notify_on_invitation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_party_name text;
  v_inviter text;
BEGIN
  SELECT name INTO v_party_name FROM public.parties WHERE id = NEW.party_id;
  SELECT username INTO v_inviter FROM public.profiles WHERE id = NEW.inviter_id;

  INSERT INTO public.notifications (user_id, party_id, type, title, body)
  VALUES (
    NEW.invited_user_id,
    NEW.party_id,
    'party_invite',
    'New Party Invitation',
    format('@%s invited you to join "%s".', coalesce(v_inviter, 'someone'), coalesce(v_party_name, 'a Party'))
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_on_invitation ON public.invitations;
CREATE TRIGGER trg_notify_on_invitation
  AFTER INSERT ON public.invitations
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_on_invitation();

-- Trigger: notify other active Party members when a shared expense is added
CREATE OR REPLACE FUNCTION public.notify_on_party_expense()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_party_name text;
  v_actor text;
BEGIN
  SELECT name INTO v_party_name FROM public.parties WHERE id = NEW.party_id;
  SELECT username INTO v_actor FROM public.profiles WHERE id = NEW.created_by;

  INSERT INTO public.notifications (user_id, party_id, type, title, body)
  SELECT
    pm.user_id,
    NEW.party_id,
    'expense_added',
    coalesce(v_party_name, 'Party Expense'),
    format('@%s added "%s" (₹%s).', coalesce(v_actor, 'member'), NEW.title, to_char(NEW.total_paise / 100.0, 'FM999999990.00'))
  FROM public.party_members pm
  WHERE pm.party_id = NEW.party_id
    AND pm.status = 'active'
    AND pm.user_id <> NEW.created_by;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_on_party_expense ON public.party_expenses;
CREATE TRIGGER trg_notify_on_party_expense
  AFTER INSERT ON public.party_expenses
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_on_party_expense();

-- Trigger: notify receiver when settlement confirmation is requested
CREATE OR REPLACE FUNCTION public.notify_on_settlement_approval()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_st public.settlements%ROWTYPE;
  v_party_name text;
  v_payer text;
BEGIN
  IF NEW.decision <> 'pending' THEN
    RETURN NEW;
  END IF;

  SELECT * INTO v_st FROM public.settlements WHERE id = NEW.settlement_id;
  IF NOT FOUND THEN RETURN NEW; END IF;

  SELECT name INTO v_party_name FROM public.parties WHERE id = v_st.party_id;
  SELECT username INTO v_payer FROM public.profiles WHERE id = v_st.payer_id;

  INSERT INTO public.notifications (user_id, party_id, type, title, body)
  VALUES (
    NEW.user_id,
    v_st.party_id,
    'settlement_request',
    'Confirm Settlement Receipt',
    format('@%s marked ₹%s paid in "%s". Tap to confirm.', coalesce(v_payer, 'member'), to_char(v_st.amount_paise / 100.0, 'FM999999990.00'), coalesce(v_party_name, 'Party'))
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_on_settlement_approval ON public.settlement_approvals;
CREATE TRIGGER trg_notify_on_settlement_approval
  AFTER INSERT ON public.settlement_approvals
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_on_settlement_approval();

-- Trigger: notify co-owners when a delete approval is requested
CREATE OR REPLACE FUNCTION public.notify_on_delete_approval()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req public.party_delete_requests%ROWTYPE;
  v_party_name text;
  v_actor text;
BEGIN
  IF NEW.decision <> 'pending' THEN
    RETURN NEW;
  END IF;

  SELECT * INTO v_req FROM public.party_delete_requests WHERE id = NEW.request_id;
  IF NOT FOUND THEN RETURN NEW; END IF;

  SELECT name INTO v_party_name FROM public.parties WHERE id = v_req.party_id;
  SELECT username INTO v_actor FROM public.profiles WHERE id = v_req.requested_by;

  INSERT INTO public.notifications (user_id, party_id, type, title, body)
  VALUES (
    NEW.user_id,
    v_req.party_id,
    'delete_request',
    'Party Delete Request',
    format('@%s requested to delete "%s". Owner approval needed.', coalesce(v_actor, 'owner'), coalesce(v_party_name, 'Party'))
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_on_delete_approval ON public.party_delete_approvals;
CREATE TRIGGER trg_notify_on_delete_approval
  AFTER INSERT ON public.party_delete_approvals
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_on_delete_approval();

NOTIFY pgrst, 'reload schema';
