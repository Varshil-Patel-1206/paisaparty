-- PaisaParty M6 Party Deletion, Multi-Owner Co-Ownership & Ownership Transfer

-- Helper: true when user is an active Owner (supports multiple co-owners)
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

-- Update parties UPDATE & DELETE policies so any active co-owner can manage or delete a Party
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

-- Update invitations role check so owners can stay consistent (still invite as admin/member/viewer; co-owners promoted after joining)
-- Update party_members UPDATE policy so a co-owner can leave when another active owner remains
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

-- Atomic RPC: Promote a member to co-owner OR step down a co-owner to Admin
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

  SELECT * INTO v_party
  FROM public.parties
  WHERE id = p_party_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Party not found';
  END IF;

  IF v_party.status <> 'active' THEN
    RAISE EXCEPTION 'Archived Parties are read-only';
  END IF;

  IF NOT public.is_party_owner(p_party_id, v_uid) THEN
    RAISE EXCEPTION 'Only an Owner can manage Party ownership';
  END IF;

  SELECT pm.role, pr.username
  INTO v_target_role, v_target_username
  FROM public.party_members pm
  LEFT JOIN public.profiles pr ON pr.id = pm.user_id
  WHERE pm.party_id = p_party_id
    AND pm.user_id = p_target_user_id
    AND pm.status = 'active'
  FOR UPDATE OF pm;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target user must be an active member of this Party';
  END IF;

  IF p_make_owner THEN
    IF v_target_role = 'owner' THEN
      RETURN;
    END IF;

    UPDATE public.party_members
    SET role = 'owner'
    WHERE party_id = p_party_id AND user_id = p_target_user_id AND status = 'active';

    INSERT INTO public.party_activity_logs (party_id, actor_id, action, entity_type, entity_id, metadata)
    VALUES (
      p_party_id,
      v_uid,
      'party.owner_added',
      'party_member',
      p_target_user_id,
      jsonb_build_object('username', coalesce(v_target_username, ''))
    );
  ELSE
    IF v_target_role <> 'owner' THEN
      RETURN;
    END IF;

    SELECT user_id INTO v_other_owner_id
    FROM public.party_members
    WHERE party_id = p_party_id
      AND status = 'active'
      AND role = 'owner'
      AND user_id <> p_target_user_id
    ORDER BY joined_at ASC
    LIMIT 1;

    IF v_other_owner_id IS NULL THEN
      RAISE EXCEPTION 'A Party must keep at least one Owner';
    END IF;

    IF v_party.owner_id = p_target_user_id THEN
      UPDATE public.parties
      SET owner_id = v_other_owner_id
      WHERE id = p_party_id;
    END IF;

    UPDATE public.party_members
    SET role = 'admin'
    WHERE party_id = p_party_id AND user_id = p_target_user_id AND status = 'active';

    INSERT INTO public.party_activity_logs (party_id, actor_id, action, entity_type, entity_id, metadata)
    VALUES (
      p_party_id,
      v_uid,
      'party.owner_removed',
      'party_member',
      p_target_user_id,
      jsonb_build_object('username', coalesce(v_target_username, ''))
    );
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.set_party_co_owner(uuid, uuid, boolean) TO authenticated, service_role;

-- Update Transfer Ownership RPC to support any active co-owner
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
    UPDATE public.parties
    SET owner_id = p_new_owner_id
    WHERE id = p_party_id;
  END IF;

  UPDATE public.party_members
  SET role = 'owner'
  WHERE party_id = p_party_id AND user_id = p_new_owner_id AND status = 'active';

  UPDATE public.party_members
  SET role = 'admin'
  WHERE party_id = p_party_id AND user_id = v_uid AND status = 'active';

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

GRANT EXECUTE ON FUNCTION public.transfer_party_ownership(uuid, uuid) TO authenticated, service_role;

-- Safe Leave RPC: allows co-owners to leave when another active owner remains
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
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_party
  FROM public.parties
  WHERE id = p_party_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Party not found';
  END IF;

  IF v_party.status <> 'active' THEN
    RAISE EXCEPTION 'Archived Parties are read-only';
  END IF;

  SELECT role INTO v_my_role
  FROM public.party_members
  WHERE party_id = p_party_id AND user_id = v_uid AND status = 'active'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'You are not an active member of this Party';
  END IF;

  IF v_my_role = 'owner' THEN
    SELECT user_id INTO v_other_owner_id
    FROM public.party_members
    WHERE party_id = p_party_id
      AND user_id <> v_uid
      AND role = 'owner'
      AND status = 'active'
    ORDER BY joined_at ASC
    LIMIT 1;

    IF v_other_owner_id IS NULL THEN
      RAISE EXCEPTION 'You are the only Owner. Add another Owner or transfer ownership before leaving.';
    END IF;

    IF v_party.owner_id = v_uid THEN
      UPDATE public.parties
      SET owner_id = v_other_owner_id
      WHERE id = p_party_id;
    END IF;
  END IF;

  UPDATE public.party_members
  SET status = 'left', role = CASE WHEN role = 'owner' THEN 'admin' ELSE role END
  WHERE party_id = p_party_id AND user_id = v_uid;

  INSERT INTO public.party_activity_logs (party_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    p_party_id,
    v_uid,
    'member.left',
    'party_member',
    v_uid,
    '{}'::jsonb
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.leave_party_member(uuid) TO authenticated, service_role;

-- Atomic RPC: Delete Party permanently by any active Owner (works for active or archived Parties)
CREATE OR REPLACE FUNCTION public.delete_party(p_party_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.is_party_owner(p_party_id, v_uid) THEN
    RAISE EXCEPTION 'Only an Owner can delete this Party';
  END IF;

  DELETE FROM public.parties
  WHERE id = p_party_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Party not found';
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.delete_party(uuid) TO authenticated, service_role;
