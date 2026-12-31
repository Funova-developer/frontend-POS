FROM node:24-bookworm-slim
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
# The API address is written INTO the website while it is built, so each environment has its own image.
ARG API_URL
RUN test -n "$API_URL" \
 && NEXT_PUBLIC_API_BASE_URL="$API_URL/api/identity" NEXT_PUBLIC_CORE_API_BASE_URL="$API_URL/api/core" npm run build \
 && npm prune --omit=dev && chown -R node:node .next

ENV NODE_ENV=production
USER node
EXPOSE 3000
CMD ["node", "node_modules/next/dist/bin/next", "start", "-p", "3000"]
