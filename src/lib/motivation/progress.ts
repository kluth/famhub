/**
 * Fortschritt der Kinder (P12): Zwischen-Abzeichen, Serien mit Joker, Motivationstrend und das
 * Vorschlags-Postfach. Reine Logik.
 */

export type Badge = { key: string; icon: string; label: string };

/** Abzeichen für gesammelte Punkte (verdient, nicht der Kontostand) */
export const POINT_BADGES: (Badge & { points: number })[] = [
	{ key: 'p25', points: 25, icon: '🌱', label: '25 Sterne gesammelt' },
	{ key: 'p50', points: 50, icon: '⭐', label: '50 Sterne gesammelt' },
	{ key: 'p100', points: 100, icon: '🌟', label: '100 Sterne gesammelt' },
	{ key: 'p250', points: 250, icon: '🏅', label: '250 Sterne gesammelt' },
	{ key: 'p500', points: 500, icon: '🏆', label: '500 Sterne gesammelt' },
	{ key: 'p1000', points: 1000, icon: '👑', label: '1000 Sterne gesammelt' }
];

/** Abzeichen für Serien: so viele Tage am Stück alles geschafft */
export const STREAK_BADGES: (Badge & { days: number })[] = [
	{ key: 's3', days: 3, icon: '🔥', label: '3 Tage am Stück' },
	{ key: 's7', days: 7, icon: '🔥', label: 'Eine Woche am Stück' },
	{ key: 's14', days: 14, icon: '💪', label: 'Zwei Wochen am Stück' },
	{ key: 's30', days: 30, icon: '🚀', label: 'Einen Monat am Stück' },
	{ key: 's100', days: 100, icon: '💎', label: '100 Tage am Stück' }
];

export function badgeByKey(key: string): Badge | null {
	return [...POINT_BADGES, ...STREAK_BADGES].find((b) => b.key === key) ?? null;
}

/** Welche Abzeichen sind mit diesem Stand erreicht? */
export function reachedBadges(earned: number, streak: number): string[] {
	return [
		...POINT_BADGES.filter((b) => earned >= b.points).map((b) => b.key),
		...STREAK_BADGES.filter((b) => streak >= b.days).map((b) => b.key)
	];
}

/** Das nächste Punkte-Abzeichen und wie viel noch fehlt */
export function nextBadge(earned: number) {
	const next = POINT_BADGES.find((b) => earned < b.points);
	return next ? { ...next, left: next.points - earned } : null;
}

/** Tag in der Serie: alles geschafft, etwas verpasst, oder nichts zu tun (zählt nicht) */
export type DayStatus = 'done' | 'missed' | 'free';

/** Je so viele Tage am Stück gibt es einen Joker, höchstens MAX_JOKERS auf Vorrat */
export const JOKER_EVERY = 7;
export const MAX_JOKERS = 2;

/**
 * Serie mit Joker, ältester Tag zuerst. Ein verpasster Tag kostet einen Joker (die Serie hält,
 * wächst aber nicht), ohne Joker beginnt sie von vorn. Heute zählt erst, wenn es geschafft ist –
 * „missed“ für heute wird wie „free“ behandelt.
 */
export function streakWithJokers(days: DayStatus[]) {
	let streak = 0;
	let jokers = 0;
	let sinceJoker = 0;
	const used: number[] = [];
	days.forEach((status, i) => {
		const isToday = i === days.length - 1;
		if (status === 'done') {
			streak++;
			sinceJoker++;
			if (sinceJoker >= JOKER_EVERY) {
				sinceJoker = 0;
				jokers = Math.min(jokers + 1, MAX_JOKERS);
			}
		} else if (status === 'missed' && !isToday) {
			if (jokers > 0 && streak > 0) {
				jokers--;
				used.push(i);
			} else {
				streak = 0;
				sinceJoker = 0;
			}
		}
	});
	return { streak, jokers, used };
}

/**
 * Motivationstrend: diese Woche gegen den Schnitt der Wochen davor. Erst ab einer gewissen
 * Grundmenge, sonst ist jede Schwankung „dramatisch“.
 */
export function motivationTrend(thisWeek: number, previousWeeks: number[]) {
	const weeks = previousWeeks.filter((n) => n >= 0);
	if (weeks.length === 0) return null;
	const average = weeks.reduce((a, b) => a + b, 0) / weeks.length;
	if (average < 3) return null;
	const change = Math.round(((thisWeek - average) / average) * 100);
	const direction: 'up' | 'down' | 'same' = change >= 30 ? 'up' : change <= -40 ? 'down' : 'same';
	return { average: Math.round(average * 10) / 10, change, direction };
}

export function trendText(
	name: string,
	thisWeek: number,
	trend: ReturnType<typeof motivationTrend>
) {
	if (!trend) return null;
	const avg = String(Math.round(trend.average));
	if (trend.direction === 'down') {
		return `${name} hat diese Woche deutlich weniger geschafft (${thisWeek} statt sonst etwa ${avg}). Vielleicht einmal nachfragen?`;
	}
	if (trend.direction === 'up') {
		return `${name} hat diese Woche richtig viel geschafft (${thisWeek} statt sonst etwa ${avg}) – ein Lob wirkt Wunder.`;
	}
	return null;
}

// ---------------------------------------------------------------------------
// Vorschlags-Postfach

export type ProposalKind = 'chore' | 'habit' | 'reward' | 'poll' | 'points' | 'other';

export const PROPOSAL_KINDS: { key: ProposalKind; icon: string; label: string; hint: string }[] = [
	{ key: 'chore', icon: '🧹', label: 'Aufgabe', hint: 'Etwas, das ich erledigen möchte' },
	{ key: 'habit', icon: '🌱', label: 'Gewohnheit', hint: 'Etwas, das ich jeden Tag machen will' },
	{ key: 'reward', icon: '🎁', label: 'Belohnung', hint: 'Wofür ich Sterne sammeln möchte' },
	{ key: 'poll', icon: '🗳️', label: 'Abstimmung', hint: 'Die ganze Familie soll entscheiden' },
	{ key: 'points', icon: '⭐', label: 'Punkte', hint: 'Ich habe etwas Extra gemacht' },
	{ key: 'other', icon: '💡', label: 'Idee', hint: 'Alles andere' }
];

export function isProposalKind(value: unknown): value is ProposalKind {
	return PROPOSAL_KINDS.some((k) => k.key === value);
}

export const PROPOSAL_TITLE_MAX = 60;
export const PROPOSAL_DETAIL_MAX = 300;
export const MAX_OPEN_PROPOSALS = 10;

/** Antwortmöglichkeiten einer Abstimmung: eine je Zeile oder mit „oder“ getrennt */
export function pollOptions(detail: string | null, title: string): string[] {
	const source = detail?.trim() || title.replace(/^.*?:\s*/, '');
	return [
		...new Set(
			source
				.split(/\n|,|\s+oder\s+/i)
				.map((o) => o.trim().replace(/[?.!]+$/, ''))
				.filter(Boolean)
		)
	].slice(0, 6);
}
