import { fileURLToPath } from 'node:url';
import { paraglideVitePlugin } from '@inlang/paraglide-js';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';
import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';

export default defineConfig({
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
