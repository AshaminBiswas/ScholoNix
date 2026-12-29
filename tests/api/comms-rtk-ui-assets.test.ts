import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import {
  RTK_UI_DIST_ROOT,
  RTK_WEB_KIT_BUNDLE_PATH,
  resolveRtkUiServedAssetPath,
  resolveSafeRtkUiAssetPath,
} from "@/lib/comms/rtk-ui-assets";
import { GET, HEAD, OPTIONS } from "@/app/api/school/comms/rtk-ui/[...asset]/route";

describe("RealtimeKit UI ESM static asset endpoint & path safety", () => {
  it("resolves valid ESM entrypoint, chunk paths, and single-bundle rtk-web-kit.js", () => {
    const resolvedEntry = resolveSafeRtkUiAssetPath(["realtimekit-ui.esm.js"]);
    expect(resolvedEntry).toBe(path.join(RTK_UI_DIST_ROOT, "realtimekit-ui.esm.js"));

    const resolvedChunk = resolveSafeRtkUiAssetPath(["p-15051a57.entry.js"]);
    expect(resolvedChunk).toBe(path.join(RTK_UI_DIST_ROOT, "p-15051a57.entry.js"));

    expect(resolveRtkUiServedAssetPath(["rtk-web-kit.js"])).toBe(RTK_WEB_KIT_BUNDLE_PATH);
    expect(fs.existsSync(RTK_WEB_KIT_BUNDLE_PATH)).toBe(true);
  });

  it("blocks path traversal, nested parent dots, empty segments, and non-.js extensions", () => {
    expect(resolveSafeRtkUiAssetPath([])).toBeNull();
    expect(resolveSafeRtkUiAssetPath([".."])).toBeNull();
    expect(resolveSafeRtkUiAssetPath(["..", "..", "package.json"])).toBeNull();
    expect(resolveSafeRtkUiAssetPath(["foo..bar.js"])).toBeNull();
    expect(resolveSafeRtkUiAssetPath(["/etc/passwd.js"])).toBeNull();
    expect(resolveSafeRtkUiAssetPath(["sub/file.js"])).toBeNull();
    expect(resolveSafeRtkUiAssetPath(["realtimekit-ui.esm.js.map"])).toBeNull();
    expect(resolveSafeRtkUiAssetPath(["manifest.json"])).toBeNull();
    expect(resolveSafeRtkUiAssetPath(["a", "b", "c", "d", "e.js"])).toBeNull();
    expect(resolveRtkUiServedAssetPath(["..", "rtk-web-kit.js"])).toBeNull();
  });

  it("serves rtk-web-kit.js and legacy ESM assets with cross-origin headers on GET, HEAD, and OPTIONS", async () => {
    const kitReq = new NextRequest(
      "http://localhost:3000/api/school/comms/rtk-ui/rtk-web-kit.js",
    );
    const kitRes = await GET(kitReq, {
      params: Promise.resolve({ asset: ["rtk-web-kit.js"] }),
    });
    expect(kitRes.status).toBe(200);
    expect(kitRes.headers.get("Content-Type")).toBe("application/javascript; charset=utf-8");
    expect(kitRes.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(kitRes.headers.get("Cross-Origin-Resource-Policy")).toBe("cross-origin");
    expect(kitRes.headers.get("X-Content-Type-Options")).toBe("nosniff");
    const kitBody = await kitRes.text();
    expect(kitBody).toContain("rtk-meeting");
    expect(kitBody).toContain("__SCHOLONIX_RTK_UI__");
    expect(kitBody).toContain("componentOnReady");

    const optRes = await OPTIONS();
    expect(optRes.status).toBe(204);
    expect(optRes.headers.get("Access-Control-Allow-Origin")).toBe("*");

    const req = new NextRequest(
      "http://localhost:3000/api/school/comms/rtk-ui/realtimekit-ui.esm.js",
    );
    const res = await GET(req, {
      params: Promise.resolve({ asset: ["realtimekit-ui.esm.js"] }),
    });
    expect(res.status).toBe(200);
    const body = await res.text();
    expect(body).toContain("rtk-meeting");

    const headRes = await HEAD(req, {
      params: Promise.resolve({ asset: ["p-15051a57.entry.js"] }),
    });
    expect(headRes.status).toBe(200);
    expect(Number(headRes.headers.get("Content-Length"))).toBeGreaterThan(100);
  });

  it("returns 404 for traversal attempts and nonexistent asset chunks", async () => {
    const req = new NextRequest(
      "http://localhost:3000/api/school/comms/rtk-ui/package.json",
    );
    const traversalRes = await GET(req, {
      params: Promise.resolve({ asset: ["..", "..", "package.json"] }),
    });
    expect(traversalRes.status).toBe(404);

    const missingRes = await GET(req, {
      params: Promise.resolve({ asset: ["nonexistent-chunk-123.js"] }),
    });
    expect(missingRes.status).toBe(404);

    const headMissingRes = await HEAD(req, {
      params: Promise.resolve({ asset: ["..", "package.json"] }),
    });
    expect(headMissingRes.status).toBe(404);
  });
});
