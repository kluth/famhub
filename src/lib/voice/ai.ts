/**
 * Freie Sätze mit Claude verstehen (optional, mit eigenem Anthropic-Schlüssel).
 * Claude bestimmt nur die Absicht; ausgeführt und beantwortet wird wie bisher von der App.
 * Hier steht alles, was ohne Netz testbar ist: Modelle, Schema, Prompt und die strenge
 * Prüfung der Antwort gegen die Daten der Familie.
 */
import { HOLIDAYS } from './holidays.js';
import { KIOSK_PAGES, type KioskPage, type VoiceContext, type VoiceIntent } from './intents.js';
import { COMMANDS, type CommandDef } from './commands.js';
import type { VoiceTurn } from './context.js';

export const VOICE_AI_MODELS = [
	{ value: 'claude-opus-5-6', label: 'Claude Opus 5.6 – versteht am besten' },
	{ value: 'claude-sonnet-5-6', label: 'Claude Sonnet 5.6 – etwas schneller und günstiger' },
	{ value: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 – am schnellsten, sehr günstig' }
] as const;
export type VoiceAiModel = (typeof VOICE_AI_MODELS)[number]['value'];
export const DEFAULT_AI_MODEL: VoiceAiModel = 'claude-opus-5-6';

export function isAiModel(value: string): value is VoiceAiModel {
	return VOICE_AI_MODELS.some((m) => m.value === value);
}

/** Absichten, die Claude wählen darf (ohne Begrüßung, die erkennen die Regeln) */
const AI_KINDS = [
	'help',
	'cancel',
	'thanks',
	'repeat',
	'navigate',
	'time',
	'date',
	'weather',
	'meal',
	'mealplan',
	'agenda',
	'waste',
	'countdown',
	'points',
	'turn',
	'jar',
	'chores.list',
	'chores.done',
	'shopping.add',
	'shopping.read',
	'ask',
	'joke',
	'story',
	'command',
	'unknown'
] as const;
type AiKind = (typeof AI_KINDS)[number];

const WASTE = ['rest', 'bio', 'paper', 'plastic', 'glass', 'bulky'] as const;
const nullable = (values: readonly string[]) => ({
	anyOf: [{ type: 'string', enum: [...values] }, { type: 'null' }]
});

/** Aktionen aus dem Befehlsregister (Seitenwechsel laufen über navigate) */
const ACTIONS: readonly CommandDef[] = (COMMANDS as readonly CommandDef[]).filter((c) => !c.page);
const ACTION_IDS = ACTIONS.map((c) => c.id);

/** JSON-Schema der Antwort (strukturierte Ausgabe) */
export const AI_SCHEMA = {
	type: 'object',
	additionalProperties: false,
	required: [
		'intent',
		'speaker',
		'member',
		'day',
		'page',
		'meal_slot',
		'waste_type',
		'countdown',
		'countdown_ref',
		'chore_ids',
		'items',
		'list_id',
		'turn_id',
		'topic',
		'command_id',
		'command_args'
	],
	properties: {
		intent: { type: 'string', enum: [...AI_KINDS] },
		speaker: { type: ['string', 'null'] },
		member: { type: ['string', 'null'] },
		day: { type: ['integer', 'null'] },
		page: nullable(Object.keys(KIOSK_PAGES)),
		meal_slot: nullable(['lunch', 'dinner']),
		waste_type: nullable(WASTE),
		countdown: nullable(['birthday', 'special', 'holiday', 'next']),
		countdown_ref: { type: ['string', 'null'] },
		chore_ids: { type: 'array', items: { type: 'string' } },
		items: { type: 'array', items: { type: 'string' } },
		list_id: { type: ['string', 'null'] },
		turn_id: { type: ['string', 'null'] },
		topic: { type: ['string', 'null'] },
		command_id: nullable(ACTION_IDS),
		command_args: {
			type: 'array',
			items: {
				type: 'object',
				additionalProperties: false,
				required: ['name', 'value'],
				properties: {
					name: { type: 'string', enum: ['text', 'day', 'time', 'member', 'number'] },
					value: { type: 'string' }
				}
			}
		}
	}
} as const;

export const AI_SYSTEM = `Du bist das Sprachverständnis eines Familien-Tablets in der Küche einer deutschen Familie.
Kinder und Eltern sprechen frei und umgangssprachlich mit dem Tablet. Du bekommst den erkannten Satz
(automatische Spracherkennung, kann Hörfehler enthalten), den bisherigen Gesprächsverlauf und Daten der
Familie. Bestimme genau eine Absicht. Du antwortest nicht selbst: die App führt die Absicht aus und
formuliert die Antwort aus ihren eigenen Daten.

Absichten (intent):
- help: Was kann das Tablet? Wie funktioniert es?
- cancel: abbrechen, nichts, vergiss es. thanks: Dank. repeat: Antwort wiederholen („wie bitte?“).
- navigate: eine Seite zeigen (page). Nur wenn ausdrücklich etwas angezeigt/geöffnet werden soll.
- time: Uhrzeit. date: Datum/Wochentag.
- weather: Wetter, Temperatur, was anziehen, Jacke/Schirm nötig (day).
- meal: was es zu essen gibt (day, meal_slot lunch = mittags, dinner = abends, sonst null).
- mealplan: Vorschläge, was man kochen könnte („Was sollen wir diese Woche kochen?“, „Hast du eine Idee fürs Abendessen?“); day nur bei einem bestimmten Tag, für die Woche 0.
- agenda: Termine, was ansteht, was die Familie vorhat (day).
- waste: wann welcher Müll abgeholt wird bzw. rausgestellt werden muss (waste_type oder null = alle).
- countdown: wie lange noch bis … / wie oft noch schlafen. countdown: birthday (member = wessen
  Geburtstag; null = der eigene), special (countdown_ref = key eines Countdowns der Familie),
  holiday (countdown_ref = Name des Feiertags aus der Liste), next (was als Nächstes kommt).
- points: Punktestand (member = wessen, null = eigener oder alle).
- turn: wer dran ist / wer darf (vorne sitzen, Geschichte aussuchen …) – turn_id = passende
  Reihenfolge aus „wer_ist_dran“, null = alle bzw. unklar.
- jar: wie voll das Familien-Glas ist, wie viele Punkte noch fehlen.
- chores.list: welche Aufgaben noch offen sind (member = für wen, null = eigene oder alle).
- chores.done: jemand hat eine Aufgabe erledigt (chore_ids = passende Aufgaben von heute).
- shopping.add: etwas soll auf die Einkaufsliste, fehlt, ist alle oder muss gekauft werden
  (items, list_id = Liste oder null für die erste).
- shopping.read: was auf der Liste steht, was eingekauft werden muss (list_id).
- ask: jede andere Frage – Wissens- und Neugierfragen („Warum ist der Himmel blau?“) und Fragen zu
  Familiendaten, die keine Absicht oben abdeckt („Haben wir noch Mehl?“, „Wer holt Ben ab?“, „Wann
  hatte Ben zuletzt Fiebersaft?“, „Ist morgen Schule?“, „Darf Lina fernsehen?“). Die App beantwortet
  sie mit dem, was sie über die Familie weiß.
- joke: einen Witz hören wollen. story: eine (Gute-Nacht-)Geschichte hören wollen (topic = Thema,
  wenn genannt, z. B. „ein Drache, der nicht fliegen kann“; sonst null).
- command: eine Aktion aus dieser Liste, wenn keine Absicht oben passt (command_id; command_args =
  die Angaben als name/value: text = Inhalt ohne Füllwörter, day = Datum JJJJ-MM-TT, time = HH:MM,
  member = Mitglieds-ID, number = Zahl; nur Angaben, die gesagt wurden):
${ACTIONS.map((c) => `  - ${c.id}: ${c.label}${c.parentOnly ? ' (nur Eltern)' : ''} – „${c.example}“`).join('\n')}
- unknown: nichts davon, unverständlich, Hintergrundgespräch oder Fernseher.

Regeln:
- Nachfragen wie „und morgen?“, „und für Paul?“ oder „und Brot“ beziehen sich auf den Verlauf:
  dieselbe Absicht wie zuletzt mit dem neuen Detail.
- Verwende nur IDs, keys und Namen, die in den Daten stehen. speaker und member sind Mitglieds-IDs.
- speaker: wer spricht – nur wenn die Person sich nennt („ich bin Emma“) oder es aus dem Verlauf klar ist.
  Bei chores.done nur, wenn der Name in diesem Satz fällt (sonst null – die App fragt dann nach).
- member: um wen es geht, wenn das nicht die sprechende Person ist („Wann hat Paul Geburtstag?“).
- day: 0 = heute, 1 = morgen, 2 = übermorgen, sonst Tage bis zum genannten Wochentag; null = nicht genannt.
  „am Wochenende“ = nächster Samstag.
- items: jeder Artikel einzeln, so wie gesagt, mit Menge („2 Gurken“, „500 g Hack“), ohne Füllwörter.
- Lege Hörfehler bei Namen und Aufgaben großzügig aus.
- Im Zweifel unknown statt einer falschen Aktion – besonders bei shopping.add und chores.done.
- Felder, die zur Absicht nicht passen, sind null bzw. leere Listen.`;

const WEEKDAY = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];

