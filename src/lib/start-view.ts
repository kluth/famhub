/**
 * Startseite je Person: Wer sich am Tablet anmeldet, sieht nur, was ihn betrifft und was er
 * versteht. Kleine Kinder brauchen keine Mülltonne, keine Pakete und keine Termine der Eltern.
 * Eltern stellen das je Person ein (Vorlagen oder einzeln); ohne Einstellung gilt eine Vorlage
 * nach Rolle und Alter. Ist niemand angemeldet, zeigt das Tablet die Familienansicht.
 */
import type { FocusInput, FocusItem } from './focus.js';

export const START_TOPICS = [
	{ key: 'weather', label: 'Wetter', icon: '☀️' },
	{
		key: 'events',
		label: 'Eigene Termine',
		icon: '🗓️',
		hint: 'bei denen die Person eingetragen ist'
	},
	{ key: 'familyEvents', label: 'Alle Termine der Familie', icon: '👨‍👩‍👧' },
	{ key: 'chores', label: 'Aufgaben', icon: '✅' },
	{ key: 'pickup', label: 'Bringen & Abholen', icon: '🏠' },
	{ key: 'meal', label: 'Essen', icon: '🍝' },
	{ key: 'special', label: 'Geburtstage & Countdowns', icon: '🎂' },
	{ key: 'jar', label: 'Familien-Glas', icon: '🫙' },
	{ key: 'turns', label: 'Wer ist dran?', icon: '🙋' },
	{ key: 'school', label: 'Stundenplan', icon: '🎒' },
	{ key: 'departures', label: 'Abfahrten', icon: '🚌' },
	{
		key: 'health',
		label: 'Medizin, Pollen & UV',
		icon: '💊',
		hint: 'eigene Medikamente, eigene Pollen, Sonnencreme'
	},
	{ key: 'checkups', label: 'Vorsorge & Impfungen', icon: '🩺' },
	{
		key: 'family',
		label: 'Sprachnachrichten, Abstimmungen & Ausflüge',
		icon: '🎙️'
	},
	{ key: 'memories', label: 'Heute vor einem Jahr', icon: '📸' },
	{ key: 'waste', label: 'Müllabfuhr', icon: '🗑️' },
	{
		key: 'household',
		label: 'Einkauf & Pakete',
		icon: '📦',
		hint: 'Picnic-Lieferung, Vorrat, Pakete'
	},
	{ key: 'board', label: 'Pinnwand', icon: '📌' },
	{
		key: 'details',
		label: 'Uhrzeiten und Erklärungen',
		icon: '🕒',
		hint: 'aus: nur Bild und Stichwort, für Kinder, die noch nicht lesen'
	}
] as const;

export type StartTopic = (typeof START_TOPICS)[number]['key'];

const ALL = START_TOPICS.map((t) => t.key);

export const START_PRESETS = {
	small: {
		label: 'Kleines Kind',
		hint: 'Eigene Aufgaben, wer abholt, Essen, Geburtstage – in Bildern',
		topics: [
			'weather',
			'events',
			'chores',
			'pickup',
			'meal',
			'special',
			'jar',
			'turns',
			'health',
			'family',
			'memories',
			'board'
		]
	},
	school: {
		label: 'Schulkind',
		hint: 'Dazu Stundenplan, Abfahrten, Uhrzeiten',
		topics: [
			'weather',
			'events',
			'chores',
			'pickup',
			'meal',
			'special',
			'jar',
			'turns',
			'school',
			'departures',
			'health',
			'family',
			'memories',
			'board',
			'details'
		]
	},
	teen: {
		label: 'Ab 10',
		hint: 'Eigene Termine, Abmachungen, Schule und Wege – ohne Familien-Glas',
		topics: [
			'weather',
			'events',
			'chores',
			'pickup',
			'meal',
			'special',
			'turns',
			'school',
			'departures',
			'health',
			'family',
			'board',
			'details'
		]
	},
	all: { label: 'Alles', hint: 'Wie die Familienansicht', topics: ALL }
} satisfies Record<string, { label: string; hint: string; topics: StartTopic[] }>;

export type StartPreset = keyof typeof START_PRESETS;

/** Ab diesem Alter gilt ohne Einstellung „Ab 10“ (P18) */
export const TEEN_MIN_AGE = 10;

/** Bis zu diesem Alter gilt ohne Einstellung „Kleines Kind“ */
export const SMALL_CHILD_MAX_AGE = 5;

export function isStartTopic(v: string): v is StartTopic {
	return (ALL as readonly string[]).includes(v);
}

/** Alter in ganzen Jahren am Tag `today` (null ohne Geburtstag) */
export function ageOn(birthday: string | null, today: string): number | null {
	if (!birthday || !/^\d{4}-\d{2}-\d{2}$/.test(birthday)) return null;
	const age = Number(today.slice(0, 4)) - Number(birthday.slice(0, 4));
	return today.slice(5) < birthday.slice(5) ? age - 1 : age;
}

