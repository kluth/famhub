/**
 * Fotos im Browser verkleinern, bevor sie hochgeladen werden: Handys liefern 4–12 MB,
 * das Tablet braucht ~1920 px. So bleibt jede Anfrage unter der Server-Grenze (1 MB).
 */
import { PHOTO_EDGE, THUMB_EDGE, centerSquare, fitInside } from './photos';

/** Zielgröße eines hochgeladenen Fotos (Byte) – mit Luft zur Grenze des Servers */
const TARGET_BYTES = 800 * 1024;

function canvas(width: number, height: number) {
	const c = document.createElement('canvas');
	c.width = width;
	c.height = height;
	const ctx = c.getContext('2d');
	if (!ctx) throw new Error('Kein Canvas');
	ctx.imageSmoothingQuality = 'high';
	return { c, ctx };
}

function toJpeg(c: HTMLCanvasElement, quality: number) {
	return new Promise<Blob>((resolve, reject) =>
		c.toBlob(
			(b) => (b ? resolve(b) : reject(new Error('Kodieren fehlgeschlagen'))),
			'image/jpeg',
			quality
		)
	);
}

export type PreparedPhoto = { photo: Blob; thumb: Blob; width: number; height: number };

/** Verkleinert ein Foto (längste Kante `edge`, möglichst unter `target` Byte) und macht ein Vorschaubild. */
export async function preparePhoto(
	file: Blob,
	{ edge: maxEdge = PHOTO_EDGE, target = TARGET_BYTES } = {}
): Promise<PreparedPhoto> {
	const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
	try {
		const size = fitInside(bitmap.width, bitmap.height, maxEdge);
		const big = canvas(size.width, size.height);
		big.ctx.drawImage(bitmap, 0, 0, size.width, size.height);
		let photo = await toJpeg(big.c, 0.85);
		for (const q of [0.75, 0.65, 0.55]) {
			if (photo.size <= target) break;
			photo = await toJpeg(big.c, q);
		}

		const sq = centerSquare(bitmap.width, bitmap.height);
		const edge = Math.min(THUMB_EDGE, sq.size);
		const small = canvas(edge, edge);
		small.ctx.drawImage(bitmap, sq.x, sq.y, sq.size, sq.size, 0, 0, edge, edge);
		const thumb = await toJpeg(small.c, 0.8);
		return { photo, thumb, width: size.width, height: size.height };
	} finally {
		bitmap.close();
	}
}

export type UploadResult = { ok: true } | { ok: false; error: string };

export async function uploadPhoto(file: File | Blob, takenAt?: number): Promise<UploadResult> {
	let prepared: PreparedPhoto;
	try {
		prepared = await preparePhoto(file);
	} catch {
		return { ok: false, error: 'Dieses Bildformat kann der Browser nicht lesen.' };
	}
	const body = new FormData();
	body.set('photo', prepared.photo, 'foto.jpg');
	body.set('thumb', prepared.thumb, 'vorschau.jpg');
	body.set('width', String(prepared.width));
	body.set('height', String(prepared.height));
	if (takenAt) body.set('takenAt', String(takenAt));
	try {
		const res = await fetch('/app/photos/upload', { method: 'POST', body });
		const json = (await res.json().catch(() => ({}))) as { error?: string };
		return res.ok ? { ok: true } : { ok: false, error: json.error ?? `Fehler ${res.status}` };
	} catch {
		return { ok: false, error: 'Keine Verbindung zum Server.' };
	}
}

/** Vom Handy geteilte Bilder (Service Worker legt sie hier ab, siehe share_target) */
export const SHARE_INBOX = 'famhub-share-inbox';

export async function takeSharedFiles(): Promise<File[]> {
	if (!('caches' in window)) return [];
	const cache = await caches.open(SHARE_INBOX);
	const files: File[] = [];
	for (const request of await cache.keys()) {
		const res = await cache.match(request);
		if (!res) continue;
		const blob = await res.blob();
		files.push(
			new File([blob], decodeURIComponent(res.headers.get('x-name') ?? 'foto'), {
				type: blob.type,
				lastModified: Number(res.headers.get('x-modified')) || Date.now()
			})
		);
		await cache.delete(request);
	}
	return files;
}
