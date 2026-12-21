# ScholoNix Load Testing Suite (`tests/load/`)

Grafana **k6** load-testing scenarios built for **ScholoNix** (Next.js production build / staging Load Balancer + Prometheus + Grafana).

> **Safety Rule:** Always run against **staging** or a local production build (`pnpm build && pnpm start`) with synthetic data. Never run load tests against live production or real student/guardian data.

## Structure

```text
tests/load/
├── config.js                   # Shared env vars, auth headers & thresholds
├── scenarios/
│   ├── smoke.js                # 5 VUs / 30s baseline sanity check
│   ├── http-mixed-load.js      # Peak load (20 -> 100 -> 200 VUs): health, pricing, dashboard
│   ├── stress.js               # Breaking-point ramp (50 -> 150 -> 300 -> 500 VUs)
│   ├── spike.js                # Sudden surge (20 -> 300 VUs)
│   └── live-bus-gps.js         # Driver GPS POST ingestion load (5s ping interval)
├── runners/
│   └── run-load-test.ps1       # Windows PowerShell helper runner
└── results/                    # Gitignored JSON summary exports (--summary-export)
```

## Prerequisites

Install k6 on Windows:
```powershell
winget install k6 --source winget
```

## Quick Start

```powershell
# 1. Start Prometheus + Grafana (optional side-by-side dashboard; set GRAFANA_ADMIN_PASSWORD in your shell first)
docker compose -f monitoring/docker-compose.monitoring.yml up -d

# 2. Run smoke test
pnpm test:load:smoke

# 3. Run full mixed load test (via npm script or PowerShell runner)
.\tests\load\runners\run-load-test.ps1 `
  -Scenario mixed `
  -BaseUrl "https://staging-school.scholonix.com" `
  -TenantSlug "demo-school" `
  -SessionCookie "scholonix_session=PASTE_STAGING_COOKIE" `
  -SaveSummary

# 4. Run Live Bus GPS ingestion test
.\tests\load\runners\run-load-test.ps1 `
  -Scenario gps `
  -BaseUrl "https://staging-school.scholonix.com" `
  -AuthBearerToken "PASTE_STAGING_DRIVER_TOKEN" `
  -TestTripId "SYNTHETIC_TRIP_ID" `
  -TestBusId "SYNTHETIC_BUS_ID"
```

Never commit cookies, tokens, or `tests/load/results/*.json` files.
