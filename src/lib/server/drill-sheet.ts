/**
 * Lern-Übungen (P13): Blatt in die Kamera → Claude vergleicht mit der Wortliste;
 * Lernwörter-Liste abfotografieren → Wörter übernehmen.
 * Nur mit Anthropic-Schlüssel (Bilder können die Abo-Programme hier nicht lesen).
 */
import Anthropic from '@anthropic-ai/sdk';
import type { Family } from './db/schema.js';
import { FormError } from './validation.js';
import { aiConfig, createMessage } from './voice/ai.js';
import { aiBudgetReached } from './ai/usage.js';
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

const TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
type ImageType = (typeof TYPES)[number];
const MAX_BYTES = 6 * 1024 * 1024;

/** Ein Foto mit strukturierter Antwort lesen; null, wenn nichts Brauchbares kam */
async function readPhoto(
	family: Family,
	photo: File | null,
	system: string,
	schema: Record<string, unknown>,
	text: string
): Promise<unknown> {
	if (!photo || photo.size === 0) throw new FormError('Bitte ein Foto machen.', 'photo');
	if (!TYPES.includes(photo.type as ImageType)) {
		throw new FormError('Bitte ein Foto (JPEG, PNG oder WebP).', 'photo');
	}
	if (photo.size > MAX_BYTES)
		throw new FormError('Das Foto ist zu groß (höchstens 6 MB).', 'photo');
	const config = await aiConfig(family);
	if (!config) {
		throw new FormError(
			'Zum Lesen von Fotos braucht FamHub einen Anthropic-Schlüssel (Einstellungen → Verstehen).'
		);
	}
	if (family.voiceAiKey && (await aiBudgetReached(family))) {
		throw new FormError('Die KI-Grenze für diesen Monat ist erreicht.');
	}
	const data = Buffer.from(await photo.arrayBuffer()).toString('base64');
	try {
		const res = await createMessage(config, 45_000, {
			max_tokens: 3000,
			system,
			output_config: { effort: 'low', format: { type: 'json_schema', schema } },
			messages: [
				{
					role: 'user',
					content: [
						{
							type: 'image',
							source: { type: 'base64', media_type: photo.type as ImageType, data }
						},
						{ type: 'text', text }
					]
				}
			]
		});
		if (res.stop_reason === 'refusal') throw new FormError('Dieses Foto kann ich nicht lesen.');
		const block = res.content.filter((b) => b.type === 'text').at(-1);
		return res.stop_reason === 'end_turn' && block?.type === 'text' ? JSON.parse(block.text) : null;
	} catch (e) {
		if (e instanceof FormError) throw e;
		if (e instanceof SyntaxError) return null;
		if (e instanceof Anthropic.APIError) {
			throw new FormError('Die KI ist gerade nicht erreichbar. Bitte später nochmal.');
		}
		throw e;
	}
}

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
