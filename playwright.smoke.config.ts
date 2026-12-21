import { defineConfig, devices } from '@playwright/test';

/**
 * Rauchtest gegen ein laufendes Docker-Deployment (siehe .github/workflows/ci.yml):
 *   FAMHUB_URL=http://192.168.1.10:3000 FAMHUB_SETUP_TOKEN=… npx playwright test -c playwright.smoke.config.ts
 */
export default defineConfig({
	testDir: 'tests/smoke',
	fullyParallel: false,
	workers: 1,
	reporter: 'list',
	use: {
		baseURL: process.env.FAMHUB_URL ?? 'http://localhost:3000',
		trace: 'off'
	},
	projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], channel: 'chromium' } }]
});
