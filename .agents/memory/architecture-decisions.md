# Architecture Decisions (ADRs)

1. **Surface Separation (Host-Based Routing)**:
   - `scholonix.com` / `www.scholonix.com` -> Public Marketing (`(marketing)/*`, `/register`, `/api/public/*`).
   - `<schoolSlug>.scholonix.com` (+ verified custom CNAMEs) -> School Tenant Portal & Per-School Login (`(school)/[schoolSlug]/*`).
   - `admin.scholonix.com` -> Internal Company Super Admin (`(platform)/admin/*`).
   - Tenant web cookies are **host-only** (no wildcard `Domain=`).
2. **Hybrid 2-App Mobile Strategy (Expo React Native)**:
   - **Campus App**: Parent, Teacher, Student roles in one app; **never** requests `ACCESS_BACKGROUND_LOCATION`.
   - **Driver App**: Separate app dedicated to route navigation, student pickup/drop, background GPS streaming, and SOS.
3. **Multi-Tenancy**:
   - Shared PostgreSQL schema with `school_id UUID NOT NULL` + **PostgreSQL Row-Level Security (`FORCE ROW LEVEL SECURITY`)** via `set_config('app.current_school_id', ...)`.
   - Regional data-plane sharding (`ap-south-1`, `eu-central-1`, `us-east-1`) routed via platform `TenantDirectory` metadata.
4. **Financial Precision**:
   - All money stored as integer minor units (`amountPaise` / `amountMinor` + `currencyCode`), never floats.
5. **Live Bus GPS Cost Control**:
   - Driver pings Redis Geo/Streams every 10–15s only during active trips; WebSocket fan-out runs only when parents are actively viewing the map; route breadcrumbs batch-flush to Postgres.
6. **Zero Hardcoded School Defaults**:
   - New school tenants start with empty operational catalogs (no auto-seeded subjects, classes, departments, event categories, book categories, or certificate templates).
