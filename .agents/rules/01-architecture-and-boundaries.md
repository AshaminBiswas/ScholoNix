---
description: Core architecture, module boundaries, and naming conventions for ScholoNix
---

# Architecture & Module Boundaries

1. **Strict Layer Separation**
   - Presentation layers (`src/app/**`, `src/components/**`, `src/modules/*/components/**`, mobile apps) MUST NEVER import `@/server/*`, `@/lib/configuration/env`, or `@prisma/client`.
   - Business logic lives in `src/server/*` services and repositories; API routes (`src/app/api/**`) only handle request parsing, actor resolution (`resolveApiTenantActor`), service invocation, and error serialization (`toErrorResponse`).

2. **Standard Module Structure**
   - Domain modules under `src/modules/<domain>/`:
     - `types.ts`: Domain interfaces, DTOs, and pure minor-unit/formatting helpers.
     - `schemas.ts`: Zod input validation schemas (no server imports).
     - `components/`: Pure React UI components with Light/Dark theme parity.
   - Server modules under `src/server/school/` (or `src/server/platform/`):
     - `<domain>-repository.ts`: Tenant-scoped Prisma + RLS queries (and isolated `NODE_ENV === "test"` memory store).
     - `<domain>-service.ts`: RBAC authorization (`authorize`), entitlement checks, business rules, and audit logging (`logAuditEvent`).

3. **Naming & Contracts**
   - Files: `kebab-case.ts` / `kebab-case.tsx`.
   - Types/Components: `PascalCase`.
   - Zod schemas: `camelCaseSchema`.
   - Every API response uses `{ success: true, ... }` or structured error codes (`VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `FEATURE_LOCKED`, `QUOTA_EXCEEDED`, `TENANT_MISMATCH`, `CONFLICT`, `NOT_FOUND`).