/** Der veränderliche Teil der Anfrage: Daten der Familie, Verlauf und der Satz */
export function aiPrompt(
	ctx: VoiceContext,
	transcript: string,
	turns: VoiceTurn[],
	extra: { weekday: number; time: string; roles?: Record<string, string> }
): string {
	const data = {
		heute: `${WEEKDAY[extra.weekday - 1]}, ${ctx.today}, ${extra.time} Uhr`,
		mitglieder: ctx.members.map((m) => ({
			id: m.id,
			name: m.name,
			...(extra.roles?.[m.id]
				? { rolle: extra.roles[m.id] === 'child' ? 'Kind' : 'Elternteil' }
				: {})
		})),
		aufgaben_heute: ctx.chores.map((c) => ({ id: c.id, titel: c.title })),
		einkaufslisten: ctx.lists.map((l) => ({ id: l.id, name: l.name })),
		countdowns: ctx.specials.map((s) => ({ key: s.key, titel: s.title })),
		wer_ist_dran: (ctx.turns ?? []).map((t) => ({ id: t.id, titel: t.title })),
		feiertage: HOLIDAYS.map((h) => h.title)
	};
	const history = turns.map((t) => `Person: ${t.user}\nTablet: ${t.assistant}`).join('\n');
	return [
		`Daten der Familie:\n${JSON.stringify(data)}`,
		history ? `Bisheriges Gespräch (älteste zuerst):\n${history}` : 'Bisheriges Gespräch: keins',
		`Erkannter Satz: ${JSON.stringify(transcript)}`
	].join('\n\n');
}

