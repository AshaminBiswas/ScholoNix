# Plan & Entitlement Catalog

Source of truth in code: [feature-engine.ts](file:///d:/ScholoNix/src/modules/platform/feature-engine.ts), [rbac-matrix.ts](file:///d:/ScholoNix/src/modules/platform/rbac-matrix.ts), and [entitlement-service.ts](file:///d:/ScholoNix/src/server/authorization/entitlement-service.ts).

## Plan Tiers
- `ESSENTIAL` *(Basic)*
- `PROFESSIONAL` *(Standard)*
- `ENTERPRISE` *(Premium)*
- `CUSTOM` *(Contract overrides)*

## Active Feature Module Keys (`FeatureModuleKey`, 34 modules)
- Core: `admissions`, `enquiries`, `admittedStudents`, `students`, `parents`, `idCards`
- Academic: `academics`, `teachers`, `attendance`, `examsResults`, `resources`, `leaderboard`
- Operations & Comms: `staff`, `feeLedgers`, `reportsExport`, `communications`, `smsAlerts`, `customFields`, `transportLiveGps`, `library`, `documents`, `commsVoiceNotes`, `commsP2pCalls`, `commsFileUploads`, `commsWhatsapp`
- Portals: `portalAdmin`, `portalTeacher`, `portalParent`, `portalStudent`
- Enterprise: `crmIntegration`, `commsGroupCalls`, `customDomain`, `multiBranch`, `apiAccess`

## Quantitative Quotas (`TenantQuotaKey` + Extended Comms Quotas)
- Core (`TenantLimits`): `maxStudents`, `maxStaff`, `maxTeachers`, `maxBranches`, `maxStorageMb`
- Extended Comms (`ExtendedCommsQuotas`): `maxChatAttachmentMb` (up to `100`), `maxDailyCallMinutes`, `monthlySmsQuota`, `monthlyWhatsappQuota`

## Role-Based Subscription Capabilities (`SubscriptionTenantRole`)
- Roles: `ADMIN`, `TEACHER`, `STAFF`, `PARENT`, `STUDENT`, `DRIVER`
- Actions: `canRead`, `canWrite`, `canCall`, `canVoiceNote`, `canUploadFiles`, `canExport`
- Resolved by `resolveEffectiveRoleCapability()` respecting global kill switches, module entitlements, and school role overrides.

## Caching & Enforcement Rule
- Both backend (`entitlementService` / `resolveApiTenantActor`) and UI (`EntitlementSnapshot`) enforce plan access and `SUSPENDED` / `GRACE_PERIOD` lifecycle rules.
- Plan edits invalidate cached tenant entitlements in **O(1)** using Redis version tokens (`entitlements:plan:ver:code:{code}`, `entitlements:plan:ver:tier:{tier}`) — never via full-table `db.school.findMany()` scans.
