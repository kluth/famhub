/**
 * „Hör mir zu“ (P13): Buchseite per Foto lesen, Vorlesen anhören und vergleichen.
 * Nichts davon wird gespeichert – der Seitentext lebt nur auf dem Tablet-Bildschirm.
 */
import type { Family } from './db/schema.js';
import { FormError } from './validation.js';
import { readPhoto } from './photo-ai.js';
import { transcribeFor } from './voice/speech.js';
import {
	compareReading,
	PAGE_SCHEMA,
	PAGE_SYSTEM,
	parsePage,
	type ReadingResult
} from '#lib/reading.js';

export async function readBookPage(family: Family, photo: File | null): Promise<string> {
	const text = parsePage(
		await readPhoto(
			family,
			photo,
			PAGE_SYSTEM,
			PAGE_SCHEMA,
			'Welcher Text steht auf dieser Buchseite?'
		)
	);
	if (!text) {
		throw new FormError(
			'Auf dem Foto finde ich keinen Text. Halt die Seite gerade und nah in die Kamera.',
			'photo'
		);
	}
	return text;
}

/** Kein Prompt mit dem Seitentext: sonst „hört“ die Erkennung, was dasteht, statt was gelesen wurde */
export async function listenReading(
	family: Family,
	audio: Blob,
	pageText: string,
	name: string
): Promise<ReadingResult & { heard: string }> {
	const heard = await transcribeFor(family, audio, { prompt: '', terms: [] });
	return { ...compareReading(pageText, heard, name), heard };
}
