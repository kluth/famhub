/** Schichtdienst (P16): Muster speichern, Tagschlaf am Tablet, Konflikte beim Bringen. */
import Anthropic from '@anthropic-ai/sdk';
import { and, eq } from 'drizzle-orm';
import { db } from './db/index.js';
import { families, members, shiftPlans, type Family } from './db/schema.js';
import { publish } from './events.js';
import { FormError, raw } from './validation.js';
import { localTime } from '#lib/time.js';
import {
	DEFAULT_SLEEP_HOURS,
	DEFAULT_TIMES,
	SHIFT_CODES,
	parsePattern,
	parseTimes,
	sleepLine,
	sleepingUntil,
	SHIFT_PHOTO_SCHEMA,
	SHIFT_PHOTO_SYSTEM,
	shiftPhotoPrompt,
	suggestFromAnswer,
	type ShiftPlan,
	type ShiftSuggestion,
	type ShiftTimes
} from '#lib/shifts.js';
import { todayFor } from './today.js';
import { aiBudgetReached } from './ai/usage.js';
import { readPages } from './letters.js';
import { aiConfig, createMessage } from './voice/ai.js';

const UUID = /^[0-9a-f-]{36}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function asTimes(raw: Record<string, { from: string; to: string }>): ShiftTimes {
	const out = { ...DEFAULT_TIMES };
	for (const code of SHIFT_CODES) if (raw[code]) out[code] = raw[code];
	return out;
}

export async function listShiftPlans(familyId: string): Promise<ShiftPlan[]> {
	const rows = await db.select().from(shiftPlans).where(eq(shiftPlans.familyId, familyId));
	return rows.map((r) => ({
		memberId: r.memberId,
		pattern: r.pattern,
		anchorDay: r.anchorDay,
		times: asTimes(r.times),
		sleepHours: r.sleepHours
	}));
}

/** Muster speichern; leeres Muster löscht den Schichtplan der Person */
export async function saveShiftPlan(familyId: string, form: FormData) {
	const memberId = raw(form, 'memberId');
	if (!UUID.test(memberId)) throw new FormError('Unbekannte Person.');
	const [m] = await db
		.select({ id: members.id })
		.from(members)
		.where(and(eq(members.id, memberId), eq(members.familyId, familyId)));
	if (!m) throw new FormError('Unbekannte Person.');
	const text = raw(form, 'pattern');
	if (!text.trim()) {
		await db.delete(shiftPlans).where(eq(shiftPlans.memberId, memberId));
		publish(familyId, 'family');
		return null;
	}
	const pattern = parsePattern(text);
	if (!pattern) {
		throw new FormError(
			'Bitte das Muster mit F (früh), S (spät), N (nacht), T (tag) und - (frei) schreiben, z. B. FFSSNN--.',
			'pattern'
		);
	}
	const anchorDay = raw(form, 'anchorDay');
	if (!DATE.test(anchorDay))
		throw new FormError('Bitte den ersten Tag des Musters wählen.', 'anchorDay');
	const sleep = Number(raw(form, 'sleepHours') || DEFAULT_SLEEP_HOURS);
	if (!Number.isInteger(sleep) || sleep < 0 || sleep > 12) {
		throw new FormError('Tagschlaf zwischen 0 und 12 Stunden.', 'sleepHours');
	}
	const values = {
		pattern,
		anchorDay,
		times: parseTimes((name) => raw(form, name)),
		sleepHours: sleep,
		updatedAt: new Date()
	};
	await db
		.insert(shiftPlans)
		.values({ memberId, familyId, ...values })
		.onConflictDoUpdate({ target: shiftPlans.memberId, set: values });
	publish(familyId, 'family');
	return pattern;
}

