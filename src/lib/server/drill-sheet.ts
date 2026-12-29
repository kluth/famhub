/**
 * Lern-Übungen (P13): Blatt in die Kamera → Claude vergleicht mit der Wortliste;
 * Lernwörter-Liste abfotografieren → Wörter übernehmen.
 * Nur mit Anthropic-Schlüssel (Bilder können die Abo-Programme hier nicht lesen).
 */
import type { Family } from './db/schema.js';
import { FormError } from './validation.js';
import { readPhoto } from './photo-ai.js';
import { getDrill, markSheet } from './drill.js';
import {
	parseSheet,
	parseWordList,
	SHEET_SCHEMA,
	SHEET_SYSTEM,
	sheetSpeech,
	WORDLIST_SCHEMA,
	WORDLIST_SYSTEM,
	type SheetItem
} from '#lib/drill.js';

/** Diktat-Blatt prüfen: welche Wörter stimmen, Fehler als „schwierig“ merken */
export async function checkSheet(
	family: Family,
	deviceId: string,
	photo: File | null
): Promise<{ items: SheetItem[]; say: string }> {
	const drill = await getDrill(deviceId);
	if (!drill || drill.set.kind !== 'words') throw new FormError('Gerade läuft kein Diktat.');
	const words = drill.set.words;
	const answer = await readPhoto(
		family,
		photo,
		SHEET_SYSTEM,
		SHEET_SCHEMA,
		`<woerter>\n${words.join('\n')}\n</woerter>`
	);
	const items = parseSheet(answer, words);
	await markSheet(
		family.id,
		deviceId,
		items.filter((i) => !i.ok).map((i) => i.word)
	);
	return { items, say: sheetSpeech(items) };
}

/** Lernwörter-Liste vom Foto ablesen (die Eltern prüfen sie vor dem Speichern) */
export async function scanWordList(family: Family, photo: File | null): Promise<string[]> {
	const words = parseWordList(
		await readPhoto(
			family,
			photo,
			WORDLIST_SYSTEM,
			WORDLIST_SCHEMA,
			'Welche Lernwörter stehen hier?'
		)
	);
	if (!words.length) throw new FormError('Auf dem Foto habe ich keine Wörter gefunden.', 'photo');
	return words;
}
