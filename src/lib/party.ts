/**
 * Fest-Planer (P11): Gäste mit Zusage, Allergien, Abholer und Fahrdienst, Mitgebsel, Ablauf und
 * eigene Einkaufsliste. Gastdaten werden eine Woche nach dem Fest gelöscht.
 */
export const RSVP = {
	open: { icon: '⏳', label: 'offen' },
	yes: { icon: '✅', label: 'kommt' },
	no: { icon: '❌', label: 'kommt nicht' },
	maybe: { icon: '🤔', label: 'vielleicht' }
} as const;
export type Rsvp = keyof typeof RSVP;
export const isRsvp = (v: unknown): v is Rsvp => typeof v === 'string' && v in RSVP;

export const MAX_GUESTS = 40;
export const GUEST_FIELD_MAX = 120;
/** So viele Tage nach dem Fest werden Namen, Allergien und Abholer gelöscht */
export const PARTY_CLEANUP_DAYS = 7;

export type PartyGuest = {
	name: string;
	rsvp: string;
	allergies: string | null;
	pickupBy: string | null;
	pickupAt: string | null;
	ride: string | null;
};

/** Ablauf: eine Zeile je Programmpunkt („15:00 Ankommen“), sortiert nach Uhrzeit */
export function parseSchedule(text: string): { time: string | null; what: string }[] {
	return text
		.split('\n')
		.map((l) => l.trim())
		.filter(Boolean)
		.slice(0, 30)
		.map((l) => {
			const m = l.match(/^(\d{1,2})[:.](\d{2})\s*(?:uhr)?\s*[-–:]?\s*(.*)$/i);
			if (!m || Number(m[1]) > 23 || Number(m[2]) > 59)
				return { time: null, what: l.slice(0, 120) };
			return { time: `${m[1].padStart(2, '0')}:${m[2]}`, what: m[3].slice(0, 120) || '…' };
		})
		.map((e, i) => ({ ...e, i }))
		.sort((a, b) => (a.time && b.time ? a.time.localeCompare(b.time) : a.i - b.i))
		.map(({ time, what }) => ({ time, what }));
}

export function partySummary(guests: PartyGuest[]) {
	const by = (s: Rsvp) => guests.filter((g) => (isRsvp(g.rsvp) ? g.rsvp : 'open') === s);
	const coming = by('yes');
	return {
		yes: coming.map((g) => g.name),
		no: by('no').map((g) => g.name),
		open: [...by('open'), ...by('maybe')].map((g) => g.name),
		/** Allergien der Kommenden (und Unentschlossenen) – fürs Einkaufen und Backen */
		allergies: [...coming, ...by('maybe'), ...by('open')]
			.filter((g) => g.allergies?.trim())
			.map((g) => `${g.allergies!.trim()} (${g.name})`),
		/** Wer noch keinen Abholer hat (nur Zusagen) */
		noPickup: coming.filter((g) => !g.pickupBy?.trim()).map((g) => g.name)
	};
}

function list(names: string[]): string {
	if (names.length <= 1) return names.join('');
	return `${names.slice(0, -1).join(', ')} und ${names.at(-1)}`;
}

/** Mitgebsel: so viele, wie (vielleicht) kommen, plus eins Reserve */
export function favorsCount(guests: PartyGuest[]): number {
	const s = partySummary(guests);
	return s.yes.length + guests.filter((g) => g.rsvp === 'maybe').length + 1;
}

/** „Wer kommt zum Geburtstag?“ */
export function partySpeech(title: string, dayLabel: string, guests: PartyGuest[]): string {
	if (!guests.length) return `${title} ${dayLabel}: Noch sind keine Gäste eingetragen.`;
	const s = partySummary(guests);
	const parts = [`${title} ${dayLabel}:`];
	parts.push(s.yes.length ? `Es kommen ${list(s.yes)}.` : 'Noch hat niemand zugesagt.');
	if (s.no.length) parts.push(`Abgesagt: ${list(s.no)}.`);
	if (s.open.length) parts.push(`Offen: ${list(s.open)}.`);
	if (s.allergies.length) parts.push(`Achtung: ${list(s.allergies)}.`);
	return parts.join(' ');
}

export function rsvpNotice(name: string, rsvp: Rsvp, title: string): string {
	if (rsvp === 'yes') return `${name} kommt zu „${title}“.`;
	if (rsvp === 'no') return `${name} kann nicht zu „${title}“ kommen.`;
	return `${name} ist sich bei „${title}“ noch nicht sicher.`;
}
