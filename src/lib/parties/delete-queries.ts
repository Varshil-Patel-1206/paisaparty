import { createClient } from "@/lib/supabase/server";
import type {
  PartyDeleteApproval,
  PartyDeleteRequest,
} from "@/types/database";

export interface PendingDeleteRequestView {
  request: PartyDeleteRequest;
  approvals: PartyDeleteApproval[];
}

export async function getPendingPartyDeleteRequest(
  partyId: string,
): Promise<PendingDeleteRequestView | null> {
  const supabase = await createClient();
  const { data: reqRow, error: reqErr } = await supabase
    .from("party_delete_requests")
    .select("*")
    .eq("party_id", partyId)
    .eq("status", "pending")
    .maybeSingle<PartyDeleteRequest>();

  if (reqErr || !reqRow) return null;

  const { data: approvals } = await supabase
    .from("party_delete_approvals")
    .select("*")
    .eq("request_id", reqRow.id)
    .returns<PartyDeleteApproval[]>();

  return {
    request: reqRow,
    approvals: approvals ?? [],
  };
}
