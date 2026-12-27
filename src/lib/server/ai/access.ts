/**
 * Welche KI eine Familie nutzt: ein Abo über das offizielle Programm des Anbieters (falls
 * gewählt und angemeldet) oder der Anthropic-API-Schlüssel. Ohne beides: keine KI, dann
 * gelten Regeln und Vorlagen.
 */
import { eq } from 'drizzle-orm';
import { db } from '../db/index.js';
import { families, type Family } from '../db/schema.js';
import { decryptToken, encryptToken } from '../google/crypto.js';
import { aiConfig, askClaude, askClaudeJson, writeWithClaude, type AiConfig } from '../voice/ai.js';
import { askProgram } from './cli.js';
import { recordAi } from './usage.js';
import {
	CLI_ERRORS,
	isSubscription,
	structuredFrom,
	subscriptionInfo,
	type AiSubscription
} from '#lib/ai-access.js';
import { AI_SCHEMA, AI_SYSTEM } from '#lib/voice/ai.js';

export type AiAccess =
	| ({ kind: 'api' } & AiConfig)
	| {
			kind: 'cli';
			provider: AiSubscription;
			familyId: string;
			credential: string;
			model: string | undefined;
	  };

type AccessFamily = Pick<
	Family,
	| 'id'
	| 'voiceAiKey'
	| 'voiceAiModel'
	| 'aiMonthlyCapCents'
	| 'aiProvider'
	| 'aiClaudeToken'
	| 'aiCodexAuth'
	| 'aiGeminiAuth'
>;

const COLUMN = {
	claude: 'aiClaudeToken',
	chatgpt: 'aiCodexAuth',
	gemini: 'aiGeminiAuth'
} as const satisfies Record<AiSubscription, keyof Family>;

export function hasLogin(family: AccessFamily, provider: AiSubscription): boolean {
	return !!family[COLUMN[provider]];
}

export async function saveLogin(familyId: string, provider: AiSubscription, plain: string | null) {
	const sealed = plain ? await encryptToken(plain) : null;
	await db
		.update(families)
		.set({
			[COLUMN[provider]]: sealed,
			// Das Claude-Token gilt ein Jahr ab Erstellung – erneuerte Anmeldedateien zählen nicht
			...(provider === 'claude' ? { aiClaudeTokenAt: plain ? new Date() : null } : {})
		})
		.where(eq(families.id, familyId));
}

async function subscriptionAccess(family: AccessFamily): Promise<AiAccess | null> {
	const provider = family.aiProvider;
	if (!isSubscription(provider)) return null;
	const sealed = family[COLUMN[provider]];
	if (!sealed) return null;
	try {
		return {
			kind: 'cli',
			provider,
			familyId: family.id,
			credential: await decryptToken(sealed),
			model: provider === 'claude' ? family.voiceAiModel : undefined
		};
	} catch (e) {
		console.warn(`KI-Abo ${provider}: Anmeldung nicht lesbar`, e);
		return null;
	}
}

/** Ist überhaupt KI eingerichtet (Schlüssel oder angemeldetes Abo)? Ohne Entschlüsseln. */
export function aiConfigured(family: AccessFamily): boolean {
	return (
		!!family.voiceAiKey ||
		(isSubscription(family.aiProvider) && hasLogin(family, family.aiProvider))
	);
}

/** Abo (falls gewählt und angemeldet), sonst API-Schlüssel, sonst null */
export async function aiAccess(family: AccessFamily): Promise<AiAccess | null> {
	const sub = await subscriptionAccess(family);
	if (sub) return sub;
	const api = await aiConfig(family);
	return api ? { kind: 'api', ...api } : null;
}

/** Wie lange ein Programm brauchen darf (es startet jedes Mal neu) */
const CLI_TIMEOUT = { understand: 15_000, text: 20_000, long: 40_000, check: 60_000 } as const;

export type CliAnswer =
	{ ok: true; text: string; structured?: unknown } | { ok: false; message: string };

async function fromProgram(
	access: Extract<AiAccess, { kind: 'cli' }>,
	req: { system: string; prompt: string; schema?: Record<string, unknown> },
	timeoutMs: number
): Promise<CliAnswer> {
	const result = await askProgram(
		access.familyId,
		access.provider,
		access.credential,
		{ ...req, model: access.model },
		timeoutMs
	);
	// Erneuerte Anmeldung sofort sichern – die alte gilt danach oft nicht mehr
	if (result.credential) {
		await saveLogin(access.familyId, access.provider, result.credential).catch((e: unknown) =>
			console.warn('KI-Abo: erneuerte Anmeldung nicht gespeichert', e)
		);
		access.credential = result.credential;
	}
	if (result.outcome.ok) {
		await recordAi(access.familyId, { ok: true });
		return result.outcome;
	}
	const { reason, detail } = result.outcome;
	console.warn(`KI-Abo ${access.provider}: ${reason}`, detail);
	await recordAi(access.familyId, { ok: false, error: CLI_ERRORS[reason] });
	return { ok: false, message: CLI_ERRORS[reason] };
}

/** Sprachverständnis: rohes JSON (wird danach streng geprüft) oder null */
export async function askAi(access: AiAccess, prompt: string): Promise<unknown> {
	if (access.kind === 'api') return askClaude(access, prompt);
	const answer = await fromProgram(
		access,
		{ system: AI_SYSTEM, prompt, schema: AI_SCHEMA },
		CLI_TIMEOUT.understand
	);
	return answer.ok ? structuredFrom(answer) : null;
}

/** Strukturierte Antwort nach eigenem Schema (rohes JSON, vom Aufrufer zu prüfen) oder null */
export async function aiJson(
	access: AiAccess,
	system: string,
	schema: Record<string, unknown>,
	prompt: string
): Promise<unknown> {
	if (access.kind === 'api') return askClaudeJson(access, system, schema, prompt, 30_000, 4000);
	const answer = await fromProgram(access, { system, prompt, schema }, CLI_TIMEOUT.long);
	return answer.ok ? structuredFrom(answer) : null;
}

/**
 * Freier Text (Begrüßung, Antwort, Witz) oder null. `long`: längere Texte wie eine Geschichte –
 * mehr Zeit und mehr Platz für die Antwort.
 */
export async function aiText(
	access: AiAccess,
	system: string,
	prompt: string,
	opts: { long?: boolean } = {}
): Promise<string | null> {
	if (access.kind === 'api') {
		return opts.long
			? writeWithClaude(access, system, prompt, 25_000, 3000)
			: writeWithClaude(access, system, prompt);
	}
	const answer = await fromProgram(
		access,
		{ system, prompt },
		opts.long ? CLI_TIMEOUT.long : CLI_TIMEOUT.text
	);
	return answer.ok ? answer.text : null;
}

/** „Verbindung prüfen“ in den Einstellungen */
export async function checkSubscription(
	family: AccessFamily & { aiProvider: AiSubscription }
): Promise<CliAnswer> {
	const access = await subscriptionAccess(family);
	if (!access || access.kind !== 'cli') {
		return { ok: false, message: 'Noch nicht angemeldet.' };
	}
	const answer = await fromProgram(
		access,
		{
			system: 'Du prüfst nur die Verbindung. Antworte mit genau einem Wort.',
			prompt: 'Antworte mit: OK'
		},
		CLI_TIMEOUT.check
	);
	if (!answer.ok) return answer;
	const program = subscriptionInfo(access.provider).program;
	return { ok: true, text: `${program} antwortet: „${answer.text.trim().slice(0, 40)}“` };
}
