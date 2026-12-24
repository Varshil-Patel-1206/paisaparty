export type PartyRole = "owner" | "admin" | "member" | "viewer";
export type MembershipStatus = "active" | "left" | "removed";
export type InvitationStatus = "pending" | "accepted" | "declined" | "expired";
export type TransactionType = "income" | "expense";
export type SplitMethod = "equal" | "fixed" | "percentage";
export type SettlementStatus =
  | "pending"
  | "reported"
  | "confirmed"
  | "rejected"
  | "reversed";
export type SettlementApprovalDecision = "pending" | "approved" | "rejected";

export interface Profile {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  default_currency: "INR";
  timezone: string;
  upi_id?: string | null;
  monthly_budget_paise?: number | null;
  expo_push_token?: string | null;
  created_at: string;
  updated_at: string;
}

export interface PersonalCategory {
  id: string;
  user_id: string;
  name: string;
  type: TransactionType;
  created_at: string;
}

export interface PersonalTransaction {
  id: string;
  user_id: string;
  type: TransactionType;
  amount_paise: number;
  currency: "INR";
  category: string;
  occurred_at: string;
  counterparty: string | null;
  note: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Party {
  id: string;
  name: string;
  description: string | null;
  owner_id: string;
  base_currency: "INR";
  status: "active" | "archived";
  admin_can_invite: boolean;
  admin_can_manage_members: boolean;
  admin_can_edit_any_expense: boolean;
  members_can_add_expenses: boolean;
  invite_token?: string | null;
  created_at: string;
  updated_at: string;
}

export interface PartyMember {
  id: string;
  party_id: string;
  user_id: string;
  role: PartyRole;
  status: MembershipStatus;
  joined_at: string;
  updated_at?: string;
}

export interface Invitation {
  id: string;
  party_id: string;
  invited_user_id: string;
  inviter_id: string;
  role: Exclude<PartyRole, "owner">;
  status: InvitationStatus | "cancelled";
  expires_at: string | null;
  created_at: string;
  responded_at: string | null;
}

export interface PartyActivityLog {
  id: string;
  party_id: string;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface PartyExpense {
  id: string;
  party_id: string;
  title: string;
  total_paise: number;
  currency: "INR";
  payer_id: string;
  created_by: string;
  occurred_at: string;
  notes: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExpenseShare {
  id: string;
  expense_id: string;
  user_id: string;
  share_paise: number;
  split_method: SplitMethod;
}

export interface ExpensePayer {
  id: string;
  expense_id: string;
  user_id: string;
  paid_paise: number;
}

export interface Settlement {
  id: string;
  party_id: string;
  payer_id: string;
  receiver_id: string;
  amount_paise: number;
  currency: "INR";
  status: SettlementStatus;
  idempotency_key: string;
  settled_at: string;
  note: string | null;
  created_by: string;
  created_at: string;
}

export interface SettlementApproval {
  id: string;
  settlement_id: string;
  user_id: string;
  decision: SettlementApprovalDecision;
  decided_at: string | null;
  created_at: string;
}

export type PartyDeleteRequestStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "cancelled";

export interface PartyDeleteRequest {
  id: string;
  party_id: string;
  requested_by: string;
  status: PartyDeleteRequestStatus;
  created_at: string;
}

export interface PartyDeleteApproval {
  id: string;
  request_id: string;
  user_id: string;
  decision: SettlementApprovalDecision;
  decided_at: string | null;
  created_at: string;
}

export type NotificationType =
  | "settlement_request"
  | "settlement_confirmed"
  | "party_invite"
  | "expense_added"
  | "delete_request"
  | "general";

export interface AppNotification {
  id: string;
  user_id: string;
  party_id: string | null;
  type: NotificationType;
  title: string;
  body: string;
  read_at: string | null;
  created_at: string;
}
