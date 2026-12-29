/**
 * Geschenk-Gutscheine (P11): „Kino mit Oma“, „Eis bei Opa“ – mit Ablaufdatum und Erinnerung.
 * (Nicht zu verwechseln mit den Punkte-Gutscheinen der Belohnungen.)
 */
import { dayNumber } from './chores/schedule';

export const VOUCHER_TITLE_MAX = 80;
export const VOUCHER_FROM_MAX = 40;
/** Erinnern so viele Tage vor Ablauf (einmal je Stufe) */
export const VOUCHER_REMIND_DAYS = [30, 7] as const;

export type VoucherLike = {
	title: string;
	fromName: string | null;
	expiresOn: string | null;
	usedOn: string | null;
};

export type VoucherState = 'open' | 'soon' | 'expired' | 'used';

/** Tage bis zum Ablauf (0 = heute letzter Tag), null ohne Datum */
export function daysLeft(v: Pick<VoucherLike, 'expiresOn'>, today: string): number | null {
	return v.expiresOn ? dayNumber(v.expiresOn) - dayNumber(today) : null;
}

export function voucherState(v: VoucherLike, today: string): VoucherState {
	if (v.usedOn) return 'used';
	const left = daysLeft(v, today);
	if (left === null) return 'open';
	if (left < 0) return 'expired';
	return left <= VOUCHER_REMIND_DAYS[1] ? 'soon' : 'open';
}

/** Offene zuerst nach Ablauf (ohne Datum hinten), dann abgelaufene, dann eingelöste */
export function sortVouchers<T extends VoucherLike>(list: T[], today: string): T[] {
	const rank: Record<VoucherState, number> = { soon: 0, open: 1, expired: 2, used: 3 };
	return list.toSorted((a, b) => {
		const ra = rank[voucherState(a, today)];
		const rb = rank[voucherState(b, today)];
		if (ra !== rb) return ra - rb;
		return (a.expiresOn ?? '9999').localeCompare(b.expiresOn ?? '9999');
	});
}

/** Welche Erinnerungsstufe ist jetzt fällig? (noch nicht erinnert, Gutschein offen) */
export function reminderDue(
	v: VoucherLike & { remindedDays: number | null },
	today: string
): number | null {
	if (v.usedOn) return null;
	const left = daysLeft(v, today);
	if (left === null || left < 0) return null;
	const stage = VOUCHER_REMIND_DAYS.filter((d) => left <= d).at(-1);
	if (stage === undefined) return null;
	if (v.remindedDays !== null && v.remindedDays <= stage) return null;
	return stage;
}

/** „Kino von Oma“ */
export function voucherName(v: Pick<VoucherLike, 'title' | 'fromName'>) {
	return v.fromName ? `${v.title} von ${v.fromName}` : v.title;
}

/** „noch 5 Tage“, „läuft heute ab“, „abgelaufen“ … */
export function leftLabel(v: VoucherLike, today: string): string {
	if (v.usedOn) return 'eingelöst';
	const left = daysLeft(v, today);
	if (left === null) return 'ohne Ablaufdatum';
	if (left < 0) return 'abgelaufen';
	if (left === 0) return 'läuft heute ab';
	if (left === 1) return 'läuft morgen ab';
	return `noch ${left} Tage`;
}

/** Ansage am Tablet */
export function voucherSpeech(list: VoucherLike[], today: string): string {
	const open = sortVouchers(list, today).filter((v) => {
		const s = voucherState(v, today);
		return s === 'open' || s === 'soon';
	});
	if (!open.length) return 'Gerade gibt es keine offenen Gutscheine.';
	const parts = open.slice(0, 4).map((v) => {
		const left = daysLeft(v, today);
		return left !== null && left <= 30
			? `${voucherName(v)} (${leftLabel(v, today)})`
			: voucherName(v);
	});
	const more = open.length > 4 ? ` und ${open.length - 4} weitere` : '';
	return `${open.length === 1 ? 'Offen ist' : 'Offen sind'}: ${parts.join(', ')}${more}.`;
}
