-- PaisaParty M3 Parties, Memberships, Invitations & Audit Log Migration

CREATE TABLE IF NOT EXISTS public.parties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  base_currency text NOT NULL DEFAULT 'INR' CHECK (base_currency = 'INR'),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  admin_can_invite boolean NOT NULL DEFAULT true,
  admin_can_manage_members boolean NOT NULL DEFAULT false,
  admin_can_edit_any_expense boolean NOT NULL DEFAULT true,
  members_can_add_expenses boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT parties_name_length CHECK (char_length(trim(name)) BETWEEN 1 AND 80),
  CONSTRAINT parties_description_length CHECK (description IS NULL OR char_length(description) <= 240)
);

CREATE TABLE IF NOT EXISTS public.party_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  party_id uuid NOT NULL REFERENCES public.parties(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('owner', 'admin', 'member', 'viewer')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'left', 'removed')),
  joined_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT party_members_party_user_unique UNIQUE (party_id, user_id)
);

CREATE INDEX IF NOT EXISTS party_members_user_active_idx
  ON public.party_members (user_id, party_id)
  WHERE status = 'active';

CREATE TABLE IF NOT EXISTS public.invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  party_id uuid NOT NULL REFERENCES public.parties(id) ON DELETE CASCADE,
  invited_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  inviter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member', 'viewer')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'expired', 'cancelled')),
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  responded_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS invitations_one_pending_per_user_uidx
  ON public.invitations (party_id, invited_user_id)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS invitations_invited_user_pending_idx
  ON public.invitations (invited_user_id, created_at DESC)
  WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS public.party_activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  party_id uuid NOT NULL REFERENCES public.parties(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS party_activity_logs_party_created_idx
  ON public.party_activity_logs (party_id, created_at DESC);

DROP TRIGGER IF EXISTS parties_set_updated_at ON public.parties;
CREATE TRIGGER parties_set_updated_at
  BEFORE UPDATE ON public.parties
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS party_members_set_updated_at ON public.party_members;
CREATE TRIGGER party_members_set_updated_at
  BEFORE UPDATE ON public.party_members
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Helper functions (SECURITY DEFINER avoids recursive RLS evaluation on party_members)
CREATE OR REPLACE FUNCTION public.is_party_member(p_party_id uuid, p_user_id uuid)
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
      AND pm.status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.get_party_role(p_party_id uuid, p_user_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT pm.role
  FROM public.party_members pm
  WHERE pm.party_id = p_party_id
    AND pm.user_id = p_user_id
    AND pm.status = 'active'
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.can_invite_to_party(p_party_id uuid, p_user_id uuid)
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
        pm.role = 'owner'
        OR (pm.role = 'admin' AND p.admin_can_invite = true)
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.can_manage_party_members(p_party_id uuid, p_user_id uuid)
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
        pm.role = 'owner'
        OR (pm.role = 'admin' AND p.admin_can_manage_members = true)
      )
  );
$$;

