# ScholoNix Domain Glossary

- **School / Tenant (`schoolId`, `schoolSlug`)**: Isolated educational institution boundary enforced via PostgreSQL RLS and host-only session cookies.
- **Academic Year (`academicYear`)**: School-configured session span (e.g. `2026 – 2027`) containing `AcademicTerm`s, `AcademicClass`es, `AcademicSection`s, `TimetableSlot`s, and `SchoolEvent`s.
- **Guardian Link (`StudentGuardianLink`)**: Explicit relationship mapping a `Guardian`/`Parent` user to one or more `Student` wards, controlling portal visibility, pickup, and fee-payer permissions.
- **Entitlement Snapshot (`EffectiveTenantEntitlements`)**: Compiled per-tenant permissions and quotas merging Plan defaults + Add-ons + `SchoolFeatureEntitlement` overrides.
- **Minor Units (`amountPaise` / `amountMinor`)**: Integer representation of currency (e.g., `100` = ₹1.00 or \$1.00) paired with `currencyCode` to avoid floating-point rounding bugs.
- **Bus Trip (`BusTrip`)**: Active transport run owned by a `Driver` on a `Route`, streaming GPS coordinates while active and logging student pickup/drop checkpoints.
