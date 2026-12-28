/**
 * Gewohnheits-Garten: Eine Routine wächst mit jedem geschafften Tag. Klappt sie etwa sechs
 * Wochen lang, blüht sie – ab dann ist sie Gewohnheit und gibt keine Punkte mehr.
 */
import { addDays, occursOn, type Recurrence } from '#lib/chores/schedule.js';

export const BLOOM_WEEKS = 6;
/** So viel der Termine in sechs Wochen müssen klappen (Krankheit, Ausflug …) */
export const BLOOM_SHARE = 0.85;
/** Weiter zurück schaut der Garten nicht */
export const MAX_HISTORY_DAYS = 400;

export const FLOWERS = ['🌻', '🌷', '🌹', '🌺', '🌼', '🪻', '🌸'];

export type Stage = 'seed' | 'sprout' | 'leaves' | 'bud' | 'bloom';
export const STAGE_ICONS: Record<Exclude<Stage, 'bloom'>, string> = {
	seed: '🌰',
	sprout: '🌱',
	leaves: '🌿',
	bud: '🪴'
};
export const STAGE_LABELS: Record<Stage, string> = {
	seed: 'frisch gesät',
	sprout: 'keimt',
	leaves: 'wächst',
	bud: 'hat eine Knospe',
	bloom: 'blüht'
};

type HabitRule = { recurrence: Recurrence; weekdays: number[] };

/** Ist diese Aufgabe als Gewohnheit möglich? Nur wiederkehrend und für jeden einzeln. */
export function canBeHabit(rule: HabitRule & { assignment: string }): boolean {
	// Gewohnheiten brauchen einen engen Takt – „alle 14 Tage“ oder „jährlich“ wächst nicht
	return ['daily', 'weekdays', 'weekly'].includes(rule.recurrence) && rule.assignment === 'each';
}

/** Wie viele geschaffte Termine braucht es zum Blühen? */
export function bloomTarget(rule: HabitRule): number {
	const perWeek =
		rule.recurrence === 'daily' ? 7 : rule.recurrence === 'weekdays' ? rule.weekdays.length : 1;
	return Math.max(3, Math.ceil(perWeek * BLOOM_WEEKS * BLOOM_SHARE));
}

export type Growth = {
	growth: number;
	target: number;
	stage: Stage;
	/** Heute dran und noch nicht geschafft */
	thirsty: boolean;
	/** In Folge geschaffte Termine bis heute */
	streak: number;
};

/**
 * Jeder geschaffte Termin lässt die Pflanze wachsen, ein verpasster (vergangener) Termin
 * kostet einen Schritt. Heute zählt erst, wenn es geschafft ist. An Tagen in `paused`
 * (krank, verreist) ruht die Pflanze: nichts wächst, nichts welkt.
 */
export function growth(
	rule: HabitRule,
	since: string,
	today: string,
	done: Set<string>,
	paused: ReadonlySet<string> = new Set()
): Growth {
	const target = bloomTarget(rule);
	const start =
		since > addDays(today, -MAX_HISTORY_DAYS) ? since : addDays(today, -MAX_HISTORY_DAYS);
	let value = 0;
	let streak = 0;
	let thirsty = false;
	for (let day = start; day <= today; day = addDays(day, 1)) {
		if (!occursOn(rule, day)) continue;
		if (paused.has(day) && !done.has(day)) continue;
		if (done.has(day)) {
			value = Math.min(target, value + 1);
			streak++;
		} else if (day < today) {
			value = Math.max(0, value - 1);
			streak = 0;
		} else {
			thirsty = true;
		}
	}
	return { growth: value, target, stage: stageOf(value, target), thirsty, streak };
}

export function stageOf(value: number, target: number): Stage {
	if (value >= target) return 'bloom';
	if (value <= 0) return 'seed';
	const share = value / target;
	if (share < 1 / 3) return 'sprout';
	if (share < 2 / 3) return 'leaves';
	return 'bud';
}

/** Immer dieselbe Blume für dieselbe Gewohnheit */
export function flowerFor(id: string): string {
	let hash = 0;
	for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
	return FLOWERS[hash % FLOWERS.length];
}

export function plantIcon(stage: Stage, id: string): string {
	return stage === 'bloom' ? flowerFor(id) : STAGE_ICONS[stage];
}

export function bloomNotice(name: string, title: string, flower: string) {
	return {
		title: `${flower} ${name}s „${title}“ blüht!`,
		body: `${BLOOM_WEEKS} Wochen geschafft – das ist jetzt Gewohnheit. Ab sofort ohne Punkte.`
	};
}
