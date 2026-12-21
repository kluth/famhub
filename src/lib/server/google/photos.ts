/**
 * Google Fotos über die Picker-API: Seit 2025 dürfen Apps Alben nicht mehr selbst lesen.
 * Stattdessen wählt man in Googles eigener Oberfläche Fotos aus; FamHub lädt genau diese
 * herunter und speichert sie (verkleinert) selbst. Der Zugriff gilt nur für diese Auswahl.
 */
import { GOOGLE_PHOTOS_PICKER_URL } from '$app/env/private';
import { generateToken } from '../crypto.js';
import { addPhoto } from '../photos.js';
import { publish } from '../events.js';
import { FormError } from '../validation.js';
import { PHOTO_EDGE, THUMB_EDGE, durationMs } from '#lib/photos.js';

/** Höchstens so viele Fotos je Auswahl */
const MAX_PICK = 200;
/** So lange wartet FamHub höchstens auf die Auswahl */
const DEFAULT_TIMEOUT_MS = 30 * 60_000;

export class PickerError extends Error {}

type SessionResponse = {
	id: string;
	pickerUri: string;
	mediaItemsSet?: boolean;
	pollingConfig?: { pollInterval?: string; timeoutIn?: string };
};

type MediaItem = {
	id: string;
	createTime?: string;
	type?: 'PHOTO' | 'VIDEO' | 'TYPE_UNSPECIFIED';
	mediaFile?: {
		baseUrl: string;
		mimeType?: string;
		mediaFileMetadata?: { width?: number; height?: number };
	};
};

async function call<T>(token: string, path: string, init: RequestInit = {}): Promise<T> {
	let res: Response;
	try {
		res = await fetch(`${GOOGLE_PHOTOS_PICKER_URL}${path}`, {
			...init,
			headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
			signal: AbortSignal.timeout(15_000)
		});
	} catch {
		throw new PickerError('Google Fotos ist gerade nicht erreichbar.');
	}
	if (res.ok) return (res.status === 204 ? {} : await res.json()) as T;
	const body = (await res.json().catch(() => ({}))) as {
		error?: { message?: string; status?: string };
	};
	const message = body.error?.message ?? '';
	if (
		res.status === 403 &&
		/has not been used|disabled|SERVICE_DISABLED/i.test(message + (body.error?.status ?? ''))
	) {
		throw new PickerError(
			'Die „Photos Picker API“ ist im Google-Cloud-Projekt noch nicht aktiviert. Der Server-Admin kann das in der Google Cloud Console unter „APIs & Dienste“ nachholen.'
		);
	}
	if (res.status === 401 || res.status === 403) {
		throw new PickerError(
			'Google hat den Zugriff auf Google Fotos abgelehnt. Bitte noch einmal versuchen.'
		);
	}
	throw new PickerError(`Google Fotos meldet einen Fehler (${res.status}).`);
}

function allowedMediaUrl(baseUrl: string) {
	try {
		const url = new URL(baseUrl);
		const api = new URL(GOOGLE_PHOTOS_PICKER_URL);
		return (
			(url.protocol === 'https:' && /(^|\.)googleusercontent\.com$/.test(url.hostname)) ||
			url.origin === api.origin
		);
	} catch {
		return false;
	}
}

async function download(token: string, baseUrl: string, params: string) {
	if (!allowedMediaUrl(baseUrl)) throw new PickerError('Unerwartete Bildadresse.');
	const res = await fetch(`${baseUrl}=${params}`, {
		headers: { authorization: `Bearer ${token}` },
		signal: AbortSignal.timeout(30_000)
	});
	if (!res.ok) throw new PickerError(`Foto konnte nicht geladen werden (${res.status}).`);
	return new Uint8Array(await res.arrayBuffer());
}

// ------------------------------------------------------------------ Auswahl-Vorgänge

export type PickJob = {
	id: string;
	familyId: string;
	memberId: string;
	pickerUri: string;
	status: 'waiting' | 'importing' | 'done' | 'error';
	total: number;
	imported: number;
	skipped: number;
	error: string | null;
	startedAt: number;
};

const jobs = new Map<string, PickJob & { token: string; sessionId: string }>();

/** Öffentliche Sicht auf einen Vorgang (ohne Token) */
function view(job: PickJob): PickJob {
	const { id, familyId, memberId, pickerUri, status, total, imported, skipped, error, startedAt } =
		job;
	return { id, familyId, memberId, pickerUri, status, total, imported, skipped, error, startedAt };
}

export function getJob(familyId: string, id: string) {
	const job = jobs.get(id);
	return job && job.familyId === familyId ? view(job) : null;
}

