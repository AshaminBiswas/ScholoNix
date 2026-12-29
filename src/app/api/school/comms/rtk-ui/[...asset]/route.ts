import { promises as fs } from "node:fs";
import { NextRequest, NextResponse } from "next/server";
import { resolveRtkUiServedAssetPath } from "@/lib/comms/rtk-ui-assets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface CachedAssetEntry {
  content: Uint8Array<ArrayBuffer>;
  mtimeMs: number;
}

const assetBufferCache = new Map<string, CachedAssetEntry>();

function isAllowedRtkUiOrigin(origin: string): boolean {
  const configured = (process.env.MOBILE_CORS_ORIGINS || "")
    .split(",")
    .map((v) => v.trim().toLowerCase())
    .filter(Boolean);
  const normalized = origin.trim().toLowerCase();
  const isDevLan =
    process.env.NODE_ENV !== "production" &&
    /^https?:\/\/(192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/i.test(
      origin,
    );
  const isDevTunnel =
    process.env.NODE_ENV !== "production" &&
    /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/i.test(origin);
  return (
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin) ||
    isDevLan ||
    isDevTunnel ||
    /^https:\/\/([a-z0-9-]+\.)?scholonix\.com$/i.test(origin) ||
    configured.includes(normalized)
  );
}

function buildAssetHeaders(origin?: string | null): Record<string, string> {
  const allowOrigin = origin && isAllowedRtkUiOrigin(origin) ? origin : "*";
  return {
    "Content-Type": "application/javascript; charset=utf-8",
    "Cache-Control":
      process.env.NODE_ENV === "production"
        ? "public, max-age=0, must-revalidate"
        : "no-store",
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
    "Cross-Origin-Resource-Policy": "cross-origin",
    "X-Content-Type-Options": "nosniff",
    Vary: "Origin",
  };
}

async function readCachedAsset(targetPath: string): Promise<CachedAssetEntry | null> {
  try {
    const stat = await fs.stat(targetPath);
    if (!stat.isFile()) {
      return null;
    }
    const existing = assetBufferCache.get(targetPath);
    if (existing && existing.mtimeMs === stat.mtimeMs) {
      return existing;
    }
    const content = new Uint8Array(await fs.readFile(targetPath));
    const entry = { content, mtimeMs: stat.mtimeMs };
    assetBufferCache.set(targetPath, entry);
    return entry;
  } catch {
    assetBufferCache.delete(targetPath);
    return null;
  }
}

export async function OPTIONS(req?: NextRequest) {
  const origin = req?.headers.get("origin") || null;
  if (origin && !isAllowedRtkUiOrigin(origin)) {
    return NextResponse.json(
      { success: false, error: "Untrusted origin." },
      { status: 403 },
    );
  }
  return new NextResponse(null, {
    status: 204,
    headers: buildAssetHeaders(origin),
  });
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ asset: string[] }> },
) {
  const origin = req.headers.get("origin");
  if (origin && !isAllowedRtkUiOrigin(origin)) {
    return NextResponse.json(
      { success: false, error: "Untrusted origin." },
      { status: 403 },
    );
  }
  const { asset } = await context.params;
  const targetPath = resolveRtkUiServedAssetPath(asset);
  if (!targetPath) {
    return NextResponse.json(
      { success: false, error: "Invalid RealtimeKit UI asset path." },
      { status: 404 },
    );
  }

  const cached = await readCachedAsset(targetPath);
  if (!cached) {
    return NextResponse.json(
      { success: false, error: "RealtimeKit UI asset not found." },
      { status: 404 },
    );
  }

  return new NextResponse(cached.content, {
    status: 200,
    headers: {
      ...buildAssetHeaders(origin),
      "Content-Length": String(cached.content.byteLength),
    },
  });
}

export async function HEAD(
  req: NextRequest,
  context: { params: Promise<{ asset: string[] }> },
) {
  const origin = req.headers.get("origin");
  if (origin && !isAllowedRtkUiOrigin(origin)) {
    return new NextResponse(null, { status: 403 });
  }
  const { asset } = await context.params;
  const targetPath = resolveRtkUiServedAssetPath(asset);
  if (!targetPath) {
    return new NextResponse(null, { status: 404 });
  }

  try {
    const stat = await fs.stat(targetPath);
    if (!stat.isFile()) {
      return new NextResponse(null, { status: 404 });
    }
    return new NextResponse(null, {
      status: 200,
      headers: {
        ...buildAssetHeaders(origin),
        "Content-Length": String(stat.size),
      },
    });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}
