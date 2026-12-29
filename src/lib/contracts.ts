/**
 * Verträge und Mitgliedschaften (AS-18): Beitrag, Abbuchung, Laufzeit und Kündigungsfrist.
 * Aus Vertragsende und Frist ergibt sich „kündigen bis“; ohne Kündigung verlängert sich der
 * Vertrag um die Verlängerung (z. B. 12 Monate).
 */
import { addMonths } from './deadlines.js';
import { addDays } from './chores/schedule.js';

export const CONTRACT_KINDS = [
	{ value: 'club', label: 'Verein', icon: '⚽' },
	{ value: 'subscription', label: 'Abo / Streaming', icon: '📺' },
	{ value: 'insurance', label: 'Versicherung', icon: '🛡️' },
	{ value: 'phone', label: 'Handy / Internet', icon: '📱' },
	{ value: 'energy', label: 'Strom / Gas', icon: '⚡' },
	{ value: 'other', label: 'Sonstiges', icon: '📄' }
] as const;
export type ContractKind = (typeof CONTRACT_KINDS)[number]['value'];

export const PAY_EVERY = [
	{ months: 1, label: 'monatlich' },
	{ months: 3, label: 'vierteljährlich' },
	{ months: 6, label: 'halbjährlich' },
	{ months: 12, label: 'jährlich' }
] as const;

export const NOTICE_PRESETS = [
	{ days: 0, label: 'jederzeit' },
	{ days: 14, label: '2 Wochen' },
	{ days: 30, label: '1 Monat' },
	{ days: 42, label: '6 Wochen' },
	{ days: 91, label: '3 Monate' }
] as const;

export const RENEW_PRESETS = [
	{ months: 0, label: 'endet von selbst' },
	{ months: 1, label: 'um 1 Monat' },
	{ months: 12, label: 'um 12 Monate' },
	{ months: 24, label: 'um 24 Monate' }
] as const;

export type ContractLike = {
	amountCents: number;
	everyMonths: number;
	endsOn: string | null;
	noticeDays: number;
	renewMonths: number;
};

/** Auf den Monat umgerechnet (ganze Cent) */
export function monthlyCents(c: Pick<ContractLike, 'amountCents' | 'everyMonths'>): number {
	return Math.round(c.amountCents / Math.max(1, c.everyMonths));
}

/** Aktuelles Laufzeitende: abgelaufene Laufzeiten mit Verlängerung rollen weiter */
export function currentEnd(
	c: Pick<ContractLike, 'endsOn' | 'renewMonths'>,
	today: string
): string | null {
	if (!c.endsOn) return null;
	let end = c.endsOn;
	if (c.renewMonths <= 0) return end;
	for (let i = 0; i < 600 && end < today; i++) end = addMonths(end, c.renewMonths);
	return end;
}

/** Bis wann muss gekündigt sein, damit der Vertrag zum Laufzeitende endet? */
export function cancelBy(c: ContractLike, today: string): string | null {
	const end = currentEnd(c, today);
	return end ? addDays(end, -c.noticeDays) : null;
}

export function contractTotals(list: readonly ContractLike[]) {
	const month = list.reduce((n, c) => n + monthlyCents(c), 0);
	return { monthCents: month, yearCents: month * 12 };
}
