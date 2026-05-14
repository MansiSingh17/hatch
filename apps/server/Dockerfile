# Run TypeScript directly via tsx in production.
# Skips the compile step entirely. Trade-off: ~150MB image and slightly
# slower cold start, vs the headache of cross-package tsc compilation.

FROM node:20-alpine
WORKDIR /app

# Package files first for layer caching.
COPY package.json package-lock.json* ./
COPY packages/shared/package.json packages/shared/
COPY apps/server/package.json apps/server/
RUN npm install --workspaces --include-workspace-root

# Source.
COPY packages/shared packages/shared
COPY apps/server apps/server

ENV NODE_ENV=production
EXPOSE 3001
CMD ["npx", "tsx", "apps/server/src/index.ts"]
