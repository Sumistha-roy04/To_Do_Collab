# syntax=docker/dockerfile:1
FROM node:22-alpine AS build
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY shared /app/shared
COPY frontend ./
# Same-origin setup: nginx below proxies /api and /socket.io to the backend.
ARG VITE_BACKEND_URL=
ARG VITE_SENTRY_DSN=
RUN npm run build

FROM nginx:1.27-alpine
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/frontend/dist /usr/share/nginx/html
EXPOSE 80
