FROM node:22-alpine

ENV NODE_ENV=production
WORKDIR /app

# Install production dependencies reproducibly before copying source code
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Copy application source owned by the unprivileged node user
COPY --chown=node:node src ./src

USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "const p = process.env.PORT || 3000; fetch('http://127.0.0.1:' + p + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

# Run Node directly as PID 1 so SIGTERM/SIGINT reach the graceful shutdown handler
CMD ["node", "src/server.js"]
