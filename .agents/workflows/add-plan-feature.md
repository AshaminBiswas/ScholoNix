---
description: Add a new plan-gated feature flag or quota limit across backend, Company Admin, and UI
---

# /add-plan-feature Workflow

1. Add the `FeatureModuleKey` or `TenantQuotaKey` in `src/modules/platform/feature-engine.ts`.
2. Set tier defaults (`ESSENTIAL`, `PROFESSIONAL`, `ENTERPRISE`, `CUSTOM`) and update `.agents/memory/entitlement-catalog.md`.
3. Enforce server-side checks via `entitlementService` / `resolveApiTenantActor({ requiredModule })` on every affected route and BullMQ worker.
4. Expose the toggle/limit in Company Admin Plan & Tenant Override views (`src/modules/platform/`).
5. Gate Web/Mobile UI controls using the session bootstrap `EntitlementSnapshot`.
6. Add negative API tests confirming `403 FEATURE_LOCKED` / `QUOTA_EXCEEDED` for lower plans and `SUSPENDED` tenants.
7. Run ESLint (`--max-warnings 0`), `tsc --noEmit`, and Vitest.
