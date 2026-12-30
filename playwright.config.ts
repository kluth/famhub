import { defineConfig, devices } from '@playwright/test';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const TEST_DB =
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test';
export const SETUP_TOKEN = 'e2e-setup-token';
// Eigene Ports für parallele Läufe (z. B. mehrere Worktrees): E2E_PORT, E2E_MOCK_PORT
const PORT = Number(process.env.E2E_PORT ?? 4174);
export const MOCK_PORT = Number(process.env.E2E_MOCK_PORT ?? 4199);

export default defineConfig({
	testDir: 'tests/e2e',
	fullyParallel: false,
	workers: 1,
	// In CI teilen sich drei Läufe einen kleinen Rechner: ein zweiter Versuch fängt Zeitüberschreitungen ab
	retries: process.env.CI ? 1 : 0,
	reporter: 'list',
	use: {
		baseURL: `http://localhost:${PORT}`,
		trace: 'off'
	},
	// Volles Chromium statt der „headless shell“: Die stürzt ab, sobald ein Service Worker
	// aktiv ist und das Manifest (mit Shortcuts, Screenshots, Teilen-Ziel) über ~2 KB groß ist.
	projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], channel: 'chromium' } }],
	webServer: [
		{
			command: 'node tests/e2e/mock-open-meteo.mjs',
			port: MOCK_PORT,
			reuseExistingServer: false,
			env: { MOCK_PORT: String(MOCK_PORT) }
		},
		{
			// Erwartet einen vorherigen `npm run build`
			command: 'node scripts/reset-test-db.mjs && node build',
			port: PORT,
			reuseExistingServer: false,
			env: {
				DATABASE_URL: TEST_DB,
				SETUP_TOKEN,
				PORT: String(PORT),
				ORIGIN: `http://localhost:${PORT}`,
				WEATHER_API_URL: `http://localhost:${MOCK_PORT}/v1/forecast`,
				GEOCODING_API_URL: `http://localhost:${MOCK_PORT}/v1/search`,
				// Client-ID und Secret richtet der Server-Admin in der Oberfläche ein (05-calendar)
				GOOGLE_AUTH_URL: `http://localhost:${MOCK_PORT}/o/oauth2/v2/auth`,
				GOOGLE_TOKEN_URL: `http://localhost:${MOCK_PORT}/token`,
				GOOGLE_REVOKE_URL: `http://localhost:${MOCK_PORT}/revoke`,
				GOOGLE_CALENDAR_API_URL: `http://localhost:${MOCK_PORT}/calendar/v3`,
				GOOGLE_PHOTOS_PICKER_URL: `http://localhost:${MOCK_PORT}/photospicker/v1`,
				PUSH_ALLOW_ANY_ENDPOINT: 'true',
				ALLOW_PRIVATE_FETCH: 'true',
				VAPID_SUBJECT: 'mailto:e2e@example.test',
				REMINDER_INTERVAL_SECONDS: '2',
				DAILY_NOTICE_HOUR: '0',
				VOICE_STT_URL: `http://localhost:${MOCK_PORT}`,
				ELEVENLABS_API_URL: `http://localhost:${MOCK_PORT}/eleven`,
				ANTHROPIC_API_URL: `http://localhost:${MOCK_PORT}/anthropic`,
				// Nachgebaute KI-Programme statt Claude Code, Codex und Gemini CLI (31-ki-abo)
				AI_CLI_DIR: resolve('tests/e2e/fake-cli'),
				AI_TOOLS_DIR: join(tmpdir(), `famhub-e2e-ai-${PORT}`),
				// Sicherungsordner (38-betrieb legt dort Dateien ab)
				UPDATE_BACKUP_DIR: join(tmpdir(), `famhub-e2e-backups-${PORT}`, 'vor-updates'),
				DAILY_BACKUP_DIR: join(tmpdir(), `famhub-e2e-backups-${PORT}`, 'taeglich'),
				SCHOOL_HOLIDAYS_API_URL: `http://localhost:${MOCK_PORT}/holidays`,
				MEALDB_API_URL: `http://localhost:${MOCK_PORT}/mealdb`,
				SPOONACULAR_API_URL: `http://localhost:${MOCK_PORT}/spoon`,
				MARKTGURU_WEB_URL: `http://localhost:${MOCK_PORT}/mg-web`,
				MARKTGURU_API_URL: `http://localhost:${MOCK_PORT}/mg-api`,
				PICNIC_API_URL: `http://localhost:${MOCK_PORT}/picnic`,
				FLASCHENPOST_URL: `http://localhost:${MOCK_PORT}/flaschenpost`,
				OPENFOODFACTS_API_URL: `http://localhost:${MOCK_PORT}/off`,
				UNTIS_API_URL: `http://localhost:${MOCK_PORT}/untis`,
				UNTIS_SCHOOLSEARCH_URL: `http://localhost:${MOCK_PORT}/untis-search`,
				TRANSITOUS_API_URL: `http://localhost:${MOCK_PORT}/transitous`,
				MAP_GEOCODER_URL: `http://localhost:${MOCK_PORT}/nominatim`,
				MAP_TILE_URL: `http://localhost:${MOCK_PORT}/tiles/{z}/{x}/{y}.png`,
				DHL_API_URL: `http://localhost:${MOCK_PORT}/dhl`,
				DWD_POLLEN_URL: `http://localhost:${MOCK_PORT}/dwd/s31fg.json`,
				BRIGHTSKY_API_URL: `http://localhost:${MOCK_PORT}/brightsky`
			}
		}
	]
});
