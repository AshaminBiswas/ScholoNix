---
description: Entitlement enforcement, RBAC, finance, and security rules
---

# Entitlements, RBAC & Security Rules

1. **Never Bypass Entitlement Checks**
   - Every feature-gated API route, server action, and background worker MUST enforce entitlements server-side via `entitlementService` / `resolveApiTenantActor({ requiredModule })` before executing business logic.
   - UI gating (`<FeatureGate>` / hiding buttons) is UX only and NEVER substitutes for backend enforcement.
   - Suspended tenants (`SUSPENDED`) MUST block operational writes and portals while allowing admins to pay overdue invoices and export data.

2. **RBAC & Auth Hygiene**
   - Always check `authorize(actor, permission)` and portal scope (`allowedPortals`) in services/routes.
   - Web tenant cookies MUST be host-only (never set wildcard `Domain=`).
   - Mobile apps use short-lived access tokens + rotating refresh tokens; Driver background GPS permissions belong ONLY in the Driver app, never in the Campus app.

3. **Financial & Data Integrity**
   - Store all monetary values as integer minor units (`amountPaise` / `amountMinor`, `currencyCode`); never use floating-point arithmetic for currency.
   - Financial mutations MUST be transactional, idempotent (`idempotencyKey`), and audited (`logAuditEvent`).
   - Never commit `.env*` secrets, `.data/`, runtime tokens, or real student/guardian PII in fixtures or tests.
