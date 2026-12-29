import path from "node:path";

export const RTK_UI_DIST_ROOT = path.resolve(
  process.cwd(),
  "node_modules",
  "@cloudflare",
  "realtimekit-ui",
  "dist",
  "realtimekit-ui",
);

export const RTK_WEB_KIT_BUNDLE_PATH = path.resolve(
  process.cwd(),
  "public",
  "rtk-ui",
  "rtk-web-kit.js",
);

const SAFE_SEGMENT_PATTERN = /^[A-Za-z0-9._-]+$/;

/**
 * Resolves a requested RealtimeKit UI asset relative path strictly inside the
 * installed `@cloudflare/realtimekit-ui/dist/realtimekit-ui` folder.
 * Returns null if any path segment attempts traversal or points to an unsupported asset type.
 */
export function resolveSafeRtkUiAssetPath(
  segments: readonly string[],
  rootDir: string = RTK_UI_DIST_ROOT,
): string | null {
  if (!Array.isArray(segments) || segments.length === 0 || segments.length > 4) {
    return null;
  }

  for (const segment of segments) {
    if (
      typeof segment !== "string" ||
      segment.length === 0 ||
      segment === "." ||
      segment === ".." ||
      segment.includes("..") ||
      !SAFE_SEGMENT_PATTERN.test(segment)
    ) {
      return null;
    }
  }

  const lastSegment = segments[segments.length - 1];
  if (!lastSegment || !lastSegment.endsWith(".js")) {
    return null;
  }

  const normalizedRoot = path.resolve(rootDir);
  const resolvedTarget = path.resolve(normalizedRoot, ...segments);
  const rootPrefix = normalizedRoot.endsWith(path.sep)
    ? normalizedRoot
    : `${normalizedRoot}${path.sep}`;

  if (!resolvedTarget.startsWith(rootPrefix)) {
    return null;
  }

  return resolvedTarget;
}

/**
 * Resolves a requested RealtimeKit UI asset path across either the pre-bundled
 * single-file web kit (`public/rtk-ui/rtk-web-kit.js`) or individual files in
 * `@cloudflare/realtimekit-ui/dist/realtimekit-ui`.
 */
export function resolveRtkUiServedAssetPath(
  segments: readonly string[],
  rootDir: string = RTK_UI_DIST_ROOT,
): string | null {
  if (
    Array.isArray(segments) &&
    segments.length === 1 &&
    segments[0] === "rtk-web-kit.js" &&
    path.resolve(rootDir) === path.resolve(RTK_UI_DIST_ROOT)
  ) {
    return RTK_WEB_KIT_BUNDLE_PATH;
  }

  return resolveSafeRtkUiAssetPath(segments, rootDir);
}
