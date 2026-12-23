# Multi-stage build for Twiggy Genie (Commerce API + MCP Server + Web App)
FROM node:22-alpine AS builder
WORKDIR /app

# Copy workspace manifests
COPY package.json package-lock.json ./
COPY server/package.json ./server/package.json
COPY web/package.json ./web/package.json

# Install dependencies
RUN npm install

# Copy source and dataset
COPY data ./data
COPY server ./server
COPY web ./web

# Build web frontend and server TypeScript
RUN npm run build

# Production runtime image
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000

COPY package.json package-lock.json ./
COPY server/package.json ./server/package.json
COPY web/package.json ./web/package.json

RUN npm install --omit=dev --workspace=server

COPY --from=builder /app/data ./data
COPY --from=builder /app/server/dist ./server/dist
COPY --from=builder /app/web/dist ./web/dist

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/health || exit 1

CMD ["node", "server/dist/index.js"]
