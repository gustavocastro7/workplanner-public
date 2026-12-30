# Local/self-hosted use only (docker-compose.yml). Vercel deploys do not use
# this file — it ignores Dockerfiles and manages its own build pipeline.

FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit dev && npm cache clean --force

FROM node:24-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Real values are injected at container runtime via docker-compose's
# environment/env_file; these placeholders only satisfy the build-time
# "throw if missing" checks in src/lib/db.ts and next-auth's config.
ENV MONGODB_URI=mongodb://placeholder:27017/placeholder
ENV AUTH_SECRET=build-placeholder
RUN npm run build

FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
USER nextjs
# 4200 rather than Next's default 3000, so the app answers on the same port
# whether it runs in this container, under docker compose, or via `npm run dev`.
EXPOSE 4200
ENV PORT=4200
CMD ["node", "server.js"]

# Development stage - allows volume mount for hot-reload
FROM node:24-alpine AS dev
WORKDIR /app
ENV NODE_ENV=development
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs
# Install dependencies (incl. dev) for hot-reload
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Create symlink: app -> src/app for Next.js App Router
RUN rm -rf /app/app && ln -s /app/src/app /app/app
EXPOSE 4200
ENV PORT=4200
CMD ["npm", "run", "dev"]
