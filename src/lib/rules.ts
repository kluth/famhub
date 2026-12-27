/** Familien-Regelbuch (P19): Themen, Zustimmung der Eltern, Widersprüche, Strichliste */
import { fold } from './voice/text.js';

export const RULE_TOPICS = [
	{
		key: 'suesses',
		label: 'Süßes',
		words: [
			'suesses',
			'suessigkeiten',
			'suess',
			'eis',
			'schokolade',
			'naschen',
			'gummibaerchen',
			'chips',
			'kuchen'
		]
	},
	{
		key: 'medien',
		label: 'Medien',
		words: [
			'medien',
			'fernsehen',
			'fernseher',
			'tv',
			'serie',
			'serien',
			'film',
			'tablet',
			'handy',
			'zocken',
			'konsole',
			'bildschirmzeit',
			'youtube',
			'computer'
		]
	},
	{
		key: 'bettzeit',
		label: 'Bettzeit',
		words: ['bett', 'bettzeit', 'schlafen', 'schlafenszeit', 'insbett', 'aufbleiben', 'nachtruhe']
	},
	{
		key: 'unterwegs',
		label: 'Allein unterwegs',
		words: [
			'bus',
			'rad',
			'fahrrad',
			'allein',
			'alleine',
			'draussen',
			'spielplatz',
			'roller',
			'schulweg'
		]
	},
	{
		key: 'gaeste',
		label: 'Gäste',
		words: [
			'gaeste',
			'gast',
			'besuch',
			'freunde',
			'freund',
			'freundin',
			'uebernachten',
			'uebernachtung'
		]
	},
	{ key: 'sonstiges', label: 'Sonstiges', words: [] as string[] }
] as const;

export type RuleTopic = (typeof RULE_TOPICS)[number]['key'];

export function isRuleTopic(value: unknown): value is RuleTopic {
	return RULE_TOPICS.some((t) => t.key === value);
}

export function topicLabel(key: string): string {
	return RULE_TOPICS.find((t) => t.key === key)?.label ?? key;
}

/** Thema aus freiem Text („Süßes nur nach dem Mittagessen“ → suesses) */
export function guessTopic(text: string): RuleTopic | null {
	const words = text.split(/\s+/).map(fold);
	for (const t of RULE_TOPICS) {
		if (t.words.some((w) => words.some((x) => x === w || (w.length >= 5 && x.startsWith(w)))))
			return t.key;
	}
	return null;
}

export type RuleLike = {
	id: string;
	topic: string;
	memberIds: string[];
	authorId: string | null;
	status: string;
	waitingFor: string | null;
};

/** Regeln eines anderen Elternteils zum selben Thema und für dieselben Kinder */
export function conflicting<T extends RuleLike>(
	rule: Pick<RuleLike, 'topic' | 'memberIds' | 'authorId'>,
	existing: T[]
): T[] {
	const overlaps = (a: string[], b: string[]) =>
		a.length === 0 || b.length === 0 || a.some((id) => b.includes(id));
	return existing.filter(
		(r) =>
			r.status === 'active' &&
			r.topic === rule.topic &&
			r.authorId !== null &&
			r.authorId !== rule.authorId &&
			overlaps(r.memberIds, rule.memberIds)
	);
}

/**
 * Wie startet eine neue Regel? Eltern in der App: sofort, außer sie widerspricht einer Regel
 * des anderen Elternteils – dann wartet sie auf dessen Daumen. Kinder und Stimme: Vorschlag.
 */
export function initialStatus(opts: {
	byParent: boolean;
	byVoice: boolean;
	authorId: string;
	parentIds: string[];
	conflicts: RuleLike[];
}): { status: 'active' | 'proposed'; waitingFor: string | null } {
	if (!opts.byParent) return { status: 'proposed', waitingFor: null };
	const others = opts.parentIds.filter((id) => id !== opts.authorId);
	if (opts.conflicts.length) {
		return { status: 'proposed', waitingFor: opts.conflicts[0].authorId };
	}
	if (opts.byVoice) {
		// Per Stimme kann die Erkennung irren: der andere Elternteil (oder man selbst) bestätigt
		return { status: 'proposed', waitingFor: others[0] ?? opts.authorId };
	}
	return { status: 'active', waitingFor: null };
}

/** Darf diese Person den Daumen heben? */
export function canApprove(
	rule: Pick<RuleLike, 'status' | 'waitingFor' | 'authorId'>,
	member: { id: string; role: string }
): boolean {
	if (rule.status !== 'proposed' || member.role !== 'parent') return false;
	if (rule.waitingFor) return rule.waitingFor === member.id;
	return true;
}

/** Fällige Wiedervorlagen */
export function dueForReview<T extends { status: string; reviewOn: string | null }>(
	rules: T[],
	today: string
): T[] {
	return rules.filter((r) => r.status === 'active' && !!r.reviewOn && r.reviewOn <= today);
}

/** Montag der Woche (für die Strichliste) */
export function weekStart(day: string): string {
	const d = new Date(`${day}T12:00:00Z`);
	const back = (d.getUTCDay() + 6) % 7;
	d.setUTCDate(d.getUTCDate() - back);
	return d.toISOString().slice(0, 10);
}

/** „Eis“ aus „ein Eis“, „einen Lolli gegessen“ */
export function tallyLabel(words: string): string | null {
	const cleaned = words
		.replace(/^(ein|eine|einen|einem|noch|schon|heute|zwei|drei)\s+/i, '')
		.replace(/^(ein|eine|einen)\s+/i, '')
		.replace(/\s+(gegessen|gehabt|bekommen|geschaut|geguckt|gespielt|getrunken)$/i, '')
		.trim();
	if (!cleaned || cleaned.length > 40) return null;
	return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}
