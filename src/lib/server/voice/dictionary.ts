/**
 * Familien-Wörterbuch (P14) – Speicher und Lernen aus Korrekturen.
 */
import { and, asc, eq } from 'drizzle-orm';
import { db } from '../db/index.js';
import { voiceWords } from '../db/schema.js';
import { cleanEntry, correctionPair, type DictEntry } from '#lib/voice/dictionary.js';

/** So lange gilt ein „nicht verstanden“ als Vorlage für die nächste Korrektur */
const CORRECTION_WINDOW_MS = 60_000;
const MAX_WORDS = 200;
const lastMiss = new Map<string, { text: string; at: number }>();

/** Bestätigte Einträge – die wendet das Tablet an */
export async function familyDictionary(familyId: string): Promise<DictEntry[]> {
	return db
		.select({ heard: voiceWords.heard, means: voiceWords.means })
		.from(voiceWords)
		.where(and(eq(voiceWords.familyId, familyId), eq(voiceWords.confirmed, true)));
}

export function listWords(familyId: string) {
	return db
		.select({
			id: voiceWords.id,
			heard: voiceWords.heard,
			means: voiceWords.means,
			confirmed: voiceWords.confirmed
		})
		.from(voiceWords)
		.where(eq(voiceWords.familyId, familyId))
		.orderBy(asc(voiceWords.heard));
}

async function count(familyId: string) {
	return (
		await db.select({ id: voiceWords.id }).from(voiceWords).where(eq(voiceWords.familyId, familyId))
	).length;
}

/** Eintragen oder (bei gleichem „gehört“) ändern. false = ungültig oder voll. */
export async function addWord(
	familyId: string,
	heard: string,
	means: string,
	confirmed = true
): Promise<boolean> {
	const entry = cleanEntry(heard, means);
	if (!entry) return false;
	if ((await count(familyId)) >= MAX_WORDS) return false;
	await db
		.insert(voiceWords)
		.values({ familyId, ...entry, confirmed })
		.onConflictDoUpdate({
			target: [voiceWords.familyId, voiceWords.heard],
			set: confirmed ? { means: entry.means, confirmed: true } : { means: entry.means }
		});
	return true;
}

export async function confirmWord(familyId: string, id: string) {
	await db
		.update(voiceWords)
		.set({ confirmed: true })
		.where(and(eq(voiceWords.familyId, familyId), eq(voiceWords.id, id)));
}

export async function removeWord(familyId: string, id: string) {
	await db.delete(voiceWords).where(and(eq(voiceWords.familyId, familyId), eq(voiceWords.id, id)));
}

/**
 * Nach jeder Antwort: Nicht verstanden? Merken. Gleich danach verstanden und nur ein Wort anders?
 * Dann das Wortpaar als Vorschlag ablegen (Eltern bestätigen unter „Sprachbefehle“).
 */
export async function learnFromTurn(
	familyId: string,
	deviceId: string,
	transcript: string,
	understood: boolean,
	now = Date.now()
): Promise<DictEntry | null> {
	const text = transcript.trim();
	if (!text) return null;
	if (!understood) {
		lastMiss.set(deviceId, { text, at: now });
		return null;
	}
	const miss = lastMiss.get(deviceId);
	lastMiss.delete(deviceId);
	if (!miss || now - miss.at > CORRECTION_WINDOW_MS) return null;
	const pair = correctionPair(miss.text, text);
	if (!pair) return null;
	const [known] = await db
		.select({ id: voiceWords.id })
		.from(voiceWords)
		.where(and(eq(voiceWords.familyId, familyId), eq(voiceWords.heard, pair.heard)));
	if (known) return null;
	return (await addWord(familyId, pair.heard, pair.means, false)) ? pair : null;
}
