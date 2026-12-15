import { AlertTriangle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function SchemaSetupAlert({ message }: { message?: string }) {
  return (
    <Card className="border-[#357D39]/40 bg-[#121D12]">
      <CardHeader className="pb-2">
        <div className="flex items-center gap-2.5 text-[#85BB65]">
          <AlertTriangle className="size-5 shrink-0" aria-hidden="true" />
          <CardTitle className="text-base text-[#F3F5F0]">
            Personal Finance Migration Needed (`0003_personal_finance.sql`)
          </CardTitle>
        </div>
      </CardHeader>
      <CardContent className="space-y-1.5 text-sm text-[#C6D0C0]">
        <p>
          Run{" "}
          <code className="rounded-lg bg-[#0C130C] border border-[#2C402C] px-2 py-0.5 font-mono text-xs text-[#85BB65]">
            supabase/migrations/0003_personal_finance.sql
          </code>{" "}
          in your Supabase SQL Editor to enable personal transactions and custom
          categories.
        </p>
        {message && (
          <p className="font-mono text-xs text-[#93A190]">Detail: {message}</p>
        )}
      </CardContent>
    </Card>
  );
}
