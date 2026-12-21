# syntax=docker/dockerfile:1.7

FROM node:22-alpine AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN corepack enable pnpm

# 1. Install dependencies with pnpm
FROM base AS deps
RUN apk add --no-cache libc6-compat
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/api/package.json ./apps/api/
COPY apps/campus/package.json ./apps/campus/
COPY apps/driver/package.json ./apps/driver/
COPY packages/mobile-shared/package.json ./packages/mobile-shared/
COPY packages/mobile-ui/package.json ./packages/mobile-ui/
RUN pnpm install --frozen-lockfile

# 2. Generate Prisma Client
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc tsconfig.json next-env.d.ts ./
COPY prisma ./prisma
COPY src ./src
COPY apps/api ./apps/api
COPY packages/mobile-shared ./packages/mobile-shared
RUN pnpm db:generate

# 3. Dedicated Fastify API server runtime
FROM base AS runner
ENV NODE_ENV=production
ENV API_PORT=4000
ENV API_HOST="0.0.0.0"

RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 apiuser

COPY --from=builder --chown=apiuser:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=apiuser:nodejs /app/package.json ./package.json
COPY --from=builder --chown=apiuser:nodejs /app/pnpm-workspace.yaml ./pnpm-workspace.yaml
COPY --from=builder --chown=apiuser:nodejs /app/.npmrc ./.npmrc
COPY --from=builder --chown=apiuser:nodejs /app/tsconfig.json ./tsconfig.json
COPY --from=builder --chown=apiuser:nodejs /app/next-env.d.ts ./next-env.d.ts
COPY --from=builder --chown=apiuser:nodejs /app/prisma ./prisma
COPY --from=builder --chown=apiuser:nodejs /app/src ./src
COPY --from=builder --chown=apiuser:nodejs /app/apps/api ./apps/api
COPY --from=builder --chown=apiuser:nodejs /app/packages/mobile-shared ./packages/mobile-shared

USER apiuser
EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:4000/api/health || exit 1

CMD ["pnpm", "--filter", "@scholonix/api", "start"]
