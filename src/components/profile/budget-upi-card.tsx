"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, Target, Wallet } from "lucide-react";
import { savePreferencesAction } from "@/app/actions/profile";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function BudgetUpiCard({
  initialUpiId,
  initialBudgetPaise,
}: {
  initialUpiId?: string | null;
  initialBudgetPaise?: number | null;
}) {
  const router = useRouter();
  const [upiId, setUpiId] = useState(initialUpiId ?? "");
  const [budgetRupees, setBudgetRupees] = useState(
    initialBudgetPaise && initialBudgetPaise > 0
      ? String(Math.round(initialBudgetPaise / 100))
      : "",
  );
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);
    try {
      const res = await savePreferencesAction({
        upiId,
        monthlyBudgetRupees: budgetRupees,
      });
      if (!res.ok) {
        setFeedback({ ok: false, message: res.error ?? "Could not save." });
        return;
      }
      setFeedback({ ok: true, message: "UPI & monthly budget goal saved." });
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display text-lg">
          UPI &amp; Monthly Budget
        </CardTitle>
        <CardDescription>
          Used for 1-tap GPay/PhonePe links, WhatsApp reminders, and Dashboard budget alerts.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSave} className="space-y-4">
          {feedback && (
            <div
              className={
                feedback.ok
                  ? "flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/12 p-3 text-xs text-emerald-300"
                  : "rounded-xl border border-rose-500/35 bg-rose-950/60 p-3 text-xs text-rose-200"
              }
            >
              {feedback.ok && (
                <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="upi-id" className="inline-flex items-center gap-1.5">
              <Wallet className="size-3.5 text-[#85BB65]" aria-hidden="true" />
              Your UPI ID (optional)
            </Label>
            <Input
              id="upi-id"
              placeholder="yourname@okaxis"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="monthly-budget" className="inline-flex items-center gap-1.5">
              <Target className="size-3.5 text-[#85BB65]" aria-hidden="true" />
              Monthly Spending Budget (₹)
            </Label>
            <Input
              id="monthly-budget"
              type="number"
              min="1"
              step="1"
              placeholder="e.g. 15000"
              value={budgetRupees}
              onChange={(e) => setBudgetRupees(e.target.value)}
            />
            <p className="text-[11px] text-[#93A190]">
              Shows a progress bar on Dashboard with alerts at 80% and 100%.
            </p>
          </div>

          <Button type="submit" size="sm" disabled={saving}>
            {saving && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
            Save UPI &amp; budget
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
