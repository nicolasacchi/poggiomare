FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm ci --no-audit --no-fund
COPY index.html vite.config.js ./
COPY public public
COPY src src
RUN npm run build

# One Node process serves the game and the region. It has no packages of its own: only the standard library.
FROM node:24-alpine
ENV NODE_ENV=production PORT=8080 REGION_DATA=/data REGION_DIST=/app/dist
WORKDIR /app
RUN mkdir /data && chown node:node /data && printf '{"type":"module"}' > package.json
COPY --from=build /app/dist dist
COPY server server
COPY bin/lib/ws.mjs bin/lib/ws.mjs
COPY src/net/protocol.js src/net/protocol.js
USER node
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
CMD ["node", "server/index.mjs"]
