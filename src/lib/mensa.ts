/**
 * Mensa (P21c): An welchen Tagen isst ein Kind mittags in der Schule? Feste Wochentage oder
 * aus dem Stundenplan (Unterricht bis in den Nachmittag). Dazu Bestellfrist und Guthaben –
 * und abends reicht dann etwas Kleines.
 */
import { addDays, isoWeekday } from '#lib/chores/schedule.js';
import { euroText } from '#lib/money.js';

/** Ab dieser Endzeit zählt ein Schultag laut Stundenplan als Mensa-Tag */
export const AFTERNOON = '13:30';

export type MensaPlanLike = {
	memberId: string;
	weekdays: number[];
	fromTimetable: boolean;
	priceCents: number;
	balanceCents: number | null;
	/** Ab diesem Tag gilt das eingetragene Guthaben */
	balanceDay: string | null;
	lowMeals: number;
	orderWeekday: number | null;
	orderTime: string | null;
};

/**
 * Isst das Kind an dem Tag in der Mensa? `lastLesson` ist das Ende der letzten Stunde laut
 * Stundenplan (null: kein Stundenplan), `free` heißt Ferien, Feiertag oder abwesend.
 */
export function mensaOn(
	plan: Pick<MensaPlanLike, 'weekdays' | 'fromTimetable'>,
	day: string,
	lastLesson: string | null,
	free: boolean
): boolean {
	if (free) return false;
	if (plan.fromTimetable && lastLesson !== null) return lastLesson >= AFTERNOON;
	return plan.weekdays.includes(isoWeekday(day));
}

/** Mensa-Tage seit dem Guthaben-Tag (ohne heute) */
export function mealsSince(
	plan: Pick<MensaPlanLike, 'balanceDay'>,
	today: string,
	isMensaDay: (day: string) => boolean
): number {
	if (!plan.balanceDay) return 0;
	let n = 0;
	for (let d = plan.balanceDay; d < today; d = addDays(d, 1)) if (isMensaDay(d)) n++;
	return n;
}

/** Restguthaben in Cent (nie unter 0) und wie viele Essen das noch sind */
export function balanceLeft(plan: MensaPlanLike, meals: number) {
	if (plan.balanceCents === null) return null;
	const cents = Math.max(0, plan.balanceCents - meals * plan.priceCents);
	return { cents, meals: plan.priceCents > 0 ? Math.floor(cents / plan.priceCents) : null };
}

export function lowBalanceText(child: string, left: { cents: number; meals: number | null }) {
	const meals = left.meals === null ? '' : ` – das reicht noch für ${left.meals} Essen`;
	return `Mensa-Guthaben von ${child}: noch ${euroText(left.cents)}${meals}. Bitte aufladen.`;
}

/** Ist heute Bestelltag (und die Uhrzeit noch nicht vorbei)? */
export function orderDue(
	plan: Pick<MensaPlanLike, 'orderWeekday' | 'orderTime'>,
	day: string,
	time: string
): boolean {
	if (!plan.orderWeekday || isoWeekday(day) !== plan.orderWeekday) return false;
	return !plan.orderTime || time < plan.orderTime;
}

/** Hinweis im Essensplan: „Ben und Lina essen mittags in der Mensa – abends reicht etwas Leichtes.“ */
export function dinnerHint(names: string[]): string | null {
	if (!names.length) return null;
	const who =
		names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} und ${names.at(-1)}`;
	return `${who} ${names.length === 1 ? 'isst' : 'essen'} mittags in der Mensa – abends reicht etwas Leichtes.`;
}
