# --- Stage 1: Build TypeScript -> JavaScript ---
FROM node:22-alpine AS builder
WORKDIR /app

# Copy lockfile first to leverage Docker Layer caching
COPY package*.json ./
RUN npm ci

# Copy TypeScript config and source, then compile to /app/dist
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# -- Stage 2 Lightweight Production Runner ---
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=Production

# Install only production dependencies (no TypeScript, Vitest, or @types)
COPY package*.json ./
RUN npm ci --omit=dev

# Copy compiled JavaScript from Stage 1
COPY --from=builder /app/dist ./dist

# Run as non-root user for security
USER node

EXPOSE 3000
CMD ["node", "dist/index.js"]