-- Atomic RPC: Create Party + Owner Membership + Audit Log
CREATE OR REPLACE FUNCTION public.create_party_with_owner(
  p_name text,
  p_description text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_party_id uuid;
  v_clean_name text := trim(coalesce(p_name, ''));
  v_clean_desc text := nullif(trim(coalesce(p_description, '')), '');
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF char_length(v_clean_name) < 1 OR char_length(v_clean_name) > 80 THEN
    RAISE EXCEPTION 'Party name must be between 1 and 80 characters';
  END IF;

  INSERT INTO public.parties (name, description, owner_id, base_currency, status)
  VALUES (v_clean_name, v_clean_desc, v_uid, 'INR', 'active')
  RETURNING id INTO v_party_id;

  INSERT INTO public.party_members (party_id, user_id, role, status)
  VALUES (v_party_id, v_uid, 'owner', 'active');

  INSERT INTO public.party_activity_logs (party_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    v_party_id,
    v_uid,
    'party.created',
    'party',
    v_party_id,
    jsonb_build_object('name', v_clean_name)
  );

  RETURN v_party_id;
END;
$$;

-- Atomic RPC: Accept or Decline Invitation
CREATE OR REPLACE FUNCTION public.respond_to_party_invitation(
  p_invitation_id uuid,
  p_accept boolean
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_inv public.invitations%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_inv
  FROM public.invitations
  WHERE id = p_invitation_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invitation not found';
  END IF;

  IF v_inv.invited_user_id <> v_uid THEN
    RAISE EXCEPTION 'Not authorized to respond to this invitation';
  END IF;

  IF v_inv.status <> 'pending' THEN
    RAISE EXCEPTION 'Invitation has already been responded to';
  END IF;

  IF v_inv.expires_at IS NOT NULL AND v_inv.expires_at < timezone('utc', now()) THEN
    UPDATE public.invitations
    SET status = 'expired', responded_at = timezone('utc', now())
    WHERE id = v_inv.id;
    RAISE EXCEPTION 'Invitation has expired';
  END IF;

  UPDATE public.invitations
  SET
    status = CASE WHEN p_accept THEN 'accepted' ELSE 'declined' END,
    responded_at = timezone('utc', now())
  WHERE id = v_inv.id;

  IF p_accept THEN
    INSERT INTO public.party_members (party_id, user_id, role, status, joined_at)
    VALUES (v_inv.party_id, v_uid, v_inv.role, 'active', timezone('utc', now()))
    ON CONFLICT (party_id, user_id)
    DO UPDATE SET
      role = EXCLUDED.role,
      status = 'active',
      joined_at = timezone('utc', now());

    INSERT INTO public.party_activity_logs (party_id, actor_id, action, entity_type, entity_id, metadata)
    VALUES (
      v_inv.party_id,
      v_uid,
      'invitation.accepted',
      'invitation',
      v_inv.id,
      jsonb_build_object('role', v_inv.role)
    );
  ELSE
    INSERT INTO public.party_activity_logs (party_id, actor_id, action, entity_type, entity_id, metadata)
    VALUES (
      v_inv.party_id,
      v_uid,
      'invitation.declined',
      'invitation',
      v_inv.id,
      '{}'::jsonb
    );
  END IF;

  RETURN v_inv.party_id;
END;
$$;

-- Atomic RPC: Transfer Ownership (PTY-06)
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
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_party
  FROM public.parties
  WHERE id = p_party_id
  FOR UPDATE;

  IF NOT FOUND OR v_party.owner_id <> v_uid THEN
    RAISE EXCEPTION 'Only the current owner can transfer ownership';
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

  UPDATE public.parties
  SET owner_id = p_new_owner_id
  WHERE id = p_party_id;

  UPDATE public.party_members
  SET role = 'owner'
  WHERE party_id = p_party_id AND user_id = p_new_owner_id;

  UPDATE public.party_members
  SET role = 'admin'
  WHERE party_id = p_party_id AND user_id = v_uid;

  INSERT INTO public.party_activity_logs (party_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    p_party_id,
    v_uid,
    'party.ownership_transferred',
    'party',
    p_party_id,
    jsonb_build_object('new_owner_id', p_new_owner_id)
  );
END;
$$;

-- Explicit table & function privileges
GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.parties TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.party_members TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.invitations TO authenticated;
GRANT SELECT, INSERT ON TABLE public.party_activity_logs TO authenticated;
GRANT ALL ON TABLE public.parties, public.party_members, public.invitations, public.party_activity_logs TO service_role;

GRANT EXECUTE ON FUNCTION public.is_party_member(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_party_role(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_invite_to_party(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_manage_party_members(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_party_with_owner(text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.respond_to_party_invitation(uuid, boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.transfer_party_ownership(uuid, uuid) TO authenticated, service_role;

-- Row Level Security: default-deny, explicit membership/role policies
ALTER TABLE public.parties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.party_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.party_activity_logs ENABLE ROW LEVEL SECURITY;

-- parties policies
DROP POLICY IF EXISTS "Members and pending invitees can view party" ON public.parties;
CREATE POLICY "Members and pending invitees can view party"
  ON public.parties
  FOR SELECT
  TO authenticated
  USING (
    public.is_party_member(id, auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.invitations inv
      WHERE inv.party_id = parties.id
        AND inv.invited_user_id = auth.uid()
        AND inv.status = 'pending'
    )
  );

DROP POLICY IF EXISTS "Authenticated users can create parties as owner" ON public.parties;
CREATE POLICY "Authenticated users can create parties as owner"
  ON public.parties
  FOR INSERT
  TO authenticated
  WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "Only owner can update party settings" ON public.parties;
CREATE POLICY "Only owner can update party settings"
  ON public.parties
  FOR UPDATE
  TO authenticated
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

-- party_members policies
DROP POLICY IF EXISTS "Active members can view party roster" ON public.party_members;
CREATE POLICY "Active members can view party roster"
  ON public.party_members
  FOR SELECT
  TO authenticated
  USING (public.is_party_member(party_id, auth.uid()));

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

-- invitations policies
DROP POLICY IF EXISTS "Invitees and party members can view invitations" ON public.invitations;
CREATE POLICY "Invitees and party members can view invitations"
  ON public.invitations
  FOR SELECT
  TO authenticated
  USING (
    invited_user_id = auth.uid()
    OR public.is_party_member(party_id, auth.uid())
  );

DROP POLICY IF EXISTS "Authorized inviters can create invitations" ON public.invitations;
CREATE POLICY "Authorized inviters can create invitations"
  ON public.invitations
  FOR INSERT
  TO authenticated
  WITH CHECK (
    inviter_id = auth.uid()
    AND public.can_invite_to_party(party_id, auth.uid())
  );

DROP POLICY IF EXISTS "Authorized inviters or invitee can update invitation" ON public.invitations;
CREATE POLICY "Authorized inviters or invitee can update invitation"
  ON public.invitations
  FOR UPDATE
  TO authenticated
  USING (
    invited_user_id = auth.uid()
    OR public.can_invite_to_party(party_id, auth.uid())
  )
  WITH CHECK (
    invited_user_id = auth.uid()
    OR public.can_invite_to_party(party_id, auth.uid())
  );

-- activity logs policies
DROP POLICY IF EXISTS "Active members can read party activity logs" ON public.party_activity_logs;
CREATE POLICY "Active members can read party activity logs"
  ON public.party_activity_logs
  FOR SELECT
  TO authenticated
  USING (public.is_party_member(party_id, auth.uid()));

DROP POLICY IF EXISTS "Active non-viewer members can insert audit logs" ON public.party_activity_logs;
CREATE POLICY "Active non-viewer members can insert audit logs"
  ON public.party_activity_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (
    actor_id = auth.uid()
    AND public.get_party_role(party_id, auth.uid()) IN ('owner', 'admin', 'member')
  );
