# One image for the whole backend plus the built web app.
# docker-compose starts it once per service (different command each time);
# single-container hosting runs scripts/start-all.js, which starts every process.

# ---- 1. Build the React app ----
FROM node:22-alpine AS web
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY services/gateway/package.json services/gateway/
COPY services/auth-service/package.json services/auth-service/
COPY services/document-service/package.json services/document-service/
COPY workers/ocr/package.json workers/ocr/
COPY workers/ai/package.json workers/ai/
COPY workers/notifier/package.json workers/notifier/
COPY workers/email-ingest/package.json workers/email-ingest/
COPY web/package.json web/
RUN npm ci --workspace @metrodocs/web --ignore-scripts
COPY web web
RUN npm run build --workspace @metrodocs/web

# ---- 2. Production dependencies for the backend only ----
FROM node:22-alpine AS deps
WORKDIR /app
COPY --from=web /app/package.json /app/package-lock.json ./
COPY --from=web /app/shared/package.json shared/
COPY --from=web /app/services services
COPY --from=web /app/workers workers
COPY web/package.json web/
RUN npm ci --omit=dev --ignore-scripts \
      --workspace @metrodocs/shared \
      --workspace @metrodocs/gateway --workspace @metrodocs/auth-service --workspace @metrodocs/document-service \
      --workspace @metrodocs/ocr-worker --workspace @metrodocs/ai-worker \
      --workspace @metrodocs/notifier-worker --workspace @metrodocs/email-ingest-worker

# ---- 3. Runtime ----
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production \
    WEB_DIST=/app/web/dist
COPY --from=deps /app/node_modules node_modules
COPY package.json ./
COPY shared shared
COPY services services
COPY workers workers
# Any workspace-level node_modules (packages npm could not hoist) come from the deps stage.
COPY --from=deps /app/shared shared
COPY --from=deps /app/services services
COPY --from=deps /app/workers workers
COPY scripts/start-all.js scripts/start-all.js
COPY --from=web /app/web/dist web/dist
# Files keep their permissions from the build machine; some may be owner-only (600).
# Make everything readable (and folders enterable) for the non-root user below.
RUN chmod -R a+rX /app
USER node
EXPOSE 4000
CMD ["node", "scripts/start-all.js"]
