import { splitEquallyInPaise } from "@/lib/money/currency";
import type {
  ExpensePayer,
  ExpenseShare,
  PartyExpense,
  Settlement,
  SplitMethod,
} from "@/types/database";

export interface ShareAllocation {
  userId: string;
  sharePaise: number;
  splitMethod: SplitMethod;
}

export interface PayerContribution {
  userId: string;
  paidPaise: number;
}

/**
 * Computes deterministic equal shares in integer paise.
 * Sorts participant IDs lexicographically so client preview and server RPC
 * always assign any remainder paise identically.
 */
export function computeEqualShares(
  totalPaise: number,
  participantIds: string[],
): ShareAllocation[] {
  const uniqueSorted = Array.from(new Set(participantIds)).sort();
  if (uniqueSorted.length === 0) {
    throw new Error("Select at least one participant.");
  }

  const amounts = splitEquallyInPaise(totalPaise, uniqueSorted.length);
  return uniqueSorted.map((userId, index) => ({
    userId,
    sharePaise: amounts[index],
    splitMethod: "equal",
  }));
}

/**
 * Validates fixed/unequal shares so every share is non-negative integer paise
 * and the sum equals `totalPaise` exactly.
 */
export function validateFixedShares(
  totalPaise: number,
  allocations: Array<{ userId: string; sharePaise: number }>,
): ShareAllocation[] {
  if (!Number.isSafeInteger(totalPaise) || totalPaise <= 0) {
    throw new Error("Expense total must be a positive amount.");
  }
  if (allocations.length === 0) {
    throw new Error("Select at least one participant.");
  }

  const seen = new Set<string>();
  let sum = 0;

  for (const row of allocations) {
    if (seen.has(row.userId)) {
      throw new Error("Duplicate participant in split.");
    }
    seen.add(row.userId);

    if (!Number.isSafeInteger(row.sharePaise) || row.sharePaise < 0) {
      throw new Error("Participant shares cannot be negative.");
    }
    sum += row.sharePaise;
  }

  if (sum !== totalPaise) {
    throw new Error(
      `Split amounts (${sum} paise) must equal expense total (${totalPaise} paise) exactly.`,
    );
  }

  return allocations
    .filter((row) => row.sharePaise > 0)
    .map((row) => ({
      userId: row.userId,
      sharePaise: row.sharePaise,
      splitMethod: "fixed",
    }));
}

/**
 * Validates multiple payers on a single expense so paid amounts are non-negative,
 * at least one payer contributed > 0, and sum equals `totalPaise` exactly.
 */
export function validateMultiPayers(
  totalPaise: number,
  contributions: PayerContribution[],
): PayerContribution[] {
  if (!Number.isSafeInteger(totalPaise) || totalPaise <= 0) {
    throw new Error("Expense total must be a positive amount.");
  }

  const seen = new Set<string>();
  let sum = 0;
  const positivePayers: PayerContribution[] = [];

  for (const row of contributions) {
    if (seen.has(row.userId)) {
      throw new Error("Duplicate payer entry.");
    }
    seen.add(row.userId);

    if (!Number.isSafeInteger(row.paidPaise) || row.paidPaise < 0) {
      throw new Error("Paid amounts cannot be negative.");
    }

    if (row.paidPaise > 0) {
      positivePayers.push(row);
      sum += row.paidPaise;
    }
  }

  if (positivePayers.length === 0) {
    throw new Error("Enter at least one payer contribution.");
  }

  if (sum !== totalPaise) {
    throw new Error(
      `Payer amounts (${sum} paise) must equal expense total (${totalPaise} paise) exactly.`,
    );
  }

  return positivePayers.sort((a, b) => b.paidPaise - a.paidPaise);
}

export interface MemberBalanceSummary {
  userId: string;
  paidPaise: number;
  sharePaise: number;
  settlementsReceivedPaise: number;
  settlementsPaidPaise: number;
  netPositionPaise: number;
}

export interface DebtTransfer {
  fromUserId: string;
  toUserId: string;
  amountPaise: number;
}

export interface PartyBalanceComputation {
  totalSpendingPaise: number;
  memberBalances: MemberBalanceSummary[];
  transfers: DebtTransfer[];
}

/**
 * Authoritative Party balance computation in exact minor units (paise).
 * Supports both single-payer expenses and multi-payer `expense_payers` breakdowns.
 */
