/**
 * Änderungsprotokoll: wer hat was geändert, wie sicher war die Erkennung, über welchen Weg –
 * und wie macht man es rückgängig.
 */

/** Wie sicher wusste FamHub, wer das war? */
export type ChangeHow = 'konto' | 'angemeldet' | 'stimme' | 'genannt' | 'unbekannt';
export type ChangeChannel = 'voice' | 'tablet' | 'app';

/** So wird eine Änderung zurückgenommen */
export type ChangeUndo =
	| { type: 'shopping.remove'; itemIds: string[] }
	| { type: 'chore.undo'; completionId: string; day: string; choreId?: string }
	| { type: 'absence.remove'; absenceId: string }
	| { type: 'rule.drop'; ruleId: string }
	| { type: 'tally.remove'; tallyId: string }
	| { type: 'event.restore'; trashId: string }
	| { type: 'event.remove'; eventId: string }
	| { type: 'expense.remove'; expenseId: string }
	| { type: 'pantry.remove'; itemId: string };

/** „Zurück!“ per Sprache gilt so lange nach der Änderung */
export const UNDO_MINUTES = 10;
/** So lange bleibt das Protokoll */
export const LOG_DAYS = 90;
/** So lange liegen gelöschte Termine im Papierkorb */
export const TRASH_DAYS = 30;

export function howLabel(how: string): string {
	switch (how) {
		case 'konto':
			return 'mit eigenem Konto';
		case 'angemeldet':
			return 'am Tablet angemeldet';
		case 'stimme':
			return 'an der Stimme erkannt';
		case 'genannt':
			return 'hat den Namen gesagt';
		default:
			return 'nicht erkannt';
	}
}

export function channelLabel(channel: string): string {
	return channel === 'voice' ? 'per Sprache' : channel === 'tablet' ? 'am Tablet' : 'in der App';
}

/** Wer sprach – und woher wissen wir das? */
export function voiceHow(
	speakerId: string | null,
	voiceSpeakerId: string | null,
	activeId: string | null
): ChangeHow {
	if (!speakerId) return 'unbekannt';
	if (speakerId === voiceSpeakerId) return 'stimme';
	if (speakerId === activeId) return 'angemeldet';
	return 'genannt';
}

/**
 * Bekommen die Eltern ein leises Echo? Nicht, wenn ein Elternteil selbst sicher erkannt
 * geändert hat – der weiß es ja.
 */
export function wantsEcho(role: string | null, how: ChangeHow): boolean {
	return !(role === 'parent' && (how === 'stimme' || how === 'angemeldet' || how === 'konto'));
}

/** Darf „Zurück!“ am Tablet diese Änderung zurücknehmen? */
export function undoableByVoice(
	change: {
		channel: string;
		deviceId: string | null;
		undo: ChangeUndo | null;
		undoneAt: Date | null;
		at: Date;
	},
	deviceId: string,
	now: Date
): boolean {
	return (
		change.channel === 'voice' &&
		change.deviceId === deviceId &&
		change.undo !== null &&
		change.undoneAt === null &&
		now.getTime() - change.at.getTime() <= UNDO_MINUTES * 60_000
	);
}

/** Wer darf eine Zeile im Protokoll zurücknehmen? Eltern alles, sonst nur die eigene. */
export function mayUndo(
	change: { memberId: string | null; undo: ChangeUndo | null; undoneAt: Date | null },
	by: { id: string; role: string }
): boolean {
	if (!change.undo || change.undoneAt) return false;
	return by.role === 'parent' || change.memberId === by.id;
}
