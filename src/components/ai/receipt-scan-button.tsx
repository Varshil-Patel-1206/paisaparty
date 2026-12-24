"use client";

import { useRef, useState } from "react";
import { Camera, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface ScannedReceiptData {
  title: string;
  amountRupees: string;
  occurredAt: string;
  category: string;
  notes?: string;
}

export function ReceiptScanButton({
  expenseCategories,
  onScanned,
}: {
  expenseCategories?: string[];
  onScanned: (data: ScannedReceiptData) => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    if (file.size > 5 * 1024 * 1024) {
      setError("Receipt image must be under 5 MB.");
      e.target.value = "";
      return;
    }

    setScanning(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Could not read image."));
        reader.readAsDataURL(file);
      });

      const mimeType =
        file.type === "image/png" ||
        file.type === "image/webp" ||
        file.type === "image/heic"
          ? file.type
          : "image/jpeg";

      const res = await fetch("/api/ai/scan-receipt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: dataUrl,
          mimeType,
          expenseCategories,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        parsed?: ScannedReceiptData;
        error?: string;
      };

      if (!res.ok || !json.parsed) {
        setError(json.error ?? "Could not scan receipt.");
        return;
      }

      onScanned(json.parsed);
    } catch {
      setError("Could not scan receipt right now.");
    } finally {
      setScanning(false);
      e.target.value = "";
    }
  }

  return (
    <div className="space-y-1">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => void handleFileChange(e)}
        className="hidden"
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={scanning}
        onClick={() => inputRef.current?.click()}
      >
        {scanning ? (
          <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
        ) : (
          <Camera className="size-3.5 text-[#85BB65]" aria-hidden="true" />
        )}
        {scanning ? "Scanning bill..." : "Scan receipt"}
      </Button>
      {error && <p className="text-[11px] text-rose-300">{error}</p>}
    </div>
  );
}
