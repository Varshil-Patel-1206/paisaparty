import { Suspense } from "react";
import Link from "next/link";
import { Users } from "lucide-react";
import { JoinPartyButton } from "@/components/parties/join-party-button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireOnboardedUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

interface InvitePreview {
  id: string;
  name: string;
  description: string | null;
  member_count: number;
  already_member: boolean;
}

async function JoinContent({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  await requireOnboardedUser();
  const { token } = await params;
  const supabase = await createClient();

  const { data } = await supabase.rpc("get_party_invite_preview", {
    p_token: token,
  });
  const preview = data as InvitePreview | null;

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#070A07] p-6 text-[#F3F5F0]">
      <Card className="w-full max-w-md border-[#2C402C] bg-[#0F170F]">
        {!preview ? (
          <>
            <CardHeader>
              <CardTitle>Invite Link Expired or Invalid</CardTitle>
              <CardDescription>
                Ask the Party owner for an updated QR code or invite link.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link
                href="/parties"
                className="inline-flex w-full items-center justify-center rounded-full bg-[#EEF2E6] px-4 py-2.5 text-sm font-semibold text-[#111B11]"
              >
                Go to Parties
              </Link>
            </CardContent>
          </>
        ) : (
          <>
            <CardHeader className="text-center">
              <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-2xl bg-[#357D39]/20 text-[#85BB65]">
                <Users className="size-6" aria-hidden="true" />
              </div>
              <CardTitle className="text-2xl">{preview.name}</CardTitle>
              <CardDescription>
                {preview.description ||
                  `Join ${preview.member_count} ${preview.member_count === 1 ? "member" : "members"} splitting bills on PaisaParty.`}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <JoinPartyButton
                token={token}
                alreadyMember={preview.already_member}
                partyId={preview.id}
              />
              <Link
                href="/parties"
                className="block text-center text-xs text-[#93A190] hover:text-[#F3F5F0]"
              >
                Cancel and return to Parties
              </Link>
            </CardContent>
          </>
        )}
      </Card>
    </div>
  );
}

export default function JoinPartyPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#070A07] text-sm text-[#93A190]">
          Loading invite...
        </div>
      }
    >
      <JoinContent params={params} />
    </Suspense>
  );
}
