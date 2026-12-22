/**
 * „Wer ist dran?“ – merkt sich die Reihenfolge bei Streitpunkten wie vorne sitzen oder
 * Geschichte aussuchen. Entweder weiterreichen per Tipp oder jeden Tag automatisch.
 */
import { dayNumber } from '#lib/chores/schedule.js';

export const TURN_MODES = ['manual', 'daily'] as const;
export type TurnMode = (typeof TURN_MODES)[number];
export const TURN_MODE_LABELS: Record<TurnMode, string> = {
	manual: 'Weiter per Tipp',
	daily: 'Jeden Tag der/die Nächste'
};
export const TURN_ICONS = ['🚗', '📖', '🍽️', '🛁', '📺', '🎲', '🐶', '🧺', '🎵', '🍰', '🛝', '🪥'];
export const TURN_PRESETS = [
	{ title: 'Vorne sitzen', icon: '🚗' },
	{ title: 'Geschichte aussuchen', icon: '📖' },
	{ title: 'Tisch decken', icon: '🍽️' },
	{ title: 'Zuerst baden', icon: '🛁' },
	{ title: 'Film aussuchen', icon: '📺' }
] as const;
export const TURN_TITLE_MAX = 40;
export const MAX_TURNS = 20;
/** So lange lässt sich „weiter“ am Tablet zurücknehmen */
export const UNDO_MS = 5 * 60_000;

export function isTurnMode(value: string): value is TurnMode {
	return (TURN_MODES as readonly string[]).includes(value);
}

export type TurnLike = {
	memberIds: string[];
	idx: number;
	mode: string;
	changedOn: string;
};

/** Wer ist heute dran (Position in der Reihenfolge)? */
export function currentIndex(turn: TurnLike, today: string): number {
	const n = turn.memberIds.length;
	if (n === 0) return -1;
	const days =
		turn.mode === 'daily' ? Math.max(0, dayNumber(today) - dayNumber(turn.changedOn)) : 0;
	return (((turn.idx + days) % n) + n) % n;
}

export function whoseTurn(turn: TurnLike, today: string): { current: string; next: string } | null {
	const i = currentIndex(turn, today);
	if (i < 0) return null;
	const n = turn.memberIds.length;
	return { current: turn.memberIds[i], next: turn.memberIds[(i + 1) % n] };
}

/** Weiterreichen: die/der Nächste ist dran (ab heute) */
export function advance(turn: TurnLike, today: string): { idx: number; changedOn: string } {
	const i = currentIndex(turn, today);
	return { idx: i < 0 ? 0 : (i + 1) % turn.memberIds.length, changedOn: today };
}

/** Jemand Bestimmtes ist dran */
export function setTurn(
	turn: TurnLike,
	memberId: string,
	today: string
): { idx: number; changedOn: string } | null {
	const idx = turn.memberIds.indexOf(memberId);
	return idx < 0 ? null : { idx, changedOn: today };
}

/** Ausgetretene Mitglieder fallen aus der Reihenfolge, die aktuelle Person bleibt dran */
export function pruneTurn<T extends TurnLike>(turn: T, existing: Set<string>, today: string): T {
	const kept = turn.memberIds.filter((id) => existing.has(id));
	if (kept.length === turn.memberIds.length) return turn;
	const who = whoseTurn(turn, today);
	let idx = who ? kept.indexOf(who.current) : -1;
	if (idx < 0) idx = 0;
	return { ...turn, memberIds: kept, idx, changedOn: today };
}

export function turnSentence(title: string, current: string, next: string | null): string {
	return next && next !== current
		? `Bei „${title}“ ist ${current} dran, danach ${next}.`
		: `Bei „${title}“ ist ${current} dran.`;
}
