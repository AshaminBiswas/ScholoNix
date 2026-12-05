---
description: Mandatory multi-tenant isolation and PostgreSQL Row-Level Security (RLS) rules
---

# Tenant Isolation & PostgreSQL RLS Rules

1. **Tenant Column & Indexes**
   - Every tenant-owned database table MUST define `school_id UUID NOT NULL` with a foreign key to `schools(id)` and composite indexes starting with `school_id`.
   - Every migration adding a tenant-owned table MUST enable and force PostgreSQL RLS (`ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY`) with `tenant_isolation_policy` bound to `current_setting('app.current_school_id', true)`.

2. **Transaction-Scoped Context**
   - Every tenant read/write in Prisma MUST run inside a transaction that sets `SELECT set_config('app.current_school_id', ${schoolId}, true)` before querying.
   - Never trust `Host`, query params, or request body `schoolId` over the authenticated `actor.schoolId` resolved from the session.

3. **Background Jobs, Exports, Files & Caches**
   - Every BullMQ job payload, Redis cache key (`tenant:${schoolId}:...`), R2/S3 storage key (`schools/${schoolId}/...`), PDF export, and CSV export MUST be strictly scoped to `schoolId`.
   - Cross-tenant platform admin queries MUST require `PLATFORM_SUPER_ADMIN` role and emit an immutable audit log entry.
