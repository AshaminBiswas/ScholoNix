# Cloudflare Workers + Durable Objects Deployment Guide (Zero Credit Card)

Free Tier (`100,000 requests/day` + SQLite-backed Durable Objects + WebSocket Hibernation API with **0 GB-seconds** idle ping cost). No credit card required!

## 1. Edit `wrangler.jsonc` non-secret URLs
Update `vars.BACKEND_API_URL` to your deployed Next.js/Vercel URL (e.g. `https://www.scholonix.com`) and add your frontend origin(s) to `vars.CORS_ORIGINS`.

## 2. Login, Set Secret & Deploy (4 Commands)
```bash
cd apps/realtime-cf
npx wrangler login
npx wrangler secret put SOCKET_TOKEN_SECRET   # paste EXACT same value as Vercel
npx wrangler deploy
```
Copy the deployed Worker URL, e.g. `https://scholonix-realtime-cf.<your-subdomain>.workers.dev`.

## 3. Update Vercel Environment Variables (and Mobile EAS)
In Vercel (Production / Preview):
```env
NEXT_PUBLIC_REALTIME_URL="https://scholonix-realtime-cf.<your-subdomain>.workers.dev"
REALTIME_TRANSPORT="cloudflare-ws"
REALTIME_CF_URL="https://scholonix-realtime-cf.<your-subdomain>.workers.dev"
SOCKET_TOKEN_SECRET="<SAME-VALUE-AS-WRANGLER-SECRET>"
```
In `apps/campus/eas.json` and `apps/driver/eas.json`, update `EXPO_PUBLIC_REALTIME_URL` to that same `workers.dev` URL before running `eas build`.

## 4. Verify & Rollback
- Health: `curl https://scholonix-realtime-cf.<your-subdomain>.workers.dev/health`
- Logs: `npx wrangler tail`
- Rollback: `npx wrangler deployments list` then `npx wrangler rollback`
- Note: Calls use **free Google STUN** by default (`stun.l.google.com:19302`). If you ever host your own free `coturn` server later, set `TURN_URLS` and `TURN_STATIC_SECRET` with `npx wrangler secret put`.
