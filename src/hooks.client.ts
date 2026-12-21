import type { ClientInit } from '@sveltejs/kit/hooks';
import { guardEarlyInput } from '#lib/hydration-guard.js';
import { startPwa } from '#lib/pwa/client.svelte.js';

// Läuft vor der Hydration: Eingaben ab jetzt merken (siehe hydration-guard)
// und PWA-Ereignisse wie den Installations-Hinweis nicht verpassen.
export const init: ClientInit = () => {
	guardEarlyInput();
	startPwa();
};
