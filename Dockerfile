# Production image. With Docker Compose, docker-compose.yml builds and runs all of this
# (docs/deployment.md, "Docker Compose"). By hand:
#
#   docker build --build-arg NEXT_PUBLIC_APP_URL=https://app.example.com -t deftbeam .
#   docker build --target migrate -t deftbeam-migrate .
#   docker run --rm --env-file .env.production deftbeam-migrate      # apply migrations first
#   docker run -p 3000:3000 --env-file .env.production deftbeam
#   docker build --target worker -t deftbeam-worker .                # optional: background jobs
#   docker run --env-file .env.production deftbeam-worker            # with JOBS_RUNNER=worker
#
# NEXT_PUBLIC_APP_URL is baked into the browser code at build time, so it's a build argument. With
# analytics on, so are ANALYTICS_PROVIDER and ANALYTICS_PAGE_VIEWS: public pages are built in
# advance, and only a build that knows both puts the page-view reporter in them.
# Every other variable is read at runtime from the environment you start the container with.
# See docs/deployment.md.

FROM node:22-alpine AS base
WORKDIR /app
RUN corepack enable

# Dependencies, cached until the lockfile changes.
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM deps AS build
ARG NEXT_PUBLIC_APP_URL
ARG ANALYTICS_PROVIDER=none
ARG ANALYTICS_PAGE_VIEWS=true
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL \
    ANALYTICS_PROVIDER=$ANALYTICS_PROVIDER \
    ANALYTICS_PAGE_VIEWS=$ANALYTICS_PAGE_VIEWS \
    NEXT_OUTPUT=standalone \
    NEXT_TELEMETRY_DISABLED=1 \
    SKIP_ENV_VALIDATION=1
COPY . .
RUN mkdir -p public && pnpm build

# Applies database migrations, then exits. Run it before starting a new version.
FROM deps AS migrate
COPY drizzle ./drizzle
COPY scripts/migrate.mjs ./scripts/migrate.mjs
USER node
CMD ["node", "scripts/migrate.mjs"]

# Processes background jobs: run it next to the app, with JOBS_RUNNER=worker in both containers'
# environment, so only this container runs jobs. Like `migrate`, it runs from the full
# dependencies rather than the standalone output, which holds only the app server.
FROM deps AS worker
ENV NODE_ENV=production
COPY tsconfig.json ./
COPY src ./src
COPY scripts/jobs-worker.mts ./scripts/jobs-worker.mts
USER node
CMD ["node_modules/.bin/tsx", "scripts/jobs-worker.mts"]

# The app: Next.js standalone output, without dev dependencies or source.
FROM node:22-alpine AS runner
WORKDIR /app
# The address compiled into this image, so a deploy can check it matches the settings it runs with.
ARG NEXT_PUBLIC_APP_URL
LABEL app.url=$NEXT_PUBLIC_APP_URL
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000
# The same user as the worker's (`node`, user ID 1000), so on a server one owner fits the folders
# the containers write to (docs/deployment.md, "On a server").
RUN mkdir .outbox && chown node:node .outbox
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD wget -qO- "http://127.0.0.1:$PORT/api/health" || exit 1
CMD ["node", "server.js"]
