/**
 * Babysitter-Stundenkonto (FM-16, JA-09): Zeiten aus dem Babysitter-Modus oder von Hand,
 * Monatssumme je Person und eine Quittung – für die Steuer (Kinderbetreuungskosten).
 */
export type Shift = {
	name: string;
	startAt: Date;
	endAt: Date;
	rateCents: number;
	paidAt: Date | null;
};

export const MAX_SHIFT_MINUTES = 24 * 60;

export function shiftMinutes(s: Pick<Shift, 'startAt' | 'endAt'>): number {
	const m = Math.round((s.endAt.getTime() - s.startAt.getTime()) / 60_000);
	return Math.max(0, Math.min(MAX_SHIFT_MINUTES, m));
}

/** Betrag: Stundenlohn × Zeit, auf volle Cent */
export function shiftCents(s: Pick<Shift, 'startAt' | 'endAt' | 'rateCents'>): number {
	return Math.round((s.rateCents * shiftMinutes(s)) / 60);
}

export function hoursText(minutes: number): string {
	const h = Math.floor(minutes / 60);
	const m = minutes % 60;
	if (!h) return `${m} Min.`;
	return m ? `${h} Std. ${m} Min.` : `${h} Std.`;
}

export type SitterTotal = {
	name: string;
	shifts: number;
	minutes: number;
	cents: number;
	openCents: number;
};

/** Summen je Babysitter (Reihenfolge: meiste Stunden zuerst) */
export function totalsByName(shifts: readonly Shift[]): SitterTotal[] {
	const map: Record<string, SitterTotal> = {};
	for (const s of shifts) {
		const t = (map[s.name] ??= { name: s.name, shifts: 0, minutes: 0, cents: 0, openCents: 0 });
		const cents = shiftCents(s);
		t.shifts++;
		t.minutes += shiftMinutes(s);
		t.cents += cents;
		if (!s.paidAt) t.openCents += cents;
	}
	return Object.values(map).sort((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name));
}
