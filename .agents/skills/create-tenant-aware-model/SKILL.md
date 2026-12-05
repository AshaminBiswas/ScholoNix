---
name: create-tenant-aware-model
description: Add a normalized Prisma model and idempotent SQL migration with mandatory school_id foreign key, composite indexes, and PostgreSQL Row-Level Security (RLS).
---

# Create Tenant-Aware Model

Use this skill before creating or altering any tenant-owned table in PostgreSQL / Prisma.

## Procedure
1. **Update `prisma/schema.prisma`**
   - Include `id String @id @default(uuid()) @db.Uuid`, `schoolId String @map("school_id") @db.Uuid`, `createdAt`, `updatedAt`.
   - Add `@relation(fields: [schoolId], references: [id], onDelete: Cascade)` and inverse relation on `School`.
   - Add composite indexes beginning with `schoolId` (`@@index([schoolId, ...])`) and tenant-scoped unique constraints (`@@unique([schoolId, ...])`).
   - Use `Int` minor units (`amount_paise` / `amount_minor`) for monetary fields.
2. **Create Idempotent SQL Migration (`prisma/migrations/<timestamp>_<name>/migration.sql`)**
   - Use `CREATE TABLE IF NOT EXISTS ...` and `DO $$ BEGIN ... EXCEPTION WHEN duplicate_object THEN NULL; END $$;` for constraints.
   - Enable and force RLS on every new tenant table:
     ```sql
     ALTER TABLE "public"."<table_name>" ENABLE ROW LEVEL SECURITY;
     ALTER TABLE "public"."<table_name>" FORCE ROW LEVEL SECURITY;
     DROP POLICY IF EXISTS "tenant_isolation_policy" ON "public"."<table_name>";
     CREATE POLICY "tenant_isolation_policy" ON "public"."<table_name>"
       USING ("school_id"::text = current_setting('app.current_school_id', true))
       WITH CHECK ("school_id"::text = current_setting('app.current_school_id', true));
     ```
3. **Validate**
   - Run `npx prisma validate` and `npx prisma generate`.
   - Never run destructive migrations without asking the user first.
