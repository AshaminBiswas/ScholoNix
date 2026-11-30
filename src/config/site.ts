function resolvePublicAppUrl(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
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

export const siteConfig = {
  name: process.env.NEXT_PUBLIC_APP_NAME ?? "ScholoNix",
  description:
    "ScholoNix - Modern multi-tenant school management SaaS platform built for schools, trusted by educators.",
  url: resolvePublicAppUrl(),
} as const;