/** Vorlage, wenn nichts eingestellt ist: Eltern alles, Kinder nach Alter */
export function defaultPreset(
	member: { role: string; birthday: string | null },
	today: string
): StartPreset {
	if (member.role === 'parent') return 'all';
	const age = ageOn(member.birthday, today);
	if (age !== null && age >= TEEN_MIN_AGE) return 'teen';
	return age !== null && age <= SMALL_CHILD_MAX_AGE ? 'small' : 'school';
}

/** Welche Vorlage passt genau zu dieser Auswahl? (null: eigene Auswahl) */
export function presetOf(topics: readonly string[]): StartPreset | null {
	const set = new Set(topics);
	for (const [key, p] of Object.entries(START_PRESETS) as [StartPreset, { topics: string[] }][]) {
		if (p.topics.length === set.size && p.topics.every((t) => set.has(t))) return key;
	}
	return null;
}

export type StartView = {
	/** null: niemand angemeldet – Familienansicht */
	memberId: string | null;
	/** Nur Eigenes (Kinder) oder alles der Familie (Eltern, Familienansicht) */
	scope: 'family' | 'mine';
	topics: Set<StartTopic>;
};

export type StartMember = {
	id: string;
	role: string;
	birthday: string | null;
	startTopics: string[] | null;
};

/** Die Startseite für die angemeldete Person (oder die Familienansicht) */
export function startView(member: StartMember | null, today: string): StartView {
	if (!member) return { memberId: null, scope: 'family', topics: new Set(ALL) };
	const chosen = member.startTopics?.filter(isStartTopic);
	return {
		memberId: member.id,
		scope: member.role === 'parent' ? 'family' : 'mine',
		topics: new Set(chosen ?? START_PRESETS[defaultPreset(member, today)].topics)
	};
}

type EventLike = FocusInput['events'][number];

/** Betrifft der Termin diese Person? */
export function eventIsFor(e: EventLike, memberId: string): boolean {
	return e.memberIds.length ? e.memberIds.includes(memberId) : e.calendarMemberId === memberId;
}

/** Termine, die die Person sieht */
export function visibleEvents<E extends EventLike>(events: E[], view: StartView): E[] {
	if (view.topics.has('familyEvents') || !view.memberId) return events;
	if (!view.topics.has('events')) return [];
	return events.filter((e) => eventIsFor(e, view.memberId!));
}

/** Eingaben der Startseite auf die Person zuschneiden */
export function personalize(input: FocusInput, view: StartView): FocusInput {
	const t = view.topics;
	const me = view.memberId;
	const mine = view.scope === 'mine' && !!me;
	return {
		...input,
		viewerId: me,
		events: visibleEvents(input.events, view),
		waste: t.has('waste') ? input.waste : null,
		pickups: t.has('pickup')
			? input.pickups.filter((p) => !mine || p.memberId === me || p.escortId === me)
			: [],
		meal: t.has('meal') ? input.meal : null,
		special: t.has('special') ? input.special : [],
		chores: t.has('chores')
			? mine
				? {
						total: input.chores.total,
						open: input.chores.open.filter((o) => o.memberId === me || o.memberId === null)
					}
				: input.chores
			: { total: 0, open: [] },
		jar: t.has('jar') ? input.jar : null,
		delivery: t.has('household') ? input.delivery : null,
		pantry: t.has('household') ? input.pantry : null,
		parcels: t.has('household') ? input.parcels : null,
		school: t.has('school') ? (input.school ?? []).filter((s) => !mine || s.memberId === me) : [],
		departures: t.has('departures')
			? (input.departures ?? []).filter(
					(d) => !mine || !d.memberIds.length || d.memberIds.includes(me)
				)
			: [],
		doses: t.has('health') ? (input.doses ?? []).filter((d) => !mine || d.memberId === me) : [],
		uv: t.has('health') ? input.uv : null,
		pollen:
			t.has('health') && input.pollen
				? {
						...input.pollen,
						people: input.pollen.people.filter((p) => !mine || p.id === me)
					}
				: null,
		checkups: t.has('checkups')
			? (input.checkups ?? []).filter((c) => !mine || c.memberId === me)
			: [],
		vaccines: t.has('checkups')
			? (input.vaccines ?? []).filter((v) => !mine || v.memberId === me)
			: [],
		polls: t.has('family')
			? (input.polls ?? []).filter((p) => !mine || p.missing.includes(me))
			: [],
		voice: t.has('family') ? input.voice : null,
		outing: t.has('family') ? input.outing : null,
		memory: t.has('memories') ? input.memory : null
	};
}

/** Ohne „Uhrzeiten und Erklärungen“: nur Bild, Stichwort und Titel */
export function simplify(item: FocusItem, view: StartView): FocusItem {
	return view.topics.has('details') ? item : { ...item, detail: null };
}

/** „Wer ist dran?“: Kinder sehen nur Reihenfolgen, in denen sie mitmachen */
export function visibleTurns<T extends { memberIds: string[] }>(turns: T[], view: StartView): T[] {
	if (!view.topics.has('turns')) return [];
	if (view.scope !== 'mine' || !view.memberId) return turns;
	return turns.filter((t) => t.memberIds.includes(view.memberId!));
}

/** Formular: angekreuzte Bereiche, unbekannte fallen weg */
export function parseStartTopics(values: string[]): StartTopic[] {
	return [...new Set(values.filter(isStartTopic))];
}
