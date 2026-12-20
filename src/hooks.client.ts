import type { ClientInit } from '@sveltejs/kit/hooks';
import { guardEarlyInput } from '#lib/hydration-guard.js';

// Läuft vor der Hydration: Eingaben ab jetzt merken (siehe hydration-guard).
export const init: ClientInit = () => {
	guardEarlyInput();
};
