/**
 * Gespeicherte Ansagen je Familie (ElevenLabs): Was einmal erzeugt wurde, wird wiederverwendet
 * und spart Kontingent. Höchstens STORE_BYTES je Familie; was am längsten nicht gebraucht wurde,
 * fliegt zuerst raus.
 */
import { and, eq, sql } from 'drizzle-orm';
import { db } from '../db/index.js';
import { speechCache } from '../db/schema.js';
import type { SpeechStore } from './tts.js';

/** 50 MB: bei 64 kbit/s gut 100 Minuten Ansagen */
export const STORE_BYTES = 50 * 1024 * 1024;

export function familySpeechStore(familyId: string, limit = STORE_BYTES): SpeechStore {
	return {
		async get(hash) {
			const [row] = await db
				.update(speechCache)
				.set({ hits: sql`${speechCache.hits} + 1`, usedAt: new Date() })
				.where(and(eq(speechCache.familyId, familyId), eq(speechCache.hash, hash)))
				.returning({ audio: speechCache.audio, type: speechCache.type });
			if (!row) return null;
			const audio = new Uint8Array(row.audio);
			return {
				audio: audio.buffer.slice(audio.byteOffset, audio.byteOffset + audio.byteLength),
				type: row.type
			};
		},
		async put(hash, entry, speech) {
			const audio = Buffer.from(speech.audio);
			await db
				.insert(speechCache)
				.values({
					familyId,
					hash,
					voice: entry.voice,
					text: entry.text,
					type: speech.type,
					audio,
					bytes: audio.byteLength
				})
				.onConflictDoNothing();
			await prune(familyId, limit);
		}
	};
}

/** Über der Grenze: die am längsten nicht gebrauchten Ansagen löschen */
async function prune(familyId: string, limit: number) {
	await db.execute(sql`
		delete from speech_cache where family_id = ${familyId} and hash in (
			select hash from (
				select hash, sum(bytes) over (order by used_at desc, created_at desc) as total
				from speech_cache where family_id = ${familyId}
			) ranked where total > ${limit}
		)`);
}

export type SpeechStoreStats = {
	count: number;
	bytes: number;
	/** So oft kam eine Ansage aus dem Speicher */
	hits: number;
	/** So viele Zeichen musste ElevenLabs dadurch nicht erzeugen */
	savedChars: number;
};

export async function speechStoreStats(familyId: string): Promise<SpeechStoreStats> {
	const [row] = await db
		.select({
			count: sql<number>`count(*)::int`,
			bytes: sql<number>`coalesce(sum(${speechCache.bytes}), 0)::bigint`,
			hits: sql<number>`coalesce(sum(${speechCache.hits}), 0)::bigint`,
			savedChars: sql<number>`coalesce(sum(${speechCache.hits} * char_length(${speechCache.text})), 0)::bigint`
		})
		.from(speechCache)
		.where(eq(speechCache.familyId, familyId));
	return {
		count: Number(row?.count ?? 0),
		bytes: Number(row?.bytes ?? 0),
		hits: Number(row?.hits ?? 0),
		savedChars: Number(row?.savedChars ?? 0)
	};
}

export async function forgetSavedSpeech(familyId: string): Promise<number> {
	const rows = await db
		.delete(speechCache)
		.where(eq(speechCache.familyId, familyId))
		.returning({ hash: speechCache.hash });
	return rows.length;
}
