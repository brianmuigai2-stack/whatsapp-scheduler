FROM node:20-bookworm-slim AS builder
WORKDIR /app
COPY server/package*.json ./server/
COPY client/package*.json ./client/
RUN cd server && npm ci
RUN cd client && npm ci
COPY server/ ./server/
COPY client/ ./client/
RUN cd client && npm run build

FROM node:20-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
    chromium \
    fonts-liberation \
    fonts-freefont-ttf \
    ca-certificates \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app/server
COPY --from=builder /app/server/node_modules ./node_modules
COPY --from=builder /app/client/dist ./public
COPY server/package.json server/package-lock.json ./
COPY server/index.js server/events.js ./
COPY server/models ./models
COPY server/routes ./routes
COPY server/services ./services
COPY server/middleware ./middleware
ENV NODE_ENV=production
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
EXPOSE 3001
CMD ["node", "index.js"]
