"use client";

import { useState } from "react";
import { format, parseISO } from "date-fns";
import { ChevronDown, ChevronUp, ReceiptIndianRupee } from "lucide-react";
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
import { formatPaise } from "@/lib/money/currency";
import type { MemberBalanceExplanation } from "@/lib/parties/ledger-math";
import type { PartyMemberWithProfile } from "@/lib/parties/queries";

interface BalanceInspectorProps {
  currentUserId: string;
  members: PartyMemberWithProfile[];
  explanationsByUser: Record<string, MemberBalanceExplanation>;
}

export function BalanceInspector({
  currentUserId,
  members,
  explanationsByUser,
}: BalanceInspectorProps) {
  const [expandedUserId, setExpandedUserId] = useState<string | null>(
    currentUserId,
  );

  const memberLookup = new Map(
    members.map((m) => [m.profile.id, m.profile]),
  );

  return (
    <Card>
      <CardHeader className="border-b border-[#1C281C] pb-4">
        <CardTitle>Member Net Positions &amp; Explanations</CardTitle>
        <CardDescription>
          Formula: Total Paid − Assigned Shares + Settlements Paid − Settlements
          Received. Inspect any member to verify every rupee.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 pt-5">
        {members.map(({ profile }) => {
          const explanation = explanationsByUser[profile.id];
          if (!explanation) return null;

          const { summary, expenseLines, settlementLines } = explanation;
          const isExpanded = expandedUserId === profile.id;
          const net = summary.netPositionPaise;
          const isSelf = profile.id === currentUserId;

          const statusBadge =
            net > 0 ? (
              <Badge variant="owed">
                {isSelf ? "Owed to you" : "Owed money"}
              </Badge>
            ) : net < 0 ? (
              <Badge variant="owe">{isSelf ? "You owe" : "Owes"}</Badge>
            ) : (
              <Badge variant="settled">Settled</Badge>
            );

          return (
            <div
              key={profile.id}
              className="rounded-2xl border border-[#263626] bg-[#0E150E] transition-colors"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#F3F5F0]">
                      {profile.display_name}
                    </span>
                    <span className="font-mono text-xs text-[#93A190]">
                      @{profile.username}
                    </span>
                    {isSelf && <Badge variant="secondary">You</Badge>}
                    {statusBadge}
                  </div>
                  <p className="mt-1 text-xs text-[#93A190]">
                    Paid {formatPaise(summary.paidPaise)} · Share{" "}
                    {formatPaise(summary.sharePaise)}
                    {summary.settlementsPaidPaise > 0
                      ? ` · Repaid ${formatPaise(summary.settlementsPaidPaise)}`
                      : ""}
                    {summary.settlementsReceivedPaise > 0
                      ? ` · Received ${formatPaise(summary.settlementsReceivedPaise)}`
                      : ""}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <MoneyAmount
                    paise={net}
                    tone={net > 0 ? "owed" : net < 0 ? "owe" : "settled"}
                    showSign
                    className="text-base"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-expanded={isExpanded}
                    onClick={() =>
                      setExpandedUserId(isExpanded ? null : profile.id)
                    }
                  >
                    <span>{isExpanded ? "Hide math" : "Inspect math"}</span>
                    {isExpanded ? (
                      <ChevronUp className="size-3.5" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="size-3.5" aria-hidden="true" />
                    )}
                  </Button>
                </div>
              </div>

              {isExpanded && (
                <div className="space-y-4 border-t border-[#1C281C] bg-[#121B12]/70 p-4 text-xs">
                  <div>
                    <p className="font-semibold text-[#F3F5F0]">
                      Contributing Expenses ({expenseLines.length})
                    </p>
                    {expenseLines.length === 0 ? (
                      <p className="mt-1 text-[#93A190]">
                        No active expenses affect @{profile.username}.
                      </p>
                    ) : (
                      <ul className="mt-2 divide-y divide-[#1C281C] rounded-xl border border-[#263626] bg-[#0C130C]">
                        {expenseLines.map((line) => (
                          <li
                            key={line.expenseId}
                            className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5"
                          >
                            <div>
                              <span className="font-medium text-[#F3F5F0]">
                                {line.title}
                              </span>{" "}
                              <span className="text-[#93A190]">
                                ·{" "}
                                {format(
                                  parseISO(line.occurredAt),
                                  "dd MMM yyyy",
                                )}{" "}
                                (Bill {formatPaise(line.totalPaise)})
                              </span>
                              <p className="text-[11px] text-[#93A190]">
                                Paid {formatPaise(line.paidByUserPaise)} − Share{" "}
                                {formatPaise(line.userSharePaise)}
                              </p>
                            </div>
                            <MoneyAmount
                              paise={line.netImpactPaise}
                              tone={
                                line.netImpactPaise > 0
                                  ? "owed"
                                  : line.netImpactPaise < 0
                                    ? "owe"
                                    : "settled"
                              }
                              showSign
                              className="text-xs"
                            />
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div>
                    <p className="font-semibold text-[#F3F5F0]">
                      Manual Settlements ({settlementLines.length})
                    </p>
                    {settlementLines.length === 0 ? (
                      <p className="mt-1 text-[#93A190]">
                        No settlements recorded for @{profile.username} yet.
                      </p>
                    ) : (
                      <ul className="mt-2 divide-y divide-[#1C281C] rounded-xl border border-[#263626] bg-[#0C130C]">
                        {settlementLines.map((st) => {
                          const other = memberLookup.get(st.counterpartyId);
                          const signedImpact =
                            st.direction === "paid"
                              ? st.amountPaise
                              : -st.amountPaise;
                          return (
                            <li
                              key={st.settlementId}
                              className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5"
                            >
                              <div>
                                <span className="font-medium text-[#F3F5F0]">
                                  {st.direction === "paid"
                                    ? `Paid to @${other?.username ?? "member"}`
                                    : `Received from @${other?.username ?? "member"}`}
                                </span>{" "}
                                <span className="text-[#93A190]">
                                  ·{" "}
                                  {format(
                                    parseISO(st.occurredAt),
                                    "dd MMM yyyy",
                                  )}
                                  {st.note ? ` · ${st.note}` : ""}
                                </span>
                                <div className="mt-1">
                                  <Badge
                                    variant="pending"
                                    className="text-[10px]"
                                  >
                                    Manual · Self-reported
                                  </Badge>
                                </div>
                              </div>
                              <MoneyAmount
                                paise={signedImpact}
                                tone={signedImpact >= 0 ? "owed" : "owe"}
                                showSign
                                className="text-xs"
                              />
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-[#263626] bg-[#0C130C] px-3.5 py-2.5 font-semibold text-[#F3F5F0]">
                    <span className="inline-flex items-center gap-1.5">
                      <ReceiptIndianRupee
                        className="size-3.5 text-[#357D39]"
                        aria-hidden="true"
                      />
                      Reconciled Net Position
                    </span>
                    <MoneyAmount
                      paise={net}
                      tone={net > 0 ? "owed" : net < 0 ? "owe" : "settled"}
                      showSign
                      className="text-xs"
                    />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
