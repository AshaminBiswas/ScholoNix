/**
 * Static media asset URL resolver backed by ImageKit CDN when
 * NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT is configured, falling back cleanly
 * to local `public/` paths in offline or unconfigured environments.
 */
const DEFAULT_STATIC_FOLDER = "/scholonix/static";

export const STATIC_MEDIA_ASSETS = {
  logoFull: "/images/logo-clean.png",
  logoIcon: "/images/logo-icon-clean.png",
  logoStacked: "/images/logo-stacked-clean.png",
  logoEmail: "/images/scholonix-logo.png",
} as const;

export function resolveStaticAssetUrl(localAssetPath: string): string {
  const normalized = localAssetPath.startsWith("/")
    ? localAssetPath
    : `/${localAssetPath}`;
  const endpoint = (
    process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT ||
    process.env.IMAGEKIT_URL_ENDPOINT ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");

  if (!endpoint) {
    return normalized;
  }

  const baseFolder = (
    process.env.IMAGEKIT_BASE_FOLDER || "/scholonix"
  )
    .trim()
    .replace(/\/+$/, "");
  const staticRoot = baseFolder
    ? `${baseFolder}/static`
    : DEFAULT_STATIC_FOLDER;

  return `${endpoint}${staticRoot}${normalized}`;
}