export function computePartyBalances(
  memberIds: string[],
  expenses: Pick<
    PartyExpense,
    "id" | "payer_id" | "total_paise" | "archived_at"
  >[],
  shares: Pick<ExpenseShare, "expense_id" | "user_id" | "share_paise">[],
  settlements: Pick<
    Settlement,
    "payer_id" | "receiver_id" | "amount_paise" | "status"
  >[] = [],
  expensePayers: Pick<
    ExpensePayer,
    "expense_id" | "user_id" | "paid_paise"
  >[] = [],
): PartyBalanceComputation {
  const activeExpenseIds = new Set<string>();
  const paidByMember = new Map<string, number>();
  const shareByMember = new Map<string, number>();
  const receivedByMember = new Map<string, number>();
  const sentByMember = new Map<string, number>();
  const allUserIds = new Set<string>(memberIds);

  const payersByExpense = new Map<
    string,
    Pick<ExpensePayer, "user_id" | "paid_paise">[]
  >();
  for (const payerRow of expensePayers) {
    const list = payersByExpense.get(payerRow.expense_id) ?? [];
    list.push(payerRow);
    payersByExpense.set(payerRow.expense_id, list);
  }

  let totalSpendingPaise = 0;

  for (const exp of expenses) {
    if (exp.archived_at) continue;
    activeExpenseIds.add(exp.id);
    totalSpendingPaise += exp.total_paise;

    const multiRows = payersByExpense.get(exp.id);
    if (multiRows && multiRows.length > 0) {
      for (const p of multiRows) {
        allUserIds.add(p.user_id);
        paidByMember.set(
          p.user_id,
          (paidByMember.get(p.user_id) ?? 0) + p.paid_paise,
        );
      }
    } else {
      allUserIds.add(exp.payer_id);
      paidByMember.set(
        exp.payer_id,
        (paidByMember.get(exp.payer_id) ?? 0) + exp.total_paise,
      );
    }
  }

  for (const share of shares) {
    if (!activeExpenseIds.has(share.expense_id)) continue;
    allUserIds.add(share.user_id);
    shareByMember.set(
      share.user_id,
      (shareByMember.get(share.user_id) ?? 0) + share.share_paise,
    );
  }

  for (const st of settlements) {
    if (st.status !== "reported" && st.status !== "confirmed") continue;
    allUserIds.add(st.payer_id);
    allUserIds.add(st.receiver_id);
    sentByMember.set(
      st.payer_id,
      (sentByMember.get(st.payer_id) ?? 0) + st.amount_paise,
    );
    receivedByMember.set(
      st.receiver_id,
      (receivedByMember.get(st.receiver_id) ?? 0) + st.amount_paise,
    );
  }

  const memberBalances: MemberBalanceSummary[] = Array.from(allUserIds).map(
    (userId) => {
      const paidPaise = paidByMember.get(userId) ?? 0;
      const sharePaise = shareByMember.get(userId) ?? 0;
      const settlementsReceivedPaise = receivedByMember.get(userId) ?? 0;
      const settlementsPaidPaise = sentByMember.get(userId) ?? 0;

      const netPositionPaise =
        paidPaise -
        sharePaise +
        settlementsPaidPaise -
        settlementsReceivedPaise;

      return {
        userId,
        paidPaise,
        sharePaise,
        settlementsReceivedPaise,
        settlementsPaidPaise,
        netPositionPaise,
      };
    },
  );

  const debtors = memberBalances
    .filter((m) => m.netPositionPaise < 0)
    .map((m) => ({ userId: m.userId, remaining: -m.netPositionPaise }))
    .sort((a, b) => b.remaining - a.remaining || a.userId.localeCompare(b.userId));

  const creditors = memberBalances
    .filter((m) => m.netPositionPaise > 0)
    .map((m) => ({ userId: m.userId, remaining: m.netPositionPaise }))
    .sort((a, b) => b.remaining - a.remaining || a.userId.localeCompare(b.userId));

  const transfers: DebtTransfer[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const amount = Math.min(debtor.remaining, creditor.remaining);

    if (amount > 0) {
      transfers.push({
        fromUserId: debtor.userId,
        toUserId: creditor.userId,
        amountPaise: amount,
      });
    }

    debtor.remaining -= amount;
    creditor.remaining -= amount;

    if (debtor.remaining === 0) i += 1;
    if (creditor.remaining === 0) j += 1;
  }

  return {
    totalSpendingPaise,
    memberBalances,
    transfers,
  };
}

export interface PairwiseMemberBalance {
  otherUserId: string;
  /**
   * Positive (+X): otherUserId owes currentUserId ₹X.
   * Negative (-X): currentUserId owes otherUserId ₹X.
   * Zero (0): settled up with this person.
   */
  netPaise: number;
}

