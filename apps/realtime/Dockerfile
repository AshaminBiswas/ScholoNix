FROM node:22-alpine AS base
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@10.12.1 --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY prisma ./prisma
COPY packages/comms-contracts/package.json ./packages/comms-contracts/package.json
COPY apps/realtime/package.json ./apps/realtime/package.json

RUN pnpm install --filter @scholonix/realtime... --frozen-lockfile

COPY packages/comms-contracts ./packages/comms-contracts
COPY apps/realtime ./apps/realtime

RUN pnpm prisma generate

ENV NODE_ENV=production
ENV REALTIME_PORT=4100
ENV REALTIME_HOST=0.0.0.0
EXPOSE 4100

CMD ["pnpm", "--filter", "@scholonix/realtime", "start"]
