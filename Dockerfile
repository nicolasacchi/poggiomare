FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm ci --no-audit --no-fund
COPY index.html vite.config.js ./
COPY public public
COPY src src
RUN npm run build

# One Node process serves the game, the cities and the gulf. It has no packages of its own: only the standard library.
# The cities are simulated here, in worker threads: they need the engine (src/core), its commands (src/api) and the language of the pages (src/net);
# src/api takes some words from the interface. tests/city-vault.test.js follows every import and fails when a file is missing here.
FROM node:24-alpine
ENV NODE_ENV=production PORT=8080 REGION_DATA=/data REGION_DIST=/app/dist
WORKDIR /app
RUN mkdir /data && chown node:node /data && printf '{"type":"module"}' > package.json
COPY --from=build /app/dist dist
COPY server server
COPY bin/lib/ws.mjs bin/lib/ws.mjs
COPY src/core src/core
COPY src/api src/api
COPY src/net src/net
COPY src/ui/modern/words.js src/ui/modern/words.js
COPY src/ui/topics.js src/ui/topics.js
USER node
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
CMD ["node", "server/index.mjs"]
