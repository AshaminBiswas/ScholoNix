# Plan & Entitlement Catalog

Source of truth in code: [feature-engine.ts](file:///d:/ScholoNix/src/modules/platform/feature-engine.ts) and [entitlement-service.ts](file:///d:/ScholoNix/src/server/authorization/entitlement-service.ts).

## Plan Tiers
- `ESSENTIAL` *(Basic)*
- `PROFESSIONAL` *(Standard)*
- `ENTERPRISE` *(Premium)*
- `CUSTOM` *(Contract overrides)*

## Active Feature Module Keys (`FeatureModuleKey`)
- Core: `admissions`, `enquiries`, `admittedStudents`, `academics`, `students`, `parents`, `teachers`, `staff`, `attendance`
- Finance & Assessments: `feeLedgers`, `examsResults`, `reportsExport`
- Communications & Extensibility: `communications`, `smsAlerts`, `customFields`, `crmIntegration`
- Portals: `portalAdmin`, `portalTeacher`, `portalParent`, `portalStudent`
- Enterprise: `multiBranch`, `apiAccess`
- Planned Fleet & Global Keys: `transport.live_gps`, `comms.whatsapp`, `custom_domain`

## Quantitative Quotas (`TenantQuotaKey`)
- `maxStudents`, `maxStaff`, `maxTeachers`, `maxBranches`, `maxStorageMb` *(+ planned `monthlySmsQuota`)*

## Enforcement Rule
- Both backend (`entitlementService` / `resolveApiTenantActor`) and UI (`EntitlementSnapshot`) enforce plan access and `SUSPENDED` / `GRACE_PERIOD` lifecycle rules.
