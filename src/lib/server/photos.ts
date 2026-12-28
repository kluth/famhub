import { and, asc, count, desc, eq, sql } from 'drizzle-orm';
import { db } from './db/index.js';
import { families, photos, type Member } from './db/schema.js';
import { publish } from './events.js';
import { FormError, raw } from './validation.js';
import {
	MAX_PHOTOS,
	MAX_PHOTO_BYTES,
	MAX_THUMB_BYTES,
	SCREENSAVER_MINUTES,
	SLIDE_SECONDS,
	sniffImage
} from '#lib/photos.js';

const UUID = /^[0-9a-f-]{36}$/i;

export function listPhotos(familyId: string) {
	return db
		.select({
			id: photos.id,
			source: photos.source,
			addedBy: photos.addedBy,
			width: photos.width,
			height: photos.height,
			takenAt: photos.takenAt,
			people: photos.people,
			veto: photos.veto,
			hidden: photos.hidden,
			keep: photos.keep,
			createdAt: photos.createdAt
		})
		.from(photos)
		.where(eq(photos.familyId, familyId))
		.orderBy(desc(photos.createdAt), asc(photos.id));
}

/** Nur die IDs, für die Diashow am Tablet */
export async function photoIds(familyId: string) {
	// Ausgeblendete und solche mit Veto einer abgebildeten Person nicht
	const rows = await db
		.select({ id: photos.id })
		.from(photos)
		.where(
			and(
				eq(photos.familyId, familyId),
				eq(photos.hidden, false),
				sql`cardinality(${photos.veto}) = 0`
			)
		);
	return rows.map((r) => r.id);
}

export async function photoCount(familyId: string) {
	const [row] = await db.select({ n: count() }).from(photos).where(eq(photos.familyId, familyId));
	return row?.n ?? 0;
}

export type NewPhoto = {
	familyId: string;
	memberId: string | null;
	source: 'upload' | 'google';
	sourceRef?: string | null;
	data: Uint8Array;
	thumb: Uint8Array;
	width?: number | null;
	height?: number | null;
	takenAt?: Date | null;
};

function size(value: number | null | undefined) {
	return value && Number.isInteger(value) && value > 0 && value <= 20_000 ? value : null;
}

/**
 * Speichert ein Foto. Gibt `false` zurück, wenn es (laut Google-ID) schon da ist.
 * Wirft FormError bei ungültigen Bildern oder vollem Speicher.
 */
export async function addPhoto(input: NewPhoto, opts: { publish?: boolean } = {}) {
	const mime = sniffImage(input.data);
	if (!mime || !sniffImage(input.thumb)) {
		throw new FormError('Das ist kein Foto (erlaubt: JPEG, PNG, WebP).');
	}
	if (input.data.byteLength > MAX_PHOTO_BYTES || input.thumb.byteLength > MAX_THUMB_BYTES) {
		throw new FormError('Das Foto ist zu groß.');
	}
	if ((await photoCount(input.familyId)) >= MAX_PHOTOS) {
		throw new FormError(
			`Es sind schon ${MAX_PHOTOS} Fotos gespeichert. Bitte erst welche löschen.`
		);
	}
	const taken = input.takenAt && !Number.isNaN(input.takenAt.getTime()) ? input.takenAt : null;
	const rows = await db
		.insert(photos)
		.values({
			familyId: input.familyId,
			addedBy: input.memberId,
			source: input.source,
			sourceRef: input.sourceRef ?? null,
			mime,
			width: size(input.width),
			height: size(input.height),
			takenAt: taken,
			data: Buffer.from(input.data),
			thumb: Buffer.from(input.thumb)
		})
		.onConflictDoNothing()
		.returning({ id: photos.id });
	if (opts.publish !== false && rows.length) publish(input.familyId, 'photos');
	return rows.length > 0;
}

export async function getPhotoFile(familyId: string, id: string, thumb: boolean) {
	if (!UUID.test(id)) return null;
	const [row] = await db
		.select({ mime: photos.mime, bytes: thumb ? photos.thumb : photos.data })
		.from(photos)
		.where(and(eq(photos.id, id), eq(photos.familyId, familyId)));
	if (!row) return null;
	// Vorschaubilder sind immer JPEG/PNG/WebP – Typ aus den Bytes
	return { mime: sniffImage(row.bytes) ?? row.mime, bytes: row.bytes };
}

/** Löschen dürfen Eltern und wer das Foto hinzugefügt hat. */
export async function deletePhoto(
	familyId: string,
	id: string,
	member: Pick<Member, 'id' | 'role'>
) {
	if (!UUID.test(id)) throw new FormError('Foto nicht gefunden.');
	const [row] = await db
		.select({ addedBy: photos.addedBy })
		.from(photos)
		.where(and(eq(photos.id, id), eq(photos.familyId, familyId)));
	if (!row) throw new FormError('Foto nicht gefunden.');
	if (member.role !== 'parent' && row.addedBy !== member.id) {
		throw new FormError('Nur Eltern oder wer das Foto hinzugefügt hat, können es löschen.');
	}
	await db.delete(photos).where(and(eq(photos.id, id), eq(photos.familyId, familyId)));
	publish(familyId, 'photos');
}

export async function deleteAllPhotos(familyId: string) {
	await db.delete(photos).where(eq(photos.familyId, familyId));
	publish(familyId, 'photos');
}

function pick<T extends number>(
	form: FormData,
	name: string,
	allowed: readonly T[],
	label: string
) {
	const value = Number(raw(form, name));
	if (!allowed.includes(value as T)) throw new FormError(`Bitte ${label} auswählen.`, name);
	return value as T;
}

const HOURS = Array.from({ length: 24 }, (_, i) => i);

export function parseScreensaverForm(form: FormData) {
	return {
		screensaverMinutes: pick(form, 'minutes', SCREENSAVER_MINUTES, 'eine Wartezeit'),
		slideSeconds: pick(form, 'seconds', SLIDE_SECONDS, 'eine Anzeigedauer'),
		nightStart: pick(form, 'nightStart', HOURS, 'den Beginn der Nachtruhe'),
		nightEnd: pick(form, 'nightEnd', HOURS, 'das Ende der Nachtruhe'),
		// Leer: in den Ferien wie sonst auch
		holidayNightEnd:
			raw(form, 'holidayNightEnd') === ''
				? null
				: pick(form, 'holidayNightEnd', HOURS, 'das Ende der Nachtruhe in den Ferien')
	};
}

export async function saveScreensaver(
	familyId: string,
	values: ReturnType<typeof parseScreensaverForm>
) {
	await db.update(families).set(values).where(eq(families.id, familyId));
	publish(familyId, 'family');
}
