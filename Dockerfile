# --- Offline-Sprachmodell für das Aktivierungswort (Vosk, Deutsch, ~45 MB, Prüfsumme fest) ---
FROM --platform=$BUILDPLATFORM alpine:3.21 AS voice-model
RUN apk add --no-cache curl
COPY scripts/fetch-voice-model.sh /fetch-voice-model.sh
RUN sh /fetch-voice-model.sh /voice

# --- Sprecher-Modell für die Anmeldung per Stimme (WeSpeaker ResNet34, ~26 MB, Prüfsumme fest) ---
FROM --platform=$BUILDPLATFORM alpine:3.21 AS speaker-model
RUN apk add --no-cache curl
COPY scripts/fetch-speaker-model.sh /fetch-speaker-model.sh
RUN sh /fetch-speaker-model.sh /speaker

# --- Build (läuft auf der Plattform des Build-Rechners, das Ergebnis ist reines JavaScript) ---
FROM --platform=$BUILDPLATFORM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
COPY --from=voice-model /voice/ ./static/voice/
# SvelteKit prüft die Umgebungsvariablen schon beim Build; die echte Adresse kommt zur Laufzeit.
# Beim Build wird keine Verbindung aufgebaut.
RUN DATABASE_URL=postgres://build:build@localhost:5432/build npm run build

# --- Laufzeit-Abhängigkeiten (je Zielplattform, z. B. argon2 für arm64) ---
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force \
    # onnxruntime-web (Stimmerkennung): im Server reicht die Node-Variante mit WebAssembly
    && find node_modules/onnxruntime-web/dist -type f ! -name 'ort.node.min.mjs' \
         ! -name 'ort-wasm-simd-threaded.wasm' ! -name 'ort-wasm-simd-threaded.mjs' -delete

# --- Laufzeit ---
FROM node:22-alpine
ARG VERSION=dev
LABEL org.opencontainers.image.title="FamHub" \
      org.opencontainers.image.description="Familiendashboard für Kiosk-Tablet und Handy" \
      org.opencontainers.image.version="${VERSION}" \
      org.opencontainers.image.licenses="MIT"
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    MIGRATIONS_DIR=/app/drizzle \
    FAMHUB_VERSION=${VERSION} \
    UPDATE_BACKUP_DIR=/app/backups \
    DAILY_BACKUP_DIR=/app/backups-daily
# pg_dump für die Sicherung vor jedem Update. Der Client des Basis-Images ist gleich
# alt oder neuer als postgres:16 – ein neueres pg_dump sichert ältere Server problemlos.
RUN apk add --no-cache postgresql-client && pg_dump --version
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/package.json ./
COPY --from=build /app/build ./build
COPY --from=build /app/drizzle ./drizzle
COPY --from=speaker-model /speaker/ ./models/speaker/
# Installationsskript und Compose-Datei reisen im Image mit:
#   docker run --rm --pull always ghcr.io/kluth/famhub cat /app/deploy/install.sh | bash
COPY docker-compose.yml .env.example scripts/install.sh scripts/cloudflare-tunnel.mjs ./deploy/
# Beim Veröffentlichen: das Skript installiert genau dieses Image (z. B. ghcr.io/kluth/famhub:1.2.0)
ARG IMAGE_REF=
RUN if [ -n "$IMAGE_REF" ]; then \
      sed -i "s|ghcr.io/kluth/famhub:latest|$IMAGE_REF|g" \
        deploy/install.sh deploy/docker-compose.yml deploy/.env.example; \
    fi
# KI-Abos: die offiziellen Programme (Claude Code, Codex, Gemini CLI) installiert FamHub auf
# Wunsch aus den Einstellungen hierher – nicht ins Image (zusammen über 500 MB)
RUN mkdir -p /home/node/.famhub-tools /app/backups && chown node:node /home/node/.famhub-tools /app/backups
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD wget -qO- http://127.0.0.1:3000/healthz || exit 1
CMD ["node", "build"]
