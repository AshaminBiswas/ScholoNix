# ScholoNix Monitoring (Prometheus + Grafana)

GlitchTip / Sentry has been removed from this repository. Observability uses structured Pino logs (`src/lib/logger`) together with Prometheus metrics (`/api/metrics`) and Grafana dashboards/alerts.

## Quick Setup (Production HA)

1. Generate a random `METRICS_TOKEN` (32+ chars) and configure it on **both** App Server 1 and App Server 2.
2. Save that exact token locally on the monitoring server at `monitoring/prometheus/secrets/metrics_token` (never commit this file — it is ignored by `.gitignore`).
3. Update the target IPs in `monitoring/prometheus/prometheus.yml` (`10.0.0.11:3000`, `10.0.0.12:3000`) to match your private VPC addresses.
4. Set `GRAFANA_ADMIN_USER` and `GRAFANA_ADMIN_PASSWORD` in your environment (never commit real passwords).
5. Start the stack:
   ```bash
   docker compose -f monitoring/docker-compose.monitoring.yml up -d
   ```

## Security Notes

- Block `/api/metrics` from the public internet in Nginx (`return 404;` on the public server block) and scrape it strictly over the private VPC.
- Prometheus (`:9090`) and Grafana (`:3001`) bind to `127.0.0.1` by default — access Grafana over SSH tunnel, VPN, or an authenticated TLS reverse proxy.
- Never add `schoolId`, `userId`, email, phone numbers, or student PII as Prometheus metric labels.
