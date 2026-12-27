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

/** Ab Position `from` die erste Person, die nicht fehlt (sonst `from` selbst) */
function present(turn: TurnLike, from: number, absent: ReadonlySet<string>): number {
	const n = turn.memberIds.length;
	for (let k = 0; k < n; k++) {
		const i = (from + k) % n;
		if (!absent.has(turn.memberIds[i])) return i;
	}
	return from;
}

/**
 * Wer ist dran, wer danach? Wer heute fehlt (krank, verreist), wird übersprungen und steht
 * in `skipped` – die Reihenfolge selbst ändert sich dadurch nicht.
 */
export function whoseTurn(
	turn: TurnLike,
	today: string,
	absent: ReadonlySet<string> = new Set()
): { current: string; next: string; skipped: string[] } | null {
	const i = currentIndex(turn, today);
	if (i < 0) return null;
	const n = turn.memberIds.length;
	const c = present(turn, i, absent);
	const skipped: string[] = [];
	for (let k = i; k !== c; k = (k + 1) % n) skipped.push(turn.memberIds[k]);
	return {
		current: turn.memberIds[c],
		next: turn.memberIds[present(turn, (c + 1) % n, absent)],
		skipped
	};
}

/** Weiterreichen: die/der Nächste ist dran (ab heute); Fehlende werden übersprungen */
export function advance(
	turn: TurnLike,
	today: string,
	absent: ReadonlySet<string> = new Set()
): { idx: number; changedOn: string } {
	const i = currentIndex(turn, today);
	if (i < 0) return { idx: 0, changedOn: today };
	const n = turn.memberIds.length;
	return { idx: present(turn, (present(turn, i, absent) + 1) % n, absent), changedOn: today };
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