/**
 * Privacy-scoped pairwise balance calculation for a single user (`currentUserId`).
 * Shows exactly how much each other member owes `currentUserId` (positive)
 * or how much `currentUserId` owes them (negative), without revealing
 * third-party debts between other members.
 *
 * Invariant: sum(result.map(r => r.netPaise)) === currentUser's netPositionPaise.
 */
export function computePairwiseBalancesForUser(
  currentUserId: string,
  memberIds: string[],
  expenses: Pick<
    PartyExpense,
    "id" | "payer_id" | "total_paise" | "archived_at"
  >[],
  shares: Pick<ExpenseShare, "expense_id" | "user_id" | "share_paise">[],
  settlements: Pick<
    Settlement,
    "payer_id" | "receiver_id" | "amount_paise" | "status"
  >[] = [],
  expensePayers: Pick<
    ExpensePayer,
    "expense_id" | "user_id" | "paid_paise"
  >[] = [],
): PairwiseMemberBalance[] {
  const pairNet = new Map<string, number>();

  for (const uid of memberIds) {
    if (uid !== currentUserId) {
      pairNet.set(uid, 0);
    }
  }

  const sharesByExpense = new Map<
    string,
    Pick<ExpenseShare, "user_id" | "share_paise">[]
  >();
  for (const s of shares) {
    const list = sharesByExpense.get(s.expense_id) ?? [];
    list.push(s);
    sharesByExpense.set(s.expense_id, list);
  }

  const payersByExpense = new Map<
    string,
    Pick<ExpensePayer, "user_id" | "paid_paise">[]
  >();
  for (const p of expensePayers) {
    const list = payersByExpense.get(p.expense_id) ?? [];
    list.push(p);
    payersByExpense.set(p.expense_id, list);
  }

  for (const exp of expenses) {
    if (exp.archived_at) continue;

    const deltas = new Map<string, number>();
    const multiRows = payersByExpense.get(exp.id);
    if (multiRows && multiRows.length > 0) {
      for (const p of multiRows) {
        deltas.set(p.user_id, (deltas.get(p.user_id) ?? 0) + p.paid_paise);
      }
    } else {
      deltas.set(
        exp.payer_id,
        (deltas.get(exp.payer_id) ?? 0) + exp.total_paise,
      );
    }

    const expShares = sharesByExpense.get(exp.id) ?? [];
    for (const s of expShares) {
      deltas.set(s.user_id, (deltas.get(s.user_id) ?? 0) - s.share_paise);
    }

    const creditors: Array<{ userId: string; remaining: number }> = [];
    const debtors: Array<{ userId: string; remaining: number }> = [];

    for (const [uid, delta] of deltas.entries()) {
      if (uid !== currentUserId && !pairNet.has(uid)) {
        pairNet.set(uid, 0);
      }
      if (delta > 0) creditors.push({ userId: uid, remaining: delta });
      else if (delta < 0) debtors.push({ userId: uid, remaining: -delta });
    }

    creditors.sort(
      (a, b) => b.remaining - a.remaining || a.userId.localeCompare(b.userId),
    );
    debtors.sort(
      (a, b) => b.remaining - a.remaining || a.userId.localeCompare(b.userId),
    );

    let di = 0;
    let ci = 0;
    while (di < debtors.length && ci < creditors.length) {
      const debtor = debtors[di];
      const creditor = creditors[ci];
      const amount = Math.min(debtor.remaining, creditor.remaining);

      if (amount > 0) {
        if (creditor.userId === currentUserId && debtor.userId !== currentUserId) {
          pairNet.set(
            debtor.userId,
            (pairNet.get(debtor.userId) ?? 0) + amount,
          );
        } else if (
          debtor.userId === currentUserId &&
          creditor.userId !== currentUserId
        ) {
          pairNet.set(
            creditor.userId,
            (pairNet.get(creditor.userId) ?? 0) - amount,
          );
        }
      }

      debtor.remaining -= amount;
      creditor.remaining -= amount;
      if (debtor.remaining === 0) di += 1;
      if (creditor.remaining === 0) ci += 1;
    }
  }

  for (const st of settlements) {
    if (st.status !== "reported" && st.status !== "confirmed") continue;
    if (st.payer_id === currentUserId && st.receiver_id !== currentUserId) {
      pairNet.set(
        st.receiver_id,
        (pairNet.get(st.receiver_id) ?? 0) + st.amount_paise,
      );
    } else if (
      st.receiver_id === currentUserId &&
      st.payer_id !== currentUserId
    ) {
      pairNet.set(
        st.payer_id,
        (pairNet.get(st.payer_id) ?? 0) - st.amount_paise,
      );
    }
  }

  return Array.from(pairNet.entries())
    .map(([otherUserId, netPaise]) => ({ otherUserId, netPaise }))
    .sort((a, b) => {
      const diff = Math.abs(b.netPaise) - Math.abs(a.netPaise);
      if (diff !== 0) return diff;
      return a.otherUserId.localeCompare(b.otherUserId);
    });
}

