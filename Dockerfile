FROM docker.io/library/node:24.22.3-bookworm-slim@sha256:873f586f3794f52281bd039bf02c048a0be08fde619338f9941bad1eb6b34530 AS toolchain
RUN test "$(node --version)" = v24.22.3 \
    && npm install --global --no-audit --fund=false npm@11.19.1 \
    && test "$(npm --version)" = 11.19.1

FROM toolchain AS backend-build
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --no-audit --fund=false
COPY backend/tsconfig.demo-publica.json ./
COPY backend/src/ ./src/
RUN ./node_modules/.bin/tsc -p tsconfig.demo-publica.json

FROM toolchain AS frontend-build
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --fund=false
COPY frontend/index.html frontend/tsconfig.json frontend/vite.config.ts ./
COPY frontend/public/ ./public/
COPY frontend/src/ ./src/
RUN URBANPULSE_WEB_BUILD=demo-publica VITE_API_BASE_URL=/api npm run build

FROM toolchain AS backend-dependencies
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev --no-audit --fund=false

FROM toolchain AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    URBANPULSE_WEB_DIST=/app/frontend/dist \
    URBANPULSE_SQLITE_PATH=/data/urbanpulse.sqlite

RUN test "$(id -u node)" = 1000 && test "$(id -g node)" = 1000 \
    && install -d -m 0750 -o 1000 -g 1000 /data

# El package.json conserva el ámbito ESM del backend compilado.
COPY --from=backend-dependencies /app/backend/package.json ./backend/
COPY --from=backend-dependencies /app/backend/node_modules/ ./backend/node_modules/
COPY --from=backend-build /app/backend/dist-demo-publica/ ./backend/dist-demo-publica/
COPY --from=frontend-build /app/frontend/dist/ ./frontend/dist/
COPY backend/scripts/demo-sqlite.mjs backend/scripts/demo-sqlite-seed.mjs ./backend/scripts/

USER 1000:1000
EXPOSE 8080
STOPSIGNAL SIGTERM
HEALTHCHECK --interval=15s --timeout=2s --start-period=30s \
    CMD ["node", "-e", "fetch('http://127.0.0.1:8080/healthz', { redirect: 'error' }).then(r => process.exit(r.status === 200 ? 0 : 1), () => process.exit(1))"]
CMD ["node", "backend/dist-demo-publica/src/app-demo-publica.js"]
