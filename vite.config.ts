import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { paraglideVitePlugin } from '@inlang/paraglide-js';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';
import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import type { Plugin } from 'vite';
import { legacyCss } from './scripts/legacy-css.ts';

/**
 * Alte Browser (Fernseher ab etwa 2021): zu jedem Stylesheet eine .legacy.css-Fassung ohne
 * Kaskadenebenen, oklch & Co. – static/legacy.js lädt sie statt der Originale.
 */
function legacyStyles(): Plugin {
	return {
		name: 'famhub-legacy-css',
		apply: 'build',
		writeBundle(options, bundle) {
			if (!options.dir || this.environment.config.consumer !== 'client') return;
			for (const [file, chunk] of Object.entries(bundle)) {
				if (chunk.type !== 'asset' || !file.endsWith('.css')) continue;
				const source =
					typeof chunk.source === 'string' ? chunk.source : Buffer.from(chunk.source).toString();
				writeFileSync(
					join(options.dir, file.replace(/\.css$/, '.legacy.css')),
					legacyCss(source, file)
				);
			}
		}
	};
}

/** Programmcode auch für ältere Fernseher-Browser übersetzen (Samsung 2021: Chromium 76) */
const LEGACY_JS = ['chrome76', 'edge79', 'firefox78', 'safari13.1'];
/** Stylesheets bleiben modern – alte Browser bekommen die .legacy.css-Fassungen */
const MODERN_CSS = ['chrome111', 'edge111', 'firefox128', 'safari16.4'];

export default defineConfig({
	build: { target: LEGACY_JS, cssTarget: MODERN_CSS },
	resolve: {
		// Gesichtserkennung läuft nur im Browser – nie die Node-Variante (bräuchte tfjs-node)
		alias: [
			{
				find: /^@vladmandic\/human$/,
				replacement: fileURLToPath(
					new URL('./node_modules/@vladmandic/human/dist/human.esm.js', import.meta.url)
				)
			}
		]
	},
	plugins: [
		tailwindcss(),
		legacyStyles(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter(),
			// CSRF prüft hooks.server.ts selbst – mit der lokalen Ausweichadresse als zweitem
			// erlaubten Ursprung (P14). '*' schaltet nur SvelteKits eigene Prüfung ab.
			csrf: { trustedOrigins: ['*'] },
			// Neue Versionen erkennen: Handy zeigt einen Hinweis, das Tablet lädt im Leerlauf neu
			version: { pollInterval: 5 * 60_000 },
			// Content-Security-Policy: nur eigene Skripte (Inline-Skripte von SvelteKit mit Nonce),
			// WebAssembly und Blob-Worker für das Offline-Sprachmodell, keine fremden Frames.
			csp: {
				mode: 'auto',
				directives: {
					'default-src': ['self'],
					'script-src': ['self', 'wasm-unsafe-eval'],
					'worker-src': ['self', 'blob:'],
					'style-src': ['self', 'unsafe-inline'],
					// Rezeptbilder der Rezeptsuche, Produktbilder der Angebote und von Flaschenpost
					'img-src': [
						'self',
						'data:',
						'blob:',
						'https://www.themealdb.com',
						'https://img.spoonacular.com',
						'https://mg2de.b-cdn.net',
						'https://img2.flaschenpost.de'
					],
					'font-src': ['self', 'data:'],
					'connect-src': ['self'],
					'media-src': ['self', 'blob:', 'data:'],
					'manifest-src': ['self'],
					'object-src': ['none'],
					'base-uri': ['self'],
					'frame-ancestors': ['none']
				}
			}
		}),

		paraglideVitePlugin({
			project: './project.inlang',
			outdir: './src/lib/paraglide',
			strategy: ['url', 'cookie', 'baseLocale'],
			emitTsDeclarations: true
		})
	],
	test: {
		expect: { requireAssertions: true },
		projects: [
			{
				extends: './vite.config.ts',
				test: {
					name: 'server',
					environment: 'node',
					include: ['src/**/*.{test,spec}.{js,ts}', 'scripts/**/*.{test,spec}.{js,ts}'],
					exclude: ['src/**/*.svelte.{test,spec}.{js,ts}']
				}
			}
		]
	}
});
