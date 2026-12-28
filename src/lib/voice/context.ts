/**
 * Gesprächskontext: Nachfragen wie „Und morgen?“, „Und Paul?“ oder „Und Brot“ beziehen sich
 * auf den letzten Satz. Ohne KI, rein aus dem, was zuletzt gefragt wurde.
 */
import { classifyWaste } from '#lib/waste.js';
import type { MealSlot } from '#lib/meals.js';
import { HOLIDAYS } from './holidays.js';
import {
	extractShoppingItems,
	matchList,
	mentionedDay,
	stripLeading,
	type ParsedUtterance,
	type VoiceContext,
	type VoiceIntent
} from './intents.js';
import { tokenize } from './text.js';

/** Ein Wortwechsel: was gesagt wurde und was das Tablet geantwortet hat */
export type VoiceTurn = { user: string; assistant: string };

/** Was das Tablet zuletzt verstanden und geantwortet hat (pro Tablet, wenige Minuten). */
export type VoiceMemory = {
	last: VoiceIntent;
	say: string;
	speakerId: string | null;
};

/** Zustimmung vor der Nachfrage: „Ja, und Brot“, „Genau, und morgen?“ */
const AGREE = new Set(['ja', 'jo', 'jap', 'genau', 'gut', 'super', 'prima', 'okay', 'ok', 'danke']);

function dropAgree<T extends { norm: string }>(tokens: T[]): T[] {
	let i = 0;
	while (i < tokens.length - 1 && AGREE.has(tokens[i].norm)) i++;
	return tokens.slice(i);
}

/**
 * Hört das Tablet nach seiner Antwort weiter zu, fängt das Mikrofon manchmal noch deren Ende
 * mit ein („… auf der Liste Supermarkt. Und Brot.“). Ganze Sätze am Anfang, die nur aus Wörtern
 * der eigenen Antwort bestehen, fallen weg – solange danach noch etwas kommt.
 */
export function stripEcho(text: string, said: string | null | undefined): string {
	if (!said) return text;
	const own = new Set(tokenize(said).map((t) => t.norm));
	const parts = text.split(/(?<=[.!?])\s+/);
	let i = 0;
	while (i < parts.length - 1) {
		const words = tokenize(parts[i]).map((t) => t.norm);
		if (words.length === 0 || !words.every((w) => own.has(w))) break;
		i++;
	}
	return i === 0 ? text : parts.slice(i).join(' ');
}

/** Beginnt der Satz wie eine Nachfrage? „Und …“, „Was ist mit …“, „Wie sieht's … aus“ */
export function isFollowUp(words: string[]): 'explicit' | 'short' | false {
	if (words.length === 0) return false;
	if (words[0] === 'und' || words[0] === 'auch') return 'explicit';
	const s = words.join(' ');
	if (/^(was|wie) (ist|sieht es|siehts|waere es|ists) (mit|denn mit|bei)\b/.test(s))
		return 'explicit';
	return words.length <= 3 && !/^(ja|nein|nee|danke|okay|ok)$/.test(s) ? 'short' : false;
}

function mealSlot(w: string[]): MealSlot | null {
	if (w.some((x) => x.startsWith('mittag'))) return 'lunch';
	if (w.some((x) => x.startsWith('abend'))) return 'dinner';
	return null;
}

/**
 * Wendet den letzten Satz auf eine Nachfrage an. Gibt das Ergebnis unverändert zurück,
 * wenn der Satz für sich verständlich ist oder es keinen passenden Zusammenhang gibt.
 */
export function withContext(
	parsed: ParsedUtterance,
	text: string,
	memory: VoiceMemory | null,
	ctx: VoiceContext
): ParsedUtterance {
	if (!memory) return parsed;
	const tokens = dropAgree(stripLeading(tokenize(text), ctx.wakeWord));
	const w = tokens.map((t) => t.norm);
	const followUp = isFollowUp(w);
	if (!followUp) return parsed;
	const last = memory.last;
	const member = parsed.mentionedIds[0] ?? null;
	const day = mentionedDay(w, ctx.today);
	const use = (intent: VoiceIntent, speakerId = parsed.speakerId): ParsedUtterance => ({
		...parsed,
		intent,
		speakerId
	});

	// „Und zum Mittagessen?“ nach dem Essen von übermorgen: der Tag bleibt
	const intent = parsed.intent;
	if (
		day === null &&
		intent.kind === last.kind &&
		intent.kind !== 'mealplan' &&
		last.kind !== 'mealplan' &&
		intent.kind !== 'pack.query' &&
		last.kind !== 'pack.query' &&
		'day' in intent &&
		'day' in last
	)
		return use({ ...intent, day: last.day });
	// Für sich verständlich – außer „Und Paul?“, das sonst als Begrüßung gilt
	// („Ich bin Emma“ bleibt eine Begrüßung)
	if (intent.kind !== 'unknown' && !(intent.kind === 'greet' && followUp === 'explicit'))
		return parsed;

	switch (last.kind) {
		case 'weather':
		case 'agenda':
			if (day !== null) return use({ ...last, day });
			break;
		case 'meal': {
			const slot = mealSlot(w);
			if (day !== null || slot)
				return use({
					kind: 'meal',
					day: day ?? last.day,
					slot: slot ?? (day !== null ? null : last.slot)
				});
			break;
		}
		case 'points':
		case 'chores.list':
			if (member) return use(last, member);
			break;
		case 'countdown': {
			if (member) return use({ kind: 'countdown', target: { kind: 'birthday', memberId: member } });
			const holiday = HOLIDAYS.find((h) => h.words.some((x) => w.includes(x)));
			if (holiday)
				return use({ kind: 'countdown', target: { kind: 'holiday', title: holiday.title } });
			break;
		}
		case 'waste': {
			const type = classifyWaste(text);
			if (type !== 'other') return use({ kind: 'waste', type });
			break;
		}
		case 'shopping.add':
		case 'shopping.read': {
			if (last.kind === 'shopping.read') {
				const named = tokens.map((t) => matchList(t.norm, ctx.lists)).find(Boolean);
				return named ? use({ kind: 'shopping.read', listId: named }) : parsed;
			}
			// „und“ trennt Artikel – ein „und“ am Anfang ergibt keinen leeren Artikel
			const { items, listId } = extractShoppingItems(tokens, ctx.lists);
			if (items.length > 0 && parsed.mentionedIds.length === 0)
				return use({ kind: 'shopping.add', items, listId: listId ?? last.listId });
			break;
		}
	}
	return parsed;
}
