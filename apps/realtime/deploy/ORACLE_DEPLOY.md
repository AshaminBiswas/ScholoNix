# Oracle Cloud Always Free Deployment Runbook (`apps/realtime` + Caddy + Optional `coturn`)

## 1. Oracle Cloud VM & Firewall
- Shape: **Ubuntu 24.04 LTS**, `VM.Standard.A1.Flex` (Always Free ARM, 1–2 OCPU / 6–12 GB RAM) or `VM.Standard.E2.1.Micro`.
- Oracle **VCN Ingress Rules**:
  - `TCP 80`, `TCP 443` (`0.0.0.0/0`) — HTTPS / WSS via Caddy
  - *(Optional for `coturn` 4G/5G relay)*: `UDP 3478`, `TCP 3478`, `UDP 49152-49352` (`0.0.0.0/0`)
- DNS: Point `realtime.scholonix.com` (`A` record, **DNS only / grey cloud**) to the VM public IP.

## 2. Prepare `.env.realtime` on the VM (never commit this file)
```bash
NODE_ENV=production
REALTIME_PORT=4100
REALTIME_HOST=0.0.0.0
REALTIME_CORS_ORIGINS=https://www.scholonix.com,https://scholonix.com,https://admin.scholonix.com
SOCKET_TOKEN_SECRET=<EXACT_SAME_48_BYTE_SECRET_AS_VERCEL>
DATABASE_URL=<PRODUCTION_POSTGRES_URL>
REDIS_URL=<OPTIONAL_TCP_REDIS_URL_FOR_MULTI_REPLICA_AND_REST_BRIDGE>
EXPO_ACCESS_TOKEN=<OPTIONAL_EXPO_PUSH_ACCESS_TOKEN>
STUN_URLS=stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302
# Optional — uncomment only if you also start `--profile turn` (coturn):
# TURN_URLS=turn:realtime.scholonix.com:3478?transport=udp,turn:realtime.scholonix.com:3478?transport=tcp
# TURN_STATIC_SECRET=<SAME_SECRET_AS_turnserver.conf>
METRICS_TOKEN=<RANDOM_32_CHAR_TOKEN>
COMMS_RING_TIMEOUT_SECONDS=45
```

## 3. Launch (Messaging + HTTPS/WSS + Optional Free TURN)
```bash
cd apps/realtime/deploy
# Messaging + Google STUN calls:
sudo docker compose -f docker-compose.oracle.yml up -d --build

# Or with self-hosted free coturn relay for 4G/5G reliability:
cp turnserver.conf.template turnserver.conf   # fill IP, domain, TURN_STATIC_SECRET
sudo docker compose -f docker-compose.oracle.yml --profile turn up -d --build
```

## 4. Verify & Rollback
- Health: `curl https://realtime.scholonix.com/health`
- Readiness: `curl https://realtime.scholonix.com/readiness`
- Rollback: `git checkout <prev-tag> && sudo docker compose -f docker-compose.oracle.yml up -d --build`
- Note: `apps/realtime` stores all state in PostgreSQL/Redis — VM restarts lose zero messages or call logs.
