---
name: create-api-module
description: Scaffold a tenant-isolated, RBAC-protected, entitlement-guarded backend API module (types, Zod schemas, repository, service, App Router handler, and Vitest API tests).
---

# Create API Module

Use this skill whenever adding a new domain endpoint or backend module in ScholoNix.

## Procedure
1. **Define Domain Types & Schemas (`src/modules/<domain>/`)**
   - Add `types.ts` with interfaces, snapshot contracts, and integer minor-unit helpers (`amountPaise` / `amountMinor`).
   - Add `schemas.ts` with strict Zod validation schemas (`z.discriminatedUnion` for mutations). Keep zero `@/server` imports.
2. **Build Tenant-Scoped Repository (`src/server/school/<domain>-repository.ts`)**
   - Wrap all Prisma operations in a transaction executing `SELECT set_config('app.current_school_id', ${schoolId}, true)`.
   - Scope every `where` clause by `schoolId`.
   - Maintain an isolated in-memory store strictly for `NODE_ENV === "test"` or unprovisioned local fallback; never auto-seed fake operational records.
3. **Build Service Layer (`src/server/school/<domain>-service.ts`)**
   - Enforce RBAC via `authorize(actor, permission)`.
   - Enforce plan/feature entitlement and subscription status before mutations.
   - Emit immutable audit events via `logAuditEvent` and structured `logger.info` logs with `schoolId`.
4. **Expose Route Handler (`src/app/api/school/<domain>/route.ts`)**
   - Resolve authenticated tenant actor via `resolveApiTenantActor({ requiredModule, requiredPermission, allowedPortals })`.
   - Validate payload with Zod and wrap handlers in `try { ... } catch (error) { return toErrorResponse(error); }`.
5. **Verify**
   - Add `tests/api/<domain>.test.ts` covering `401`, `403` RBAC, `403 FEATURE_LOCKED`, cross-tenant isolation, and full CRUD.
   - Run ESLint (`--max-warnings 0`), `tsc --noEmit`, and Vitest.
