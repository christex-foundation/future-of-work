FROM node:24-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f AS base
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    NEXT_TELEMETRY_DISABLED=1 \
    HUSKY=0
RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && corepack enable \
    && corepack prepare pnpm@10.34.9 --activate
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml prisma.config.ts ./
COPY prisma ./prisma
COPY patches ./patches
ARG APP_ENV=development
ARG NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3000
ARG DATABASE_URL=postgresql://build:build@127.0.0.1:5432/build
ARG DATABASE_URL_UNPOOLED=postgresql://build:build@127.0.0.1:5432/build
RUN pnpm install --frozen-lockfile

FROM deps AS build
COPY . .
ARG APP_ENV=development
ARG NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3000
ARG DATABASE_URL=postgresql://build:build@127.0.0.1:5432/build
ARG DATABASE_URL_UNPOOLED=postgresql://build:build@127.0.0.1:5432/build
ARG NEXT_PUBLIC_PRIVY_APP_ID=build-placeholder-0000000
ARG PRIVY_APP_SECRET=build-placeholder
ARG PRIVY_VERIFICATION_KEY=build-placeholder
ARG WEBHOOK_SECRET=whsec_YnVpbGQtcGxhY2Vob2xkZXI=
ARG RESEND_API_KEY=build-placeholder
ARG NEXT_PUBLIC_RPC_URL=example.invalid
ARG NEXT_PUBLIC_RPC_WS_URL=wss://example.invalid
ARG GIT_SHA=unknown
ENV GIT_SHA=$GIT_SHA
RUN pnpm build

FROM deps AS migrate
USER node
CMD ["pnpm", "exec", "prisma", "migrate", "deploy"]

FROM node:24-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f AS app
RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    NEXT_TELEMETRY_DISABLED=1 \
    NODE_OPTIONS=--max-old-space-size=1536
ARG GIT_SHA=unknown
ENV GIT_SHA=$GIT_SHA
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/.next/static ./.next/static
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/healthz').then((response)=>process.exit(response.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node", "server.js"]
