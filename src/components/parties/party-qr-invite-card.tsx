"use client";

import { useState } from "react";
import { Check, Copy, QrCode, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function PartyQrInviteCard({
  partyName,
  inviteToken,
}: {
  partyName: string;
  inviteToken?: string | null;
}) {
  const [copied, setCopied] = useState(false);

  if (!inviteToken) {
    return null;
  }

  const origin =
    typeof window !== "undefined"
      ? window.location.origin
      : "https://paisaparty-gilt.vercel.app";
  const joinUrl = `${origin}/join/${inviteToken}`;
  const qrSrc = `/api/qr?text=${encodeURIComponent(joinUrl)}`;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  }

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(
    `Join my "${partyName}" Party on PaisaParty to split bills easily:\n${joinUrl}`,
  )}`;

  return (
    <Card>
      <CardHeader className="border-b border-[#1C281C] pb-4">
        <div className="flex items-center gap-2">
          <QrCode className="size-4 text-[#85BB65]" aria-hidden="true" />
          <CardTitle className="text-base">Join via QR / Link</CardTitle>
        </div>
        <CardDescription>
          Friends can scan this QR code or open the link to join immediately.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col items-center gap-4 pt-5">
        <div className="overflow-hidden rounded-2xl border border-[#2C402C] bg-[#EEF2E6] p-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={qrSrc}
            alt={`QR code to join ${partyName}`}
            width={168}
            height={168}
            className="size-42"
          />
        </div>
        <div className="flex w-full flex-wrap gap-2">
          <Button
            type="button"
            variant="cream"
            size="sm"
            className="flex-1"
            onClick={() => void handleCopy()}
          >
            {copied ? (
              <Check className="size-3.5" aria-hidden="true" />
            ) : (
              <Copy className="size-3.5" aria-hidden="true" />
            )}
            {copied ? "Copied!" : "Copy link"}
          </Button>
          <Button type="button" variant="outline" size="sm" asChild>
            <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
              <Share2 className="size-3.5" aria-hidden="true" />
              WhatsApp
            </a>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
