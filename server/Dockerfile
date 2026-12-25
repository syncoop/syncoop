FROM node:24-bookworm-slim
# The browser generates the documents. dumb-init stops the programs it leaves behind
RUN apt-get update \
  && apt-get install -y --no-install-recommends chromium fonts-liberation dumb-init \
  && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production \
  PUPPETEER_SKIP_DOWNLOAD=true \
  PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium \
  BROWSER_ARGUMENTS="--no-sandbox --disable-dev-shm-usage" \
  UPLOAD_DIRECTORY=/data/uploads \
  BACKUP_DIRECTORY=/data/backups \
  PORT=4000
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY . .
RUN mkdir -p /data/uploads /data/backups && chown -R node:node /data
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s CMD ["node", "scripts/health.js"]
ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "index.js"]
