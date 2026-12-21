/**
 * Zugangsdaten für Google prüfen und aus der JSON-Datei lesen, die die Google Cloud Console
 * beim Anlegen eines OAuth-Clients zum Herunterladen anbietet (client_secret_….json).
 */

export type ClientCredentials = { clientId: string; clientSecret: string };

export class ClientFileError extends Error {}

const ID_PATTERN = /^[A-Za-z0-9._-]{3,200}$/;
const SECRET_PATTERN = /^[A-Za-z0-9._~-]{3,200}$/;

/** Echte Client-IDs von Google enden so – andere sind ein Tippfehler oder ein Test-Client. */
export const GOOGLE_CLIENT_ID_SUFFIX = '.apps.googleusercontent.com';

export function isValidClientId(value: string) {
	return ID_PATTERN.test(value);
}

export function isValidClientSecret(value: string) {
	return SECRET_PATTERN.test(value);
}

type ClientFile = {
	web?: { client_id?: unknown; client_secret?: unknown; redirect_uris?: unknown };
	installed?: unknown;
};

/** Liest Client-ID, Secret und eingetragene Weiterleitungs-URIs aus der heruntergeladenen Datei. */
export function parseClientFile(text: string): ClientCredentials & { redirectUris: string[] } {
	let data: ClientFile;
	try {
		data = JSON.parse(text) as ClientFile;
	} catch {
		throw new ClientFileError('Die Datei ist keine gültige JSON-Datei von Google.');
	}
	if (!data || typeof data !== 'object') {
		throw new ClientFileError('Die Datei ist keine gültige JSON-Datei von Google.');
	}
	if (!data.web && data.installed) {
		throw new ClientFileError(
			'Das ist ein Client vom Typ „Desktop-App“. FamHub braucht den Typ „Webanwendung“.'
		);
	}
	const web = data.web;
	const clientId = typeof web?.client_id === 'string' ? web.client_id.trim() : '';
	const clientSecret = typeof web?.client_secret === 'string' ? web.client_secret.trim() : '';
	if (!isValidClientId(clientId) || !isValidClientSecret(clientSecret)) {
		throw new ClientFileError('In der Datei fehlen Client-ID oder Client-Secret.');
	}
	const redirectUris = Array.isArray(web?.redirect_uris)
		? web.redirect_uris.filter((u): u is string => typeof u === 'string')
		: [];
	return { clientId, clientSecret, redirectUris };
}

/** Zeigt nur das Ende eines Geheimnisses, z. B. „•••• x7Qa“. */
export function maskSecret(secret: string) {
	return `•••• ${secret.slice(-4)}`;
}

/**
 * Google nimmt als Weiterleitung nur https-Adressen mit öffentlicher Domain an
 * (Ausnahme: localhost zum Ausprobieren). Liefert eine Erklärung, wenn die Adresse nicht passt.
 */
export function redirectUriProblem(uri: string): string | null {
	let url: URL;
	try {
		url = new URL(uri);
	} catch {
		return 'Die Adresse ist ungültig.';
	}
	const host = url.hostname.toLowerCase();
	if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]') return null;
	if (url.protocol !== 'https:') {
		return 'Google verlangt eine https-Adresse. Öffne FamHub über seine öffentliche https-Adresse (z. B. über den Cloudflare Tunnel).';
	}
	const isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith('[');
	const isLocalName =
		!host.includes('.') || /\.(local|lan|home|internal|fritz\.box|localdomain)$/.test(host);
	if (isIp || isLocalName) {
		return 'Google verlangt eine echte Domain (z. B. famhub.deinedomain.de), keine IP-Adresse und keinen Namen aus dem Heimnetz.';
	}
	return null;
}
