# System Architecture

## 1. Architectural Style

This repository implements the structural foundation for a **Multi-Tenant School Management SaaS** using a **Modular Monolith** built on the Next.js App Router, TypeScript (strict mode), PostgreSQL (Prisma), and Redis.

A modular monolith was chosen over microservices to keep operational complexity low, preserve ACID transactional guarantees across tightly coupled school workflows (such as admissions, fee invoicing, payments, and attendance), and maintain strict compile-time module boundaries inside a single deployable Next.js codebase.

## 2. Current Implementation Scope

This repository has moved beyond its initial foundation and now contains implemented web, API, persistence, and mobile-app code:

- Next.js App Router web application with marketing, authentication, platform, and school surfaces.
- Domain modules under `src/modules/`, server-side services and repositories under `src/server/`, and 184 API route handlers under `src/app/api/` at the time of this review.
- PostgreSQL/Prisma persistence with 130 schema models and 40 checked-in migration directories at the time of this review. SQL migrations also install tenant RLS policies.
- Expo Campus and Driver apps under `apps/`, using shared API/types/i18n utilities from `packages/mobile-shared/`.
- Docker and CI configuration, Vitest unit/API/security suites, and Playwright browser suites.

Repository size counts are a snapshot and should be refreshed when this document is next revised. Module names and ownership should be verified against `src/modules/`; this is a modular monolith, not a set of separately deployed services.

## 3. High-Level System Context

```mermaid
flowchart TD
    Users["Web & Future Mobile Clients"] --> Edge["Next.js Edge Middleware (src/middleware.ts)"]
    Edge --> Portals["App Router Portals: (marketing), (auth), (platform), (school), (parent), (student)"]
    Edge --> API["HTTP API Routes (src/app/api/*)"]
    Portals --> Actions["Module Actions & Server Components"]
    API --> Services["Domain Services (src/modules/*/services)"]
    Actions --> Services
    Services --> Core["Server Core (src/server/*: auth, tenant, authorization, security, jobs)"]
    Services --> Repos["Module Repositories (src/modules/*/repositories)"]
    Repos --> Prisma["PostgreSQL via Prisma (RLS + Tenant Scope)"]
    Core --> Redis["Redis (Cache, Rate Limit, Durable Queues)"]
    Core --> Ext["External Integrations (Payments, Email, SMS, Object Storage)"]
```

## 4. Portal Route Groups

The App Router separates user surfaces into explicit route groups under `src/app/`:

| Route Group   | Intended Actors                                         | Trust & Tenant Scope                                              |
| :------------ | :------------------------------------------------------ | :---------------------------------------------------------------- |
| `(marketing)` | Public visitors                                         | Public, non-tenant, static/ISR friendly                           |
| `(auth)`      | Unauthenticated / onboarding users                      | Public entrypoints with rate limiting and CSRF/session protection |
| `(platform)`  | Platform Super Admins                                   | Global platform scope; explicit audited access controls           |
| `(school)`    | School Admins, Principals, Teachers, Accountants, Staff | Tenant-scoped (`schoolId` resolved from verified membership)      |
| `(parent)`    | Guardians / Parents                                     | Tenant-scoped + guardian-to-student relationship checks           |
| `(student)`   | Students                                                | Tenant-scoped + self-record access checks                         |
| `api`         | Webhooks, health checks, future mobile clients          | Versioned HTTP contracts; currently hosts `/api/health` only      |

## 5. Runtime Boundaries (Edge vs. Node.js)

- **Edge Runtime (`src/middleware.ts`)**: Used strictly for lightweight request correlation (`x-request-id`) and future coarse route gating. ESLint explicitly blocks importing `@prisma/client` or `@/server/database/*` into `src/middleware.ts`.
- **Node.js Runtime (`src/server/*`, `src/modules/*/services`, `src/modules/*/repositories`, `src/app/api/*`)**: Handles all database access, PostgreSQL tenant-context transactions, authentication verification, authorization checks, cryptographic webhooks, and background job producers.
- **Client Runtime (`"use client"` components, `src/hooks/*`, `src/stores/*`, `src/providers/*`)**: Strictly presentation and client interaction state. Protected from accidental server imports by both `"server-only"` (`src/server/server-only.ts`, `src/lib/configuration/env.ts`) and ESLint `no-restricted-imports` rules.

## 6. Architecture Decision Record (ADR-001: Modular Monolith)

- **Decision**: Adopt a single Next.js modular monolith with domain folders under `src/modules/` and shared privileged infrastructure under `src/server/`.
- **Alternatives Considered**:
  1. Separate Express/NestJS backend service + Next.js frontend: Adds deployment, type-sharing, auth-forwarding, and local-dev overhead before team scale requires it.
  2. Domain-based microservices: Introduces distributed transactions across financial/academic workflows and high operational overhead.
- **Consequences**:
  - Single CI/CD pipeline, unified TypeScript types, and transactional integrity via PostgreSQL.
  - Requires disciplined module boundary enforcement (ESLint rules, code review, and no cross-module repository writes).
- **Future Extraction Path**: Because business logic lives in `src/modules/<domain>/services/` and mobile clients consume versioned routes under `src/app/api/`, high-load workers (such as bulk report generation or notifications) can later run as separate Node worker processes sharing the same service modules without rewriting domain logic.
