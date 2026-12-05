---
description: Safely validate, review, and apply PostgreSQL + Prisma migrations with RLS verification
---

# /migrate-db Workflow

1. Inspect `prisma/schema.prisma` and confirm every new tenant table has `school_id`, composite indexes, and no destructive column/table drops without explicit user confirmation.
2. Validate schema:
   ```powershell
   npx prisma validate
   ```
3. Generate or inspect the SQL migration under `prisma/migrations/<timestamp>_<name>/migration.sql`:
   - Confirm `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY` exist on every tenant table.
   - Confirm `tenant_isolation_policy` checks `current_setting('app.current_school_id', true)`.
4. Regenerate Prisma Client:
   ```powershell
   npx prisma generate
   ```
5. Dry-run bootstrap/migration against target environment when `DATABASE_URL` is configured:
   ```powershell
   node scripts/bootstrap-postgres.mjs --dry-run
   ```
6. Run tenant-isolation API tests (`npx vitest run tests/api`) to confirm zero regressions.
