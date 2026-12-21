import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/**
 * Ziel von „Teilen → FamHub“. Normalerweise nimmt der Service Worker das ab (Bilder bleiben
 * im Browser und werden verkleinert hochgeladen). Ohne Service Worker kommen hier nur Text
 * und Links an; Bilder bitte über die Foto-Seite hochladen.
 */
export const POST: RequestHandler = async ({ request }) => {
	const form = await request.formData().catch(() => null);
	if (form?.getAll('photos').some((f) => f instanceof Blob && f.size > 0)) {
		redirect(303, '/app/photos');
	}
	const params = new URLSearchParams();
	for (const key of ['title', 'text', 'url']) {
		const value = form?.get(key);
		if (typeof value === 'string' && value) params.set(key, value.slice(0, 5000));
	}
	redirect(303, `/app/share?${params}`);
};

export const GET: RequestHandler = () => redirect(303, '/app/share');
