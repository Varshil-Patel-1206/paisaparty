import { format, startOfMonth, subMonths } from "date-fns";
import { computePairwiseBalancesForUser } from "@/lib/parties/ledger-math";
import { getPeriodDateRange, type SummaryPeriod } from "@/lib/personal/summary";
import type {
  ExpensePayer,
  ExpenseShare,
  Party,
  PartyExpense,
  PersonalTransaction,
  Profile,
  Settlement,
} from "@/types/database";

export type DashboardScope = "combined" | "personal" | "parties";

export interface CrossPartyBreakdownItem {
  partyId: string;
  partyName: string;
  netPaise: number; // +X: friend owes me, -X: I owe friend
}

export interface CrossPartyFriendBalance {
  otherUserId: string;
  username: string;
  displayName: string;
  totalNetPaise: number;
  partyCount: number;
  parties: CrossPartyBreakdownItem[];
}

export interface CrossPartyNetSummary {
  friends: CrossPartyFriendBalance[];
  totalOwedToMePaise: number;
  totalIOwePaise: number;
  overallNetPaise: number;
  activePartyCount: number;
}

export interface CrossPartyPartyInput {
  party: Pick<Party, "id" | "name">;
  memberIds: string[];
  profilesById: Record<
    string,
    Pick<Profile, "id" | "username" | "display_name">
  >;
  expenses: Pick<
    PartyExpense,
    "id" | "payer_id" | "total_paise" | "archived_at"
  >[];
  shares: Pick<ExpenseShare, "expense_id" | "user_id" | "share_paise">[];
  payers: Pick<ExpensePayer, "expense_id" | "user_id" | "paid_paise">[];
  settlements: Pick<
    Settlement,
    "payer_id" | "receiver_id" | "amount_paise" | "status"
  >[];
}

/**
 * Aggregates pairwise balances for `currentUserId` across ALL shared Parties.
 * If person A is in 3 parties and person B is in 2 parties, each friend gets
 * one unified row with total net balance and exact per-party breakdown.
 */
export function computeCrossPartyBalances(
  currentUserId: string,
  partyInputs: CrossPartyPartyInput[],
): CrossPartyNetSummary {
  const friendMap = new Map<
    string,
    {
      otherUserId: string;
      username: string;
      displayName: string;
      totalNetPaise: number;
      parties: CrossPartyBreakdownItem[];
    }
  >();

  for (const p of partyInputs) {
    const pairwise = computePairwiseBalancesForUser(
      currentUserId,
      p.memberIds,
      p.expenses,
      p.shares,
      p.settlements,
      p.payers,
    );

    for (const pair of pairwise) {
      if (pair.otherUserId === currentUserId) continue;
      const prof = p.profilesById[pair.otherUserId];
      const existing = friendMap.get(pair.otherUserId) ?? {
        otherUserId: pair.otherUserId,
        username: prof?.username ?? "member",
        displayName: prof?.display_name ?? prof?.username ?? "Member",
        totalNetPaise: 0,
        parties: [],
      };

      existing.totalNetPaise += pair.netPaise;
      existing.parties.push({
        partyId: p.party.id,
        partyName: p.party.name,
        netPaise: pair.netPaise,
      });

      friendMap.set(pair.otherUserId, existing);
    }
  }

  const friends: CrossPartyFriendBalance[] = Array.from(friendMap.values())
    .map((f) => ({
      ...f,
      partyCount: f.parties.length,
      parties: f.parties.sort(
        (a, b) =>
          Math.abs(b.netPaise) - Math.abs(a.netPaise) ||
          a.partyName.localeCompare(b.partyName),
      ),
    }))
    .sort((a, b) => {
      const absDiff = Math.abs(b.totalNetPaise) - Math.abs(a.totalNetPaise);
      if (absDiff !== 0) return absDiff;
      const countDiff = b.partyCount - a.partyCount;
      if (countDiff !== 0) return countDiff;
      return a.displayName.localeCompare(b.displayName);
    });

  let totalOwedToMePaise = 0;
  let totalIOwePaise = 0;
  for (const f of friends) {
    if (f.totalNetPaise > 0) totalOwedToMePaise += f.totalNetPaise;
    else if (f.totalNetPaise < 0) totalIOwePaise += Math.abs(f.totalNetPaise);
  }

  return {
    friends,
    totalOwedToMePaise,
    totalIOwePaise,
    overallNetPaise: totalOwedToMePaise - totalIOwePaise,
    activePartyCount: partyInputs.length,
  };
}

export interface MonthlySpendPoint {
  monthKey: string; // e.g. "2026-12"
  label: string;    // e.g. "Dec"
  personalPaise: number;
  partyPaise: number;
  totalPaise: number;
}

export interface CategorySpendItem {
  key: string;
  label: string;
  source: "personal" | "party";
  totalPaise: number;
  percentOfTotal: number;
}

export interface PartyUserShareExpense {
  partyId: string;
  partyName: string;
  occurredAt: string; // YYYY-MM-DD
  mySharePaise: number;
}

