import { NextResponse } from "next/server";
import QRCode from "qrcode";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const text = (searchParams.get("text") ?? "").trim();

  if (!text || text.length > 500) {
    return NextResponse.json({ error: "Invalid QR payload." }, { status: 400 });
  }

  try {
    const svg = await QRCode.toString(text, {
      type: "svg",
      margin: 2,
      width: 240,
      color: {
        dark: "#101910",
        light: "#EEF2E6",
      },
    });

    return new NextResponse(svg, {
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "public, max-age=86400",
      },
    });
  } catch {
    return NextResponse.json({ error: "Could not generate QR." }, { status: 500 });
  }
}
