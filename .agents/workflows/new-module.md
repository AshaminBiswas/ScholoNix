---
description: End-to-end checklist for adding a new tenant-scoped module in ScholoNix
---

# /new-module Workflow

Follow these steps in order when building a new school module:

1. **Schema & RLS** — Run `.agents/skills/create-tenant-aware-model/SKILL.md`:
   - Add normalized Prisma models with `schoolId` + indexes in `prisma/schema.prisma`.
   - Create an idempotent SQL migration with `ENABLE` + `FORCE ROW LEVEL SECURITY`.
   - Run `npx prisma validate` and `npx prisma generate`.
2. **Types & Validation** — Under `src/modules/<domain>/`:
   - Create `types.ts` (minor-unit currency types, snapshot DTOs) and `schemas.ts` (Zod).
3. **Entitlement Registration** — If plan-gated, run `.agents/skills/add-feature-flag/SKILL.md`.
4. **Repository, Service & API** — Run `.agents/skills/create-api-module/SKILL.md`:
   - Implement tenant-scoped Prisma+RLS repository (`src/server/school/<domain>-repository.ts`).
   - Implement RBAC + entitlement + audit-logged service (`src/server/school/<domain>-service.ts`).
   - Add `GET`/`POST`/`PATCH`/`DELETE` handlers in `src/app/api/school/<domain>/route.ts`.
5. **Web & Mobile UI**
   - Implement Light/Dark WCAG 2.2 AA components under `src/modules/<domain>/components/`.
   - Extract user-facing strings via `.agents/skills/i18n-string-extraction/SKILL.md`.
   - For mobile screens, run `.agents/skills/create-mobile-screen/SKILL.md`.
6. **Tests & Verification** — Run `.agents/skills/write-tests/SKILL.md`:
   - Verify ESLint (`--max-warnings 0`), `tsc --noEmit`, Vitest, and `node scripts/scan-secrets.js`.
