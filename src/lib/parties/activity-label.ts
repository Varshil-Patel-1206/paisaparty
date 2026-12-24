import { formatPaise } from "@/lib/money/currency";

export function formatPartyActivityLabel(
  action: string,
  metadata: Record<string, unknown>,
): string {
  switch (action) {
    case "party.created":
      return "created this Party";
    case "party.renamed":
      return `renamed this Party to "${String(metadata.name ?? "")}"`;
    case "invitation.sent":
      return `invited @${String(metadata.invited_username ?? "user")} as ${String(metadata.role ?? "member")}`;
    case "invitation.accepted":
      return `joined the Party as ${String(metadata.role ?? "member")}`;
    case "invitation.declined":
      return "declined an invitation";
    case "invitation.cancelled":
      return "cancelled a pending invitation";
    case "member.role_updated":
      return `changed a member's role from ${String(metadata.from_role ?? "?")} to ${String(metadata.to_role ?? "?")}`;
    case "member.removed":
      return "removed a member";
    case "member.left":
      return "left the Party";
    case "party.owner_added":
      return `added @${String(metadata.username ?? "member")} as Co-Owner`;
    case "party.owner_removed":
      return `changed @${String(metadata.username ?? "member")} to Admin`;
    case "party.ownership_transferred":
      return "transferred Party ownership";
    case "party.permissions_updated":
      return "updated Party permissions";
    case "party.archived":
      return "archived this Party";
    case "party.delete_requested":
      return "requested to delete this Party (waiting for all owners to approve)";
    case "party.delete_approved":
      return "approved deleting this Party";
    case "party.delete_rejected":
      return "declined deleting this Party";
    case "expense.created":
      return `added "${String(metadata.title ?? "expense")}" (${formatPaise(Number(metadata.total_paise ?? 0))})`;
    case "expense.updated":
      return `updated "${String(metadata.title ?? "expense")}" (${formatPaise(Number(metadata.total_paise ?? 0))})`;
    case "expense.archived":
      return `archived "${String(metadata.title ?? "expense")}"`;
    case "expense.restored":
      return `restored "${String(metadata.title ?? "expense")}"`;
    case "settlement.requested":
      return `requested a settlement (${formatPaise(Number(metadata.amount_paise ?? 0))})`;
    case "settlement.confirmed":
      return `confirmed receiving settlement (${formatPaise(Number(metadata.amount_paise ?? 0))})`;
    case "settlement.rejected":
      return `declined a settlement (${formatPaise(Number(metadata.amount_paise ?? 0))})`;
    case "settlement.recorded":
      return `recorded a settlement (${formatPaise(Number(metadata.amount_paise ?? 0))})`;
    case "settlement.reversed":
      return `reversed a settlement (${formatPaise(Number(metadata.amount_paise ?? 0))})`;
    default:
      return action.replace(".", " · ");
  }
}
