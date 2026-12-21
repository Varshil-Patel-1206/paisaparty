import Link from "next/link";
import { ArrowRight, CheckCircle2, Users } from "lucide-react";
import { MoneyAmount } from "@/components/money/money-amount";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { CrossPartyNetSummary } from "@/lib/analytics/insights";
import { formatPaise } from "@/lib/money/currency";

export function CrossPartyBalancesCard({
  summary,
  compact = false,
}: {
  summary: CrossPartyNetSummary;
  compact?: boolean;
}) {
  const visibleFriends = compact
    ? summary.friends.slice(0, 4)
    : summary.friends;

  return (
    <Card className="border-[#2B402B] bg-[#0F170F]">
      <CardHeader className="border-b border-[#1C281C] pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="size-4 text-[#85BB65]" aria-hidden="true" />
            <CardTitle className="text-lg">Net With People</CardTitle>
          </div>
          {compact ? (
            <Button variant="ghost" size="sm" asChild>
              <Link href="/parties">
                View all
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </Button>
          ) : (
            <Badge variant="outline">
              Across {summary.activePartyCount}{" "}
              {summary.activePartyCount === 1 ? "party" : "parties"}
            </Badge>
          )}
        </div>
        <CardDescription>
          Combined net balance with each friend across all shared Parties.
        </CardDescription>

        {/* Summary Trio */}
        {summary.friends.length > 0 && (
          <div className="mt-3 grid grid-cols-3 gap-2.5">
            <div className="rounded-xl border border-[#1E3323] bg-[#0B120C] px-3 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#93A190]">
                Get Back
              </p>
              <MoneyAmount
                paise={summary.totalOwedToMePaise}
                tone="owed"
                className="mt-0.5 text-sm font-bold sm:text-base"
              />
            </div>
            <div className="rounded-xl border border-[#351F24] bg-[#140C0E] px-3 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#93A190]">
                You Owe
              </p>
              <MoneyAmount
                paise={summary.totalIOwePaise}
                tone="owe"
                className="mt-0.5 text-sm font-bold sm:text-base"
              />
            </div>
            <div className="rounded-xl border border-[#2B3D2B] bg-[#111A11] px-3 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#93A190]">
                Net Total
              </p>
              <MoneyAmount
                paise={summary.overallNetPaise}
                tone={
                  summary.overallNetPaise > 0
                    ? "owed"
                    : summary.overallNetPaise < 0
                      ? "owe"
                      : "settled"
                }
                showSign
                className="mt-0.5 text-sm font-bold sm:text-base"
              />
            </div>
          </div>
        )}
      </CardHeader>

      <CardContent className="pt-4">
        {visibleFriends.length === 0 ? (
          <div className="flex items-center gap-2.5 rounded-2xl border border-[#263626] bg-[#0C130C] px-4 py-3 text-sm text-[#93A190]">
            <Users className="size-4 shrink-0 text-[#85BB65]" aria-hidden="true" />
            <span>
              Invite friends into Parties to see your combined net balances here.
            </span>
          </div>
        ) : (
          <ul className="divide-y divide-[#1C281C]">
            {visibleFriends.map((friend) => {
              const owesMe = friend.totalNetPaise > 0;
              const iOwe = friend.totalNetPaise < 0;

              return (
                <li
                  key={friend.otherUserId}
                  className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-[#2E432E] bg-[#162216] text-xs font-bold text-[#85BB65]">
                        {friend.displayName.slice(0, 1).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#F3F5F0]">
                          {friend.displayName}{" "}
                          <span className="font-mono text-xs font-normal text-[#93A190]">
                            @{friend.username}
                          </span>
                        </p>
                        <p className="text-xs text-[#93A190]">
                          Common in {friend.partyCount}{" "}
                          {friend.partyCount === 1 ? "party" : "parties"} ·{" "}
                          <span
                            className={
                              owesMe
                                ? "font-medium text-[#34D399]"
                                : iOwe
                                  ? "font-medium text-[#FB7185]"
                                  : "text-[#93A190]"
                            }
                          >
                            {owesMe
                              ? "Owes you"
                              : iOwe
                                ? "You owe"
                                : "Settled up"}
                          </span>
                        </p>
                      </div>
                    </div>

                    {friend.totalNetPaise === 0 ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#263626] bg-[#0C130C] px-2.5 py-1 text-xs font-medium text-[#85BB65]">
                        <CheckCircle2 className="size-3.5" aria-hidden="true" />
                        ₹0.00
                      </span>
                    ) : (
                      <MoneyAmount
                        paise={Math.abs(friend.totalNetPaise)}
                        tone={owesMe ? "owed" : "owe"}
                        className="shrink-0 text-base font-bold"
                      />
                    )}
                  </div>

                  {/* Per-party breakdown pills */}
                  {!compact && friend.parties.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pl-12">
                      {friend.parties.map((item) => (
                        <Link
                          key={item.partyId}
                          href={`/parties/${item.partyId}`}
                          className="inline-flex items-center gap-1 rounded-full border border-[#243424] bg-[#0B120B] px-2.5 py-0.5 text-[11px] text-[#C6D0C0] transition-colors hover:border-[#456245]"
                        >
                          <span>{item.partyName}:</span>
                          <span
                            className={
                              item.netPaise > 0
                                ? "font-semibold text-[#34D399]"
                                : item.netPaise < 0
                                  ? "font-semibold text-[#FB7185]"
                                  : "text-[#93A190]"
                            }
                          >
                            {formatPaise(item.netPaise, { showSign: true })}
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
