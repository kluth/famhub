/**
 * Meldungs-Budget je Person (P14): Ruhezeit, höchstens N laute Meldungen pro Stunde und ruhige
 * Feiertage. In der Ruhezeit wird gesammelt und danach als eine Zusammenfassung geschickt; über
 * dem Budget und an Feiertagen kommen Meldungen ohne Ton.
 */

export type BudgetPrefs = {
	/** Ruhezeit 'HH:MM' bis 'HH:MM' (darf über Mitternacht gehen); null = keine */
	quietFrom: string | null;
	quietTo: string | null;
	/** Höchstens so viele laute Meldungen pro Stunde; 0 = ohne Grenze */
	loudPerHour: number;
	/** An Feiertagen Erinnerungen (Aufgaben, Müll) nur ohne Ton */
	quietHolidays: boolean;
};

export type Decision = 'send' | 'silent' | 'hold';

/** Arten, die an Feiertagen leise kommen */
export const HOLIDAY_QUIET_KINDS = ['chores', 'waste'] as const;

export const LOUD_PER_HOUR_CHOICES = [0, 3, 5, 10] as const;

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isHhmm(v: unknown): v is string {
	return typeof v === 'string' && HHMM.test(v);
}

/** Liegt `time` in der Ruhezeit? Von == bis heißt: keine Ruhezeit. */
export function inQuietHours(time: string, from: string | null, to: string | null): boolean {
	if (!isHhmm(from) || !isHhmm(to) || from === to) return false;
	return from < to ? time >= from && time < to : time >= from || time < to;
}

export function decide(input: {
	time: string;
	prefs: BudgetPrefs;
	kind: string;
	holiday: boolean;
	/** Laute Meldungen in den letzten 60 Minuten */
	loudLastHour: number;
	/** War die Meldung ohnehin leise gemeint? */
	silent?: boolean;
}): Decision {
	const { prefs } = input;
	if (inQuietHours(input.time, prefs.quietFrom, prefs.quietTo)) return 'hold';
	if (input.silent) return 'silent';
	if (
		input.holiday &&
		prefs.quietHolidays &&
		(HOLIDAY_QUIET_KINDS as readonly string[]).includes(input.kind)
	)
		return 'silent';
	if (prefs.loudPerHour > 0 && input.loudLastHour >= prefs.loudPerHour) return 'silent';
	return 'send';
}

/** Die Zusammenfassung nach der Ruhezeit */
export function digest(titles: string[]): { title: string; body: string } {
	const n = titles.length;
	const shown = titles.slice(0, 4).join(' · ');
	return {
		title: n === 1 ? '🌅 1 Meldung aus der Ruhezeit' : `🌅 ${n} Meldungen aus der Ruhezeit`,
		body: n > 4 ? `${shown} · und ${n - 4} weitere` : shown
	};
}