export type AiUnderstanding = {
	intent: VoiceIntent;
	speakerId: string | null;
	mentionedIds: string[];
};

const MAX_DAY = 13;

function str(value: unknown): string | null {
	return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function dayOf(value: unknown): number {
	return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MAX_DAY
		? value
		: 0;
}

/**
 * Prüft Claudes Antwort streng gegen die Daten der Familie und macht daraus eine Absicht.
 * Unbekannte IDs und Werte fallen weg; was dann nicht mehr reicht, wird „unknown“.
 */
export function toUnderstanding(raw: unknown, ctx: VoiceContext): AiUnderstanding | null {
	if (!raw || typeof raw !== 'object') return null;
	const r = raw as Record<string, unknown>;
	const kind = r.intent as AiKind;
	if (!AI_KINDS.includes(kind)) return null;

	const memberIds = new Set(ctx.members.map((m) => m.id));
	const member = (value: unknown) => {
		const id = str(value);
		return id && memberIds.has(id) ? id : null;
	};
	const speakerId = member(r.speaker);
	const subject = member(r.member);
	const mentionedIds = [...new Set([subject, speakerId].filter((x): x is string => !!x))];
	const listId = (() => {
		const id = str(r.list_id);
		return id && ctx.lists.some((l) => l.id === id) ? id : null;
	})();
	const done = (intent: VoiceIntent, speaker = speakerId): AiUnderstanding => ({
		intent,
		speakerId: speaker,
		mentionedIds
	});

	switch (kind) {
		case 'command': {
			const id = str(r.command_id);
			if (!id || !ACTION_IDS.includes(id)) return done({ kind: 'unknown' });
			const args = (Array.isArray(r.command_args) ? r.command_args : [])
				.map((x) => x as { name?: unknown; value?: unknown })
				.filter(
					(x): x is { name: string; value: string } =>
						typeof x.name === 'string' && typeof x.value === 'string'
				)
				.slice(0, 6);
			return done({ kind: 'command', id, args });
		}
		case 'navigate': {
			const page = str(r.page);
			return page && page in KIOSK_PAGES
				? done({ kind: 'navigate', page: page as KioskPage })
				: done({ kind: 'unknown' });
		}
		case 'weather':
		case 'agenda':
			return done({ kind, day: dayOf(r.day) });
		case 'meal': {
			const slot = r.meal_slot === 'lunch' || r.meal_slot === 'dinner' ? r.meal_slot : null;
			return done({ kind: 'meal', day: dayOf(r.day), slot });
		}
		case 'mealplan':
			return done({ kind: 'mealplan', day: dayOf(r.day) > 0 ? dayOf(r.day) : null });
		case 'waste': {
			const type = WASTE.find((w) => w === r.waste_type) ?? null;
			return done({ kind: 'waste', type });
		}
		case 'countdown': {
			const ref = str(r.countdown_ref);
			if (r.countdown === 'birthday')
				return done({ kind: 'countdown', target: { kind: 'birthday', memberId: subject } });
			if (r.countdown === 'special' && ref && ctx.specials.some((s) => s.key === ref))
				return done({ kind: 'countdown', target: { kind: 'special', key: ref } });
			const holiday = ref
				? HOLIDAYS.find((h) => h.title.toLowerCase() === ref.toLowerCase())
				: null;
			if (holiday)
				return done({ kind: 'countdown', target: { kind: 'holiday', title: holiday.title } });
			return done({ kind: 'countdown', target: { kind: 'next' } });
		}
		case 'points':
		case 'chores.list':
			// „Wie viele Punkte hat Paul?“ → die Antwort gilt Paul
			return done({ kind }, subject ?? speakerId);
		case 'chores.done': {
			const ids = Array.isArray(r.chore_ids) ? r.chore_ids : [];
			const valid = [...new Set(ids.filter((id): id is string => typeof id === 'string'))]
				.filter((id) => ctx.chores.some((c) => c.id === id))
				.slice(0, 3);
			return done({ kind: 'chores.done', choreIds: valid }, speakerId ?? subject);
		}
		case 'shopping.add': {
			const items = (Array.isArray(r.items) ? r.items : [])
				.map((x) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, 80) : ''))
				.filter(Boolean)
				.slice(0, 5);
			return items.length
				? done({ kind: 'shopping.add', items, listId })
				: done({ kind: 'unknown' });
		}
		case 'shopping.read':
			return done({ kind: 'shopping.read', listId });
		case 'ask':
			// Die Frage ist der Satz selbst – den setzt handleTranscript ein
			return done({ kind: 'ask', question: '' });
		case 'story': {
			const topic = str(r.topic)?.replace(/\s+/g, ' ').trim().slice(0, 80) || null;
			return done({ kind: 'story', topic });
		}
		case 'turn': {
			const id = str(r.turn_id);
			return done({
				kind: 'turn',
				turnId: id && (ctx.turns ?? []).some((t) => t.id === id) ? id : null
			});
		}
		default:
			return done({ kind });
	}
}
