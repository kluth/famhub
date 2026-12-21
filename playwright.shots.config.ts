import { defineConfig } from '@playwright/test';
import base from './playwright.config';

/**
 * Screenshots aller Seiten mit einer Demo-Familie (für Design-Arbeit und README).
 * `npm run build && npx playwright test -c playwright.shots.config.ts`
 * Ablage: SHOTS_DIR (Standard: test-results/shots)
 */
export default defineConfig({
	...base,
	testDir: 'tests/shots',
	timeout: 180_000
});
