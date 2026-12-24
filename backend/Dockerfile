# syntax=docker/dockerfile:1
FROM node:22-alpine AS deps
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

FROM node:22-alpine
ENV NODE_ENV=production PORT=5001
WORKDIR /app
COPY --from=deps /app/backend/node_modules backend/node_modules
COPY shared shared
COPY backend backend
WORKDIR /app/backend
USER node
EXPOSE 5001
HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:5001/api/health || exit 1
CMD ["node_modules/.bin/tsx", "server.ts"]
