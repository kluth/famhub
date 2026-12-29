/**
 * Schutz vor fremden Formular-Absendern (CSRF) – wie SvelteKits eigene Prüfung, aber mit der
 * lokalen Ausweichadresse (P14) als zweitem erlaubtem Ursprung. SvelteKit selbst prüft deshalb
 * nicht mehr (trustedOrigins: ['*'] in vite.config.ts); das übernimmt hooks.server.ts.
 */
const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
/** Ohne CORS-Vorabfrage sendbar: Formulare, Text, Hyperlink-Ping */
const SIMPLE_TYPES = new Set([
	'application/x-www-form-urlencoded',
	'multipart/form-data',
	'text/plain',
	'application/x-sveltekit-formdata',
	'text/ping'
]);

function simple(contentType: string | null): boolean {
	if (!contentType) return true;
	return SIMPLE_TYPES.has(contentType.split(';')[0].trim().toLowerCase());
}

export function csrfForbidden(r: {
	method: string;
	contentType: string | null;
	origin: string | null;
	selfOrigin: string;
	/** Weitere erlaubte Ursprünge (die lokale Adresse, unter der die Anfrage gerade kommt) */
	extra: readonly string[];
}): boolean {
	return (
		simple(r.contentType) &&
		MUTATING.has(r.method) &&
		r.origin !== r.selfOrigin &&
		(!r.origin || !r.extra.includes(r.origin))
	);
}