/** Wer schläft gerade nach dem Nachtdienst? → „Papa schläft bis 13:00 – bitte leise“ */
export async function daySleep(
	family: Pick<Family, 'id' | 'timezone'>,
	now = new Date()
): Promise<string | null> {
	const plans = await listShiftPlans(family.id);
	if (!plans.length) return null;
	const day = todayFor(family, now);
	const time = localTime(now, family.timezone);
	const sleepers = plans
		.map((p) => ({ id: p.memberId, until: sleepingUntil(p, day, time) }))
		.filter((s): s is { id: string; until: string } => !!s.until);
	if (!sleepers.length) return null;
	const names = await db
		.select({ id: members.id, name: members.displayName })
		.from(members)
		.where(eq(members.familyId, family.id));
	const until = sleepers.map((s) => s.until).sort()[sleepers.length - 1];
	return sleepLine(
		sleepers.map((s) => names.find((n) => n.id === s.id)?.name ?? '?'),
		until
	);
}

/**
 * Dienstplan-Foto (P16): Claude liest die Schichten einer Person, FamHub schlägt das
 * Muster vor. Gespeichert wird erst, wenn die Familie den Vorschlag übernimmt.
 */
export async function readShiftPhoto(family: Family, form: FormData): Promise<ShiftSuggestion> {
	const memberId = raw(form, 'memberId');
	if (!UUID.test(memberId)) throw new FormError('Unbekannte Person.');
	const [m] = await db
		.select({ name: members.displayName })
		.from(members)
		.where(and(eq(members.id, memberId), eq(members.familyId, family.id)));
	if (!m) throw new FormError('Unbekannte Person.');
	const pages = await readPages(form);
	if (family.voiceAiKey && (await aiBudgetReached(family))) {
		throw new FormError(
			'Die KI-Grenze für diesen Monat ist erreicht (Einstellungen → Verstehen → KI-Status).'
		);
	}
	const config = await aiConfig(family);
	if (!config) {
		throw new FormError(
			'Zum Lesen braucht FamHub einen Anthropic-Schlüssel (Einstellungen → Verstehen).'
		);
	}
	const blocks: Anthropic.Beta.BetaContentBlockParam[] = pages.map((p) =>
		p.type === 'application/pdf'
			? { type: 'document', source: { type: 'base64', media_type: p.type, data: p.data } }
			: { type: 'image', source: { type: 'base64', media_type: p.type, data: p.data } }
	);
	blocks.push({ type: 'text', text: shiftPhotoPrompt(todayFor(family), m.name) });
	let answer: unknown;
	try {
		const res = await createMessage(config, 90_000, {
			max_tokens: 6000,
			system: SHIFT_PHOTO_SYSTEM,
			output_config: {
				effort: 'medium',
				format: { type: 'json_schema', schema: SHIFT_PHOTO_SCHEMA }
			},
			messages: [{ role: 'user', content: blocks }]
		});
		if (res.stop_reason !== 'end_turn') {
			throw new FormError('Das hat nicht geklappt. Bitte noch einmal versuchen.');
		}
		const text = res.content.filter((b) => b.type === 'text').at(-1);
		answer = text && text.type === 'text' ? JSON.parse(text.text) : null;
	} catch (e) {
		if (e instanceof FormError) throw e;
		if (e instanceof SyntaxError) {
			throw new FormError('Das hat nicht geklappt. Bitte noch einmal versuchen.');
		}
		if (e instanceof Anthropic.APIError) {
			console.warn('Dienstplan: Anthropic-Fehler', e.status ?? e.message);
			throw new FormError('Anthropic ist gerade nicht erreichbar. Bitte später noch einmal.');
		}
		throw e;
	}
	const suggestion = suggestFromAnswer(answer);
	if (!suggestion) {
		throw new FormError(
			`Darauf konnte ich keine Schichten von ${m.name} erkennen. Bitte ein schärferes Foto versuchen.`
		);
	}
	return suggestion;
}

/** Wer schläft gerade nach dem Nachtdienst? Mitteilungen an sie kommen ohne Ton (P16). */
export async function sleepingMembers(familyId: string, now = new Date()): Promise<Set<string>> {
	const plans = await listShiftPlans(familyId);
	if (!plans.length) return new Set();
	const [family] = await db
		.select({ timezone: families.timezone })
		.from(families)
		.where(eq(families.id, familyId));
	if (!family) return new Set();
	const day = todayFor(family, now);
	const time = localTime(now, family.timezone);
	return new Set(plans.filter((p) => sleepingUntil(p, day, time)).map((p) => p.memberId));
}
