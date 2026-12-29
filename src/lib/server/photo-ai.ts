/**
 * Fotos mit Claude lesen (Diktat-Blatt, Lernwörter, Wochenplan): strukturierte Antwort,
 * nur mit Anthropic-Schlüssel (Bilder können die Abo-Programme hier nicht lesen).
 */
import Anthropic from '@anthropic-ai/sdk';
import type { Family } from './db/schema.js';
import { FormError } from './validation.js';
import { aiConfig, createMessage } from './voice/ai.js';
import { aiBudgetReached } from './ai/usage.js';

const TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
type ImageType = (typeof TYPES)[number];
const MAX_BYTES = 6 * 1024 * 1024;

/** Ein Foto mit strukturierter Antwort lesen; null, wenn nichts Brauchbares kam */
export async function readPhoto(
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
