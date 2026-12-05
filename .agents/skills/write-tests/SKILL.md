---
name: write-tests
description: Write layered Vitest unit, API integration, cross-tenant isolation, entitlement-enforcement, and Playwright E2E tests using ephemeral in-memory state.
---

# Write Tests

Use this skill whenever adding or updating automated tests in ScholoNix.

## Procedure
1. **Test Hygiene**
   - Never use real student, guardian, or staff PII in fixtures.
   - Never write static credentials or tracked `.json` tokens; generate ephemeral test passwords (`randomBytes`) marked with `// gitleaks:allow` where appropriate.
   - Rely on `NODE_ENV === "test"` in-memory stores for fast, isolated test runs.
2. **Required Coverage Layers**
   - **Unit (`tests/unit/`)**: Pure calculations (minor-unit currency math, grading, calendar utilities) and React Testing Library component interactions (tab navigation, form validation, modals, Light/Dark attributes).
   - **API (`tests/api/`)**: Test `401` unauthenticated, `403` RBAC role checks, `403 FEATURE_LOCKED` / `QUOTA_EXCEEDED`, **cross-tenant isolation** (Tenant B cannot read/mutate Tenant A), conflict checks (`409`), and happy-path CRUD.
   - **E2E (`tests/e2e/`)**: Core multi-page browser flows with Playwright when UI routing/auth is affected.
3. **Run & Report**
   - Run ESLint (`--max-warnings 0`), `npx tsc --noEmit`, `npx vitest run`, and `node scripts/scan-secrets.js` after the final edit.
