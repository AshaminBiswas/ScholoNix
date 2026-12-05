# API & Error Conventions

## Request & Auth Flow
1. Every `/api/school/*` handler resolves context via `resolveApiTenantActor(req, { requiredModule, requiredPermission, allowedPortals })`.
2. Every `/api/platform/*` handler enforces `PLATFORM_SUPER_ADMIN` / platform staff role + audit logging.
3. Request bodies are validated with Zod `.parse()` / `.safeParse()`; all errors pass through `toErrorResponse(error)`.

## Response Envelope
- Success:
  ```json
  { "success": true, "data": ... }
  ```
  *(or domain keys like `{ "success": true, "snapshot": ... }`)*
- Error (`AppError` subclasses in `src/lib/errors.ts`):
  - `400 VALIDATION_ERROR`
  - `401 UNAUTHORIZED`
  - `403 FORBIDDEN` (RBAC or portal mismatch)
  - `403 FEATURE_LOCKED` (`FeatureNotEntitledError` — includes `requiredPlan` / `moduleKey`)
  - `403 QUOTA_EXCEEDED` (`QuotaExceededError` — includes `quotaKey` / limit)
  - `403 TENANT_MISMATCH` (`TenantMismatchError`)
  - `404 NOT_FOUND`
  - `409 CONFLICT` (duplicate code, timetable/venue double-booking)
  - `503 SERVICE_UNAVAILABLE` (unprovisioned DB tables or transient dependency outage)
