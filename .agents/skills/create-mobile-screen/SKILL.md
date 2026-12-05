---
name: create-mobile-screen
description: Build a role-scoped React Native (Expo) screen for either the Campus App (Parent/Teacher/Student) or the Driver App with i18n, offline states, and Light/Dark support.
---

# Create Mobile Screen

Use this skill when building mobile screens in the hybrid Expo setup (Campus App vs Driver App).

## Procedure
1. **Verify App Surface & Permissions**
   - **Campus App** (Parent, Teacher, Student): MUST NEVER request or bundle `ACCESS_BACKGROUND_LOCATION` or fleet-only GPS permissions.
   - **Driver App**: Strictly for route navigation, student pickup/drop verification, background GPS streaming during active trips, and emergency SOS.
2. **Enforce Role & Entitlement Gates**
   - Check authenticated role (`PARENT`, `TEACHER`, `STUDENT`, `DRIVER`) and compiled `EntitlementSnapshot` before rendering actions.
   - Handle `SUSPENDED` / `FEATURE_LOCKED` gracefully with clear localized messaging.
3. **Implement Resilient UX**
   - Extract all copy into translation keys (`i18n`); avoid hardcoded strings.
   - Support Light & Dark themes, safe-area insets, loading skeletons, empty states, and offline-friendly retry/queueing (for Teacher attendance & Driver trip check-ins).
4. **Validate**
   - Verify TypeScript compilation, role/entitlement unit tests, and RTL layout mirroring.