export interface SpendingAnalyticsResult {
  scope: DashboardScope;
  period: SummaryPeriod;
  periodLabel: string;
  totalSpentPaise: number;
  personalSpentPaise: number;
  partySpentPaise: number;
  avgMonthlySpentPaise: number;
  monthlySeries: MonthlySpendPoint[];
  topCategories: CategorySpendItem[];
  maxCategory: CategorySpendItem | null;
  peakMonth: MonthlySpendPoint | null;
}

/**
 * Computes monthly spending trends (last 6 calendar months) and category/party
 * breakdowns for `personal`, `parties` (user's exact share), or `combined`.
 */
export function computeSpendingAnalytics(params: {
  scope: DashboardScope;
  period: SummaryPeriod;
  personalTransactions: Pick<
    PersonalTransaction,
    "type" | "amount_paise" | "category" | "occurred_at" | "archived_at"
  >[];
  partyShareExpenses: PartyUserShareExpense[];
  now?: Date;
}): SpendingAnalyticsResult {
  const { scope, period, personalTransactions, partyShareExpenses } = params;
  const now = params.now ?? new Date();
  const { from, to, label } = getPeriodDateRange(period, now);

  // Build last 6 months series buckets
  const monthBuckets: MonthlySpendPoint[] = [];
  const monthMap = new Map<string, MonthlySpendPoint>();
  for (let i = 5; i >= 0; i -= 1) {
    const dt = startOfMonth(subMonths(now, i));
    const key = format(dt, "yyyy-MM");
    const point: MonthlySpendPoint = {
      monthKey: key,
      label: format(dt, "MMM"),
      personalPaise: 0,
      partyPaise: 0,
      totalPaise: 0,
    };
    monthBuckets.push(point);
    monthMap.set(key, point);
  }

  let personalSpentPaise = 0;
  let partySpentPaise = 0;
  const categoryTotals = new Map<
    string,
    { label: string; source: "personal" | "party"; totalPaise: number }
  >();

  const inRange = (dateStr: string) => {
    const day = dateStr.slice(0, 10);
    if (from && day < from) return false;
    if (to && day > to) return false;
    return true;
  };

  if (scope === "combined" || scope === "personal") {
    for (const tx of personalTransactions) {
      if (tx.archived_at || tx.type !== "expense") continue;
      const monthKey = tx.occurred_at.slice(0, 7);
      const bucket = monthMap.get(monthKey);
      if (bucket) {
        bucket.personalPaise += tx.amount_paise;
        bucket.totalPaise += tx.amount_paise;
      }

      if (inRange(tx.occurred_at)) {
        personalSpentPaise += tx.amount_paise;
        const catKey = `personal:${tx.category}`;
        const prev = categoryTotals.get(catKey);
        categoryTotals.set(catKey, {
          label: tx.category,
          source: "personal",
          totalPaise: (prev?.totalPaise ?? 0) + tx.amount_paise,
        });
      }
    }
  }

  if (scope === "combined" || scope === "parties") {
    for (const pe of partyShareExpenses) {
      if (pe.mySharePaise <= 0) continue;
      const monthKey = pe.occurredAt.slice(0, 7);
      const bucket = monthMap.get(monthKey);
      if (bucket) {
        bucket.partyPaise += pe.mySharePaise;
        bucket.totalPaise += pe.mySharePaise;
      }

      if (inRange(pe.occurredAt)) {
        partySpentPaise += pe.mySharePaise;
        const catKey = `party:${pe.partyId}`;
        const prev = categoryTotals.get(catKey);
        categoryTotals.set(catKey, {
          label: pe.partyName,
          source: "party",
          totalPaise: (prev?.totalPaise ?? 0) + pe.mySharePaise,
        });
      }
    }
  }

  const totalSpentPaise = personalSpentPaise + partySpentPaise;

  const topCategories: CategorySpendItem[] = Array.from(categoryTotals.entries())
    .map(([key, item]) => ({
      key,
      label: item.label,
      source: item.source,
      totalPaise: item.totalPaise,
      percentOfTotal:
        totalSpentPaise > 0
          ? Math.round((item.totalPaise / totalSpentPaise) * 100)
          : 0,
    }))
    .sort((a, b) => b.totalPaise - a.totalPaise || a.label.localeCompare(b.label));

  const sixMonthTotal = monthBuckets.reduce((acc, m) => acc + m.totalPaise, 0);
  const nonZeroMonths = monthBuckets.filter((m) => m.totalPaise > 0).length;
  const avgMonthlySpentPaise =
    nonZeroMonths > 0 ? Math.round(sixMonthTotal / nonZeroMonths) : 0;

  let peakMonth: MonthlySpendPoint | null = null;
  for (const m of monthBuckets) {
    if (m.totalPaise > 0 && (!peakMonth || m.totalPaise > peakMonth.totalPaise)) {
      peakMonth = m;
    }
  }

  return {
    scope,
    period,
    periodLabel: label,
    totalSpentPaise,
    personalSpentPaise,
    partySpentPaise,
    avgMonthlySpentPaise,
    monthlySeries: monthBuckets,
    topCategories,
    maxCategory: topCategories[0] ?? null,
    peakMonth,
  };
}