/** Alte Vorgänge vergessen (nach 2 Stunden) */
function sweep(now = Date.now()) {
	for (const [id, job] of jobs) if (now - job.startedAt > 2 * 60 * 60_000) jobs.delete(id);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Neue Auswahl bei Google anlegen; das Warten und Herunterladen läuft im Hintergrund. */
export async function startPick(opts: { familyId: string; memberId: string; token: string }) {
	sweep();
	const session = await call<SessionResponse>(opts.token, '/sessions', {
		method: 'POST',
		body: JSON.stringify({ pickingConfig: { maxItemCount: String(MAX_PICK) } })
	});
	if (!session.id || !session.pickerUri)
		throw new PickerError('Google Fotos hat keine Auswahl geöffnet.');
	const job: PickJob & { token: string; sessionId: string } = {
		id: generateToken(),
		familyId: opts.familyId,
		memberId: opts.memberId,
		pickerUri: session.pickerUri,
		status: 'waiting',
		total: 0,
		imported: 0,
		skipped: 0,
		error: null,
		startedAt: Date.now(),
		token: opts.token,
		sessionId: session.id
	};
	jobs.set(job.id, job);
	void run(job, session).catch((e: unknown) => {
		job.status = 'error';
		job.error =
			e instanceof PickerError || e instanceof FormError
				? e.message
				: 'Unbekannter Fehler beim Import.';
		if (!(e instanceof PickerError || e instanceof FormError)) console.error('[fotos] Import', e);
		publish(job.familyId, 'photos');
	});
	return view(job);
}

async function run(job: PickJob & { token: string; sessionId: string }, first: SessionResponse) {
	const interval = durationMs(first.pollingConfig?.pollInterval, 5000, 500, 30_000);
	const timeout = durationMs(
		first.pollingConfig?.timeoutIn,
		DEFAULT_TIMEOUT_MS,
		10_000,
		DEFAULT_TIMEOUT_MS
	);
	const until = Date.now() + timeout;
	let session = first;
	while (!session.mediaItemsSet) {
		if (Date.now() > until || !jobs.has(job.id)) {
			job.status = 'error';
			job.error = 'Die Auswahl ist abgelaufen. Bitte noch einmal starten.';
			return;
		}
		await sleep(interval);
		session = await call<SessionResponse>(
			job.token,
			`/sessions/${encodeURIComponent(job.sessionId)}`
		);
	}

	job.status = 'importing';
	const items: MediaItem[] = [];
	let pageToken = '';
	do {
		const page = await call<{ mediaItems?: MediaItem[]; nextPageToken?: string }>(
			job.token,
			`/mediaItems?${new URLSearchParams({ sessionId: job.sessionId, pageSize: '100', ...(pageToken ? { pageToken } : {}) })}`
		);
		items.push(...(page.mediaItems ?? []));
		pageToken = page.nextPageToken ?? '';
	} while (pageToken && items.length < MAX_PICK);

	const pictures = items
		.filter((i) => i.type !== 'VIDEO' && i.mediaFile?.baseUrl)
		.slice(0, MAX_PICK);
	job.total = pictures.length;
	job.skipped = items.length - pictures.length;
	publish(job.familyId, 'photos');

	for (const item of pictures) {
		const file = item.mediaFile!;
		try {
			const [data, thumb] = await Promise.all([
				download(job.token, file.baseUrl, `w${PHOTO_EDGE}-h${PHOTO_EDGE}`),
				download(job.token, file.baseUrl, `w${THUMB_EDGE}-h${THUMB_EDGE}-c`)
			]);
			const w = file.mediaFileMetadata?.width ?? 0;
			const h = file.mediaFileMetadata?.height ?? 0;
			const scale = w && h ? Math.min(1, PHOTO_EDGE / Math.max(w, h)) : 0;
			const added = await addPhoto(
				{
					familyId: job.familyId,
					memberId: job.memberId,
					source: 'google',
					sourceRef: item.id,
					data,
					thumb,
					width: scale ? Math.round(w * scale) : null,
					height: scale ? Math.round(h * scale) : null,
					takenAt: item.createTime ? new Date(item.createTime) : null
				},
				{ publish: false }
			);
			if (added) job.imported++;
			else job.skipped++;
		} catch (e) {
			// Speicher voll: abbrechen; sonst dieses Foto überspringen
			if (e instanceof FormError && /schon \d+ Fotos/.test(e.message)) throw e;
			job.skipped++;
		}
	}
	job.status = 'done';
	publish(job.familyId, 'photos');
	// Auswahl bei Google aufräumen; das Token wird nicht mehr gebraucht
	await call(job.token, `/sessions/${encodeURIComponent(job.sessionId)}`, {
		method: 'DELETE'
	}).catch(() => undefined);
	job.token = '';
}
