function resolvePublicAppUrl(): string {
  const configured =
    process.env.NEXT_PUBLIC_APP_URL?.trim() || process.env.APP_URL?.trim();
  const vercelHost =
    process.env.VERCEL_ENV === "preview"
      ? process.env.VERCEL_URL?.trim()
      : process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim() || process.env.VERCEL_URL?.trim();

  if (configured && (!vercelHost || !configured.includes("localhost"))) {
    return configured.replace(/\/+$/, "");
  }
  if (vercelHost) {
    return `https://${vercelHost.replace(/^https?:\/\//i, "").replace(/\/+$/, "")}`;
  }
  return "http://localhost:3000";
}

const rootDomain =
  process.env.NEXT_PUBLIC_ROOT_DOMAIN?.trim() ||
  process.env.ROOT_DOMAIN?.trim() ||
  "scholonix.com";

export const siteConfig = {
  name: process.env.NEXT_PUBLIC_APP_NAME ?? "ScholoNix",
  description:
    "ScholoNix - Modern multi-tenant school management SaaS platform built for schools, trusted by educators.",
  url: resolvePublicAppUrl(),
  rootDomain,
  appUrl: process.env.APP_URL?.trim() || `https://app.${rootDomain}`,
  adminUrl: process.env.ADMIN_URL?.trim() || `https://admin.${rootDomain}`,
  apiUrl: process.env.API_URL?.trim() || `https://api.${rootDomain}`,
} as const;
