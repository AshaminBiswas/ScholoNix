---
name: add-feature-flag
description: Register a new plan-gated feature or quota limit across the entitlement catalog, backend guards, Company Admin overrides, and Web/Mobile UI gates.
---

# Add Feature Flag & Entitlement

Use this skill when introducing any plan-controlled feature, module, or quantitative quota.

## Procedure
1. **Register Feature Key**
   - Add the canonical `featureKey` (and optional `quotaKey`) to `src/modules/platform/feature-engine.ts` and `.agents/memory/entitlement-catalog.md`.
   - Define defaults per plan tier (`BASIC` / `ESSENTIAL`, `STANDARD` / `PROFESSIONAL`, `PREMIUM` / `ENTERPRISE`, `CUSTOM`).
2. **Enforce at Backend (Mandatory)**
   - Ensure every API route and BullMQ worker handling the feature invokes `entitlementService` / `resolveApiTenantActor({ requiredModule })`.
   - Return `403` with structured `FEATURE_LOCKED` or `QUOTA_EXCEEDED` error payload (`FeatureNotEntitledError` / `QuotaExceededError`).
   - Invalidate tenant entitlement cache whenever Company Admin updates a plan or `SchoolFeatureEntitlement` override.
3. **Gate at UI (Web & Mobile)**
   - Read effective entitlements from session bootstrap snapshot; render locked state / upgrade CTA when disabled, never relying on UI hiding alone.
4. **Test**
   - Add negative tests proving a tenant on a lower plan or `SUSPENDED` subscription receives `403` even when calling the API directly.