export interface ExpenseContributionLine {
  expenseId: string;
  title: string;
  occurredAt: string;
  totalPaise: number;
  paidByUserPaise: number;
  userSharePaise: number;
  netImpactPaise: number;
}

export interface SettlementContributionLine {
  settlementId: string;
  occurredAt: string;
  direction: "paid" | "received";
  counterpartyId: string;
  amountPaise: number;
  status: Settlement["status"];
  note: string | null;
}

export interface MemberBalanceExplanation {
  userId: string;
  summary: MemberBalanceSummary;
  expenseLines: ExpenseContributionLine[];
  settlementLines: SettlementContributionLine[];
}

/**
 * Builds an inspectable, line-by-line breakdown explaining a member's net balance.
 * Sum of expense net impacts + settlements paid - settlements received === netPositionPaise.
 */
export function buildMemberBalanceExplanation(
  userId: string,
  expenses: Pick<
    PartyExpense,
    "id" | "title" | "occurred_at" | "payer_id" | "total_paise" | "archived_at"
  >[],
  shares: Pick<ExpenseShare, "expense_id" | "user_id" | "share_paise">[],
  expensePayers: Pick<
    ExpensePayer,
    "expense_id" | "user_id" | "paid_paise"
  >[],
  settlements: Pick<
    Settlement,
    | "id"
    | "payer_id"
    | "receiver_id"
    | "amount_paise"
    | "status"
    | "settled_at"
    | "note"
  >[],
): MemberBalanceExplanation {
  const payersByExpense = new Map<
    string,
    Pick<ExpensePayer, "user_id" | "paid_paise">[]
  >();
  for (const p of expensePayers) {
    const list = payersByExpense.get(p.expense_id) ?? [];
    list.push(p);
    payersByExpense.set(p.expense_id, list);
  }

  const sharesByExpense = new Map<string, number>();
  for (const s of shares) {
    if (s.user_id === userId) {
      sharesByExpense.set(
        s.expense_id,
        (sharesByExpense.get(s.expense_id) ?? 0) + s.share_paise,
      );
    }
  }

  const expenseLines: ExpenseContributionLine[] = [];
  let paidPaise = 0;
  let sharePaise = 0;

  for (const exp of expenses) {
    if (exp.archived_at) continue;

    const multi = payersByExpense.get(exp.id);
    const paidByUserPaise =
      multi && multi.length > 0
        ? multi
            .filter((p) => p.user_id === userId)
            .reduce((sum, p) => sum + p.paid_paise, 0)
        : exp.payer_id === userId
          ? exp.total_paise
          : 0;

    const userSharePaise = sharesByExpense.get(exp.id) ?? 0;

    if (paidByUserPaise === 0 && userSharePaise === 0) {
      continue;
    }

    paidPaise += paidByUserPaise;
    sharePaise += userSharePaise;

    expenseLines.push({
      expenseId: exp.id,
      title: exp.title,
      occurredAt: exp.occurred_at,
      totalPaise: exp.total_paise,
      paidByUserPaise,
      userSharePaise,
      netImpactPaise: paidByUserPaise - userSharePaise,
    });
  }

  const settlementLines: SettlementContributionLine[] = [];
  let settlementsPaidPaise = 0;
  let settlementsReceivedPaise = 0;

  for (const st of settlements) {
    if (st.status !== "reported" && st.status !== "confirmed") continue;
    if (st.payer_id !== userId && st.receiver_id !== userId) continue;

    const isPaid = st.payer_id === userId;
    if (isPaid) {
      settlementsPaidPaise += st.amount_paise;
    } else {
      settlementsReceivedPaise += st.amount_paise;
    }

    settlementLines.push({
      settlementId: st.id,
      occurredAt: st.settled_at,
      direction: isPaid ? "paid" : "received",
      counterpartyId: isPaid ? st.receiver_id : st.payer_id,
      amountPaise: st.amount_paise,
      status: st.status,
      note: st.note,
    });
  }

  const netPositionPaise =
    paidPaise - sharePaise + settlementsPaidPaise - settlementsReceivedPaise;

  return {
    userId,
    summary: {
      userId,
      paidPaise,
      sharePaise,
      settlementsReceivedPaise,
      settlementsPaidPaise,
      netPositionPaise,
    },
    expenseLines,
    settlementLines,
  };
}
