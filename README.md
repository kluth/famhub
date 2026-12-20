# FamHub 🏡

Familiendashboard für ein Tablet im Kioskmodus (Samsung Galaxy Tab A11+) und die Handys der Eltern.
Selbst gehostet, mehrere Familien pro Server, Zugang nur per Einladung.

Die Anforderungen stehen in [`docs/SPEC.md`](docs/SPEC.md).

## Stand: Meilenstein 0 – Fundament ✅

- **Ersteinrichtung** über ein Einmal-Token aus dem Server-Log → Server-Admin-Konto
- **Server-Admin**: lädt neue Familien per Einladungslink ein, kann Familien sperren
- **Familien als Mandanten**: alle Daten hängen an einer `family_id`, jede Abfrage ist darauf beschränkt
- **Eltern-Konten** (E-Mail + Passwort, Argon2id), Sitzungen in der Datenbank (30 Tage, gleitend)
- **Weitere Erwachsene** per Einladungslink, **Kinder** als Profile ohne Konto
- **Profile** mit Avatar, Farbe und optionaler **PIN** (4–6 Ziffern, Sperre nach Fehlversuchen)
- **Tablet-Kopplung**: Tablet zeigt einen Code, ein Elternteil bestätigt ihn am Handy → langlebiges Geräte-Token
- **Kiosk-Oberfläche**: Uhr, Begrüßung, Avatar-Leiste, PIN-Feld, automatische Abmeldung nach 60 s Inaktivität
- **Betrieb**: Docker Compose mit Postgres, Cloudflare Tunnel und täglichem Backup; Migrationen laufen beim Start

## Lokale Entwicklung

Voraussetzungen: Node.js 22+, PostgreSQL 16+

```sh
cp .env.example .env            # DATABASE_URL anpassen
npm install
npm run dev
```

Beim ersten Start steht der Einrichtungslink in der Konsole (`/setup?token=…`).
Danach: Im Admin-Bereich einen Einladungslink erzeugen und öffnen, um die eigene Familie anzulegen.

| Befehl                              | Zweck                                                           |
| ----------------------------------- | --------------------------------------------------------------- |
| `npm run dev`                       | Entwicklungsserver                                              |
| `npm run check`                     | Typprüfung                                                      |
| `npm run lint`                      | Prettier + ESLint                                               |
| `npm test`                          | Unit-Tests (Vitest)                                             |
| `npm run build && npm run test:e2e` | End-to-End-Tests (Playwright) gegen die Datenbank `famhub_test` |
| `npm run db:generate`               | Neue SQL-Migration nach einer Schemaänderung erzeugen           |

Die E2E-Tests setzen die Datenbank aus `TEST_DATABASE_URL` zurück
(Standard: `postgres://famhub:famhub@localhost:5432/famhub_test`). Das Skript bricht ab, wenn der Name nicht „test“ enthält.

## Betrieb auf dem Heimserver

```sh
cp .env.example .env     # POSTGRES_PASSWORD, FAMHUB_ORIGIN, CLOUDFLARE_TUNNEL_TOKEN setzen
docker compose --profile tunnel up -d --build
docker compose logs app  # Einrichtungslink für das erste Konto
```

### Cloudflare Tunnel

1. Im Cloudflare-Dashboard unter _Zero Trust → Networks → Tunnels_ einen Tunnel (Typ _cloudflared_) anlegen und das Token in `.env` eintragen.
2. Einen _Public Hostname_ hinzufügen, z. B. `famhub.deinedomain.de` → Service `HTTP`, URL `app:3000`.
3. `FAMHUB_ORIGIN=https://famhub.deinedomain.de` setzen.

Die App ist auf dem Server nur über `127.0.0.1:3000` erreichbar. Tablet und Handys nutzen immer die HTTPS-Adresse:
Die Cookies sind `Secure`, eine Anmeldung über `http://` im LAN funktioniert deshalb nicht.

### Backups

Der Dienst `backup` legt täglich einen Dump unter `./backups/` ab und behält ihn `BACKUP_KEEP_DAYS` Tage (Standard: 14).
Wiederherstellen:

```sh
gunzip -c backups/famhub-<datum>.sql.gz | docker compose exec -T db psql -U famhub famhub
```

## Tablet einrichten (Fully Kiosk Browser)

1. Fully Kiosk Browser aus dem Play Store installieren. Für die Bewegungserkennung ist eine Plus-Lizenz nötig.
2. **Start URL**: `https://famhub.deinedomain.de/kiosk`
3. Am Tablet erscheint ein 6-stelliger Code. Am Handy unter _Tablets_ eingeben und „Koppeln“ tippen.
4. Empfohlene Einstellungen in Fully:
   - _Kiosk Mode_ aktivieren (PIN für das Verlassen setzen)
   - _Keep Screen On_, _Launch on Boot_
   - _Motion Detection_: Display bei Bewegung einschalten, nach einigen Minuten ohne Bewegung ausschalten
5. In den Android-Einstellungen die Akku-Optimierung für Fully deaktivieren.

## Sicherheit (Überblick)

- Passwörter und PINs: Argon2id. Sitzungs-, Geräte- und Einladungs-Tokens werden nur als SHA-256 gespeichert.
- Rate-Limits für Login, Registrierung, Kopplung und PIN-Eingabe. PIN-Sperre pro Profil, die sich mit jedem weiteren Fehlversuch verlängert.
- Jede `load`-Funktion und jede Form-Action prüft Berechtigung und Familienzugehörigkeit selbst. Layouts schützen Actions nicht.
- CSRF-Schutz durch SvelteKits Origin-Prüfung, `SameSite=Lax`-Cookies, `X-Frame-Options: DENY`.
- Ein Tablet kann jederzeit unter _Tablets_ entkoppelt werden.

## Projektstruktur

```
src/lib/server/      Datenbank, Auth, Kopplung, PIN, Validierung (nur Server)
src/lib/components/  UI-Bausteine (Avatar, PinPad, Clock, …)
src/routes/admin     Server-Administration
src/routes/app       Eltern-App (Handy/PC)
src/routes/kiosk     Tablet-Oberfläche + Kopplung
drizzle/             SQL-Migrationen
tests/e2e/           Playwright-Tests
```
