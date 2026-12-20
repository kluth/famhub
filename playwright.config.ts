import { defineConfig, devices } from '@playwright/test';

const TEST_DB =
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test';
export const SETUP_TOKEN = 'e2e-setup-token';
const PORT = 4174;

export default defineConfig({
	testDir: 'tests/e2e',
	fullyParallel: false,
	workers: 1,
	reporter: 'list',
	use: {
		baseURL: `http://localhost:${PORT}`,
		trace: 'off'
	},
	projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
	webServer: {
		// Erwartet einen vorherigen `npm run build`
		command: 'node scripts/reset-test-db.mjs && node build',
		port: PORT,
		reuseExistingServer: false,
		env: {
			DATABASE_URL: TEST_DB,
			SETUP_TOKEN,
			PORT: String(PORT),
			ORIGIN: `http://localhost:${PORT}`
		}
	}
});
