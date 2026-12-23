/**
 * Claude als Sprachverständnis (optional). Der Schlüssel gehört der Familie und wird in den
 * Einstellungen eingetragen; ohne ihn oder bei Fehlern versteht die App wie bisher mit Regeln.
 */
import Anthropic from '@anthropic-ai/sdk';
import { ANTHROPIC_API_URL } from '$app/env/private';
import { decryptToken } from '../google/crypto.js';
import {
	AI_SCHEMA,
	AI_SYSTEM,
	isAiModel,
	DEFAULT_AI_MODEL,
	type VoiceAiModel
} from '#lib/voice/ai.js';

/** Länger darf das Tablet nicht schweigen – danach verstehen die Regeln allein */
const TIMEOUT_MS = 8000;

export class AiError extends Error {}

export type AiConfig = { key: string; model: VoiceAiModel };

function client(key: string, timeout = TIMEOUT_MS) {
	return new Anthropic({ apiKey: key, baseURL: ANTHROPIC_API_URL, timeout, maxRetries: 0 });
}

/** Schlüssel der Familie entschlüsseln; null = KI aus (oder Schlüssel unlesbar) */
export async function aiConfig(family: {
	voiceAiKey: string | null;
	voiceAiModel: string;
}): Promise<AiConfig | null> {
	if (!family.voiceAiKey) return null;
	try {
		const key = await decryptToken(family.voiceAiKey);
		return { key, model: isAiModel(family.voiceAiModel) ? family.voiceAiModel : DEFAULT_AI_MODEL };
	} catch (e) {
		console.warn('Sprachsteuerung: Anthropic-Schlüssel nicht lesbar', e);
		return null;
	}
}

/** Beim Speichern: nimmt Anthropic den Schlüssel an, und gibt es das Modell dafür? */
export async function checkAiKey(key: string, model: VoiceAiModel): Promise<void> {
	try {
		await client(key, 15_000).models.retrieve(model);
	} catch (e) {
		if (e instanceof Anthropic.AuthenticationError)
			throw new AiError('Anthropic nimmt diesen Schlüssel nicht an.');
		if (e instanceof Anthropic.PermissionDeniedError || e instanceof Anthropic.NotFoundError)
			throw new AiError(
				'Dieses Modell ist mit dem Schlüssel nicht nutzbar. Bitte ein anderes wählen.'
			);
		if (e instanceof Anthropic.RateLimitError)
			throw new AiError('Anthropic meldet: zu viele Anfragen. Bitte gleich noch einmal versuchen.');
		if (e instanceof Anthropic.APIError)
			throw new AiError(`Anthropic ist gerade nicht erreichbar (${e.status ?? 'keine Antwort'}).`);
		throw e;
	}
}

/** Modelle mit serverseitigem Ausweichmodell bei Ablehnungen (Haiku hat keins) */
function withFallback(model: VoiceAiModel) {
	return model.startsWith('claude-haiku')
		? {}
		: { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const };
}

/**
 * Kurzer freier Text von Claude (z. B. eine Begrüßung). null, wenn nichts Brauchbares kam
 * oder Claude zu lange braucht – dann nimmt der Aufrufer seinen eigenen Text.
 */
export async function writeWithClaude(
	config: AiConfig,
	system: string,
	prompt: string,
	timeout = 6000,
	maxTokens = 1000
): Promise<string | null> {
	try {
		const res = await client(config.key, timeout).beta.messages.create({
			model: config.model,
			max_tokens: maxTokens,
			...withFallback(config.model),
			system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
			output_config: { effort: 'low' },
			messages: [{ role: 'user', content: prompt }]
		});
		if (res.stop_reason !== 'end_turn') {
			console.warn('Claude ohne verwertbaren Text', res.stop_reason);
			return null;
		}
		const text = res.content.filter((b) => b.type === 'text').at(-1);
		return text && text.type === 'text' ? text.text : null;
	} catch (e) {
		if (e instanceof Anthropic.APIError) {
			console.warn('Claude nicht erreichbar', e.status ?? e.message);
			return null;
		}
		throw e;
	}
}

/**
 * Fragt Claude nach der Absicht. Gibt das rohe JSON zurück (wird danach streng geprüft)
 * oder null, wenn keine brauchbare Antwort kam – dann gelten die Regeln.
 */
export function askClaude(config: AiConfig, prompt: string): Promise<unknown> {
	return askClaudeJson(config, AI_SYSTEM, AI_SCHEMA, prompt);
}

/** Wie askClaude, aber mit eigener Anweisung und eigenem Schema (z. B. Essensvorschläge) */
export async function askClaudeJson(
	config: AiConfig,
	system: string,
	schema: Record<string, unknown>,
	prompt: string,
	timeout = TIMEOUT_MS,
	maxTokens = 2000
): Promise<unknown> {
	try {
		const res = await client(config.key, timeout).beta.messages.create({
			model: config.model,
			max_tokens: maxTokens,
			...withFallback(config.model),
			system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
			output_config: { effort: 'low', format: { type: 'json_schema', schema } },
			messages: [{ role: 'user', content: prompt }]
		});
		// Abgelehnt, abgeschnitten oder Schema verfehlt: verwerfen
		if (res.stop_reason !== 'end_turn') {
			console.warn('Sprachsteuerung: Claude ohne verwertbare Antwort', res.stop_reason);
			return null;
		}
		const text = res.content.filter((b) => b.type === 'text').at(-1);
		if (!text || text.type !== 'text') return null;
		return JSON.parse(text.text) as unknown;
	} catch (e) {
		if (e instanceof SyntaxError) return null;
		if (e instanceof Anthropic.AuthenticationError) {
			console.warn('Sprachsteuerung: Anthropic-Schlüssel abgelehnt');
			return null;
		}
		if (e instanceof Anthropic.APIError) {
			console.warn('Sprachsteuerung: Claude nicht erreichbar', e.status ?? e.message);
			return null;
		}
		throw e;
	}
}
