import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export async function GET() {
  const configured = isSupabaseConfigured();

  return NextResponse.json({
    app: "PaisaParty",
    status: "ok",
    databaseConfigured: configured,
    timestamp: new Date().toISOString(),
  });
}
