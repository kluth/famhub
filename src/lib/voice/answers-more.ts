/**
 * Gesprochene Antworten für die Funktionen, die bisher nur per Antippen gingen („Sprache
 * überall“, Teil B): Verträge, Steuer-Mappe, Babysitter-Stunden, Anlässe, Belastung,
 * Garplan fürs Festmenü. Reine Logik ohne Datenbank.
 */
import { addDays } from '#lib/chores/schedule.js';
import { cancelBy, contractTotals, type ContractLike } from '#lib/contracts.js';
import type { PlanStep } from '#lib/feast.js';
import type { LoadSummary } from '#lib/load.js';
import { euroText } from '#lib/money.js';
import { hoursText, type SitterTotal } from '#lib/sitter-hours.js';
import { TAX_CATEGORIES, type TaxCategory } from '#lib/tax-folder.js';
import { dateWords, listJoin, timeWords } from './say.js';

/** „heute“, „morgen“, „in 5 Tagen (12. März)“ */
export function whenWords(day: string, today: string): string {
	if (day === today) return 'heute';
	if (day === addDays(today, 1)) return 'morgen';
	if (day === addDays(today, 2)) return 'übermorgen';
	const days = Math.round(
		(Date.parse(`${day}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 864e5
	);
	return days > 0 && days <= 14 ? `in ${days} Tagen (${dateWords(day)})` : `am ${dateWords(day)}`;
}

// ── Verträge ───────────────────────────────────────────────────────────────

export type ContractRow = ContractLike & { name: string; cancelledAt: Date | null };

/** Nächste Kündigungsfristen und was alles zusammen im Monat kostet */
export function contractsAnswer(list: readonly ContractRow[], today: string): string {
	if (!list.length) {
		return 'Es sind noch keine Verträge eingetragen. Das geht in der App unter „Verträge“.';
	}
	const active = list.filter((c) => !c.cancelledAt);
	const due = active
		.map((c) => ({ name: c.name, by: cancelBy(c, today) }))
		.filter((c): c is { name: string; by: string } => !!c.by && c.by >= today)
		.sort((a, b) => a.by.localeCompare(b.by))
		.slice(0, 3);
	const parts: string[] = [];
	if (due.length) {
		parts.push(`Kündigen bis: ${listJoin(due.map((d) => `${d.name} ${whenWords(d.by, today)}`))}.`);
	} else {
		parts.push('Gerade steht keine Kündigungsfrist an.');
	}
	const { monthCents } = contractTotals(active);
	parts.push(
		`${active.length} ${active.length === 1 ? 'Vertrag läuft' : 'Verträge laufen'}, zusammen ${euroText(monthCents)} im Monat.`
	);
	const ending = list.filter((c) => c.cancelledAt).length;
	if (ending) parts.push(`${ending} ${ending === 1 ? 'ist' : 'sind'} schon gekündigt.`);
	return parts.join(' ');
}

// ── Steuer-Mappe ───────────────────────────────────────────────────────────

export function taxAnswer(
	year: number,
	missing: readonly TaxCategory[],
	docs: number,
	deadline: string,
	today: string
): string {
	const labels = missing.map((k) => TAX_CATEGORIES.find((c) => c.key === k)?.label ?? k);
	const head = `Steuer-Mappe ${year}: ${docs} ${docs === 1 ? 'Beleg' : 'Belege'}.`;
	const due = deadline >= today ? ` Abgabe bis ${dateWords(deadline)}.` : '';
	if (!labels.length) return `${head} Es fehlt nichts mehr.${due}`;
	return `${head} Es fehlt noch: ${listJoin(labels)}.${due}`;
}

// ── Babysitter-Stunden ─────────────────────────────────────────────────────

export function sitterAnswer(totals: readonly SitterTotal[], monthName: string): string {
	if (!totals.length) return `Im ${monthName} hat noch niemand babygesittet.`;
	const parts = totals.slice(0, 3).map((t) => {
		const open = t.openCents > 0 ? `, offen ${euroText(t.openCents)}` : ', alles bezahlt';
		return `${t.name} ${hoursText(t.minutes)} für ${euroText(t.cents)}${open}`;
	});
	return `Im ${monthName}: ${parts.join('; ')}.`;
}

// ── Anlässe Außenstehender ─────────────────────────────────────────────────

export type OccasionRow = {
	person: string;
	title: string;
	date: string;
	rsvp: 'open' | 'yes' | 'no';
	gift: string | null;
	giftDone: boolean;
};

export function occasionsAnswer(list: readonly OccasionRow[], today: string): string {
	const next = list
		.filter((o) => o.date >= today && o.rsvp !== 'no')
		.sort((a, b) => a.date.localeCompare(b.date))
		.slice(0, 3);
	if (!next.length) return 'Gerade steht keine Einladung an.';
	return next
		.map((o) => {
			const todo: string[] = [];
			if (o.rsvp === 'open') todo.push('noch zusagen');
			if (!o.giftDone) todo.push(o.gift ? `Geschenk: ${o.gift}` : 'Geschenk fehlt noch');
			const rest = todo.length ? ` – ${todo.join(', ')}` : '';
			return `${whenWords(o.date, today)} ${o.title} von ${o.person}${rest}.`;
		})
		.map((s) => s.charAt(0).toUpperCase() + s.slice(1))
		.join(' ');
}

// ── Belastung ─────────────────────────────────────────────────────────────

export function loadAnswer(sum: LoadSummary): string {
	if (!sum.parents.length) return 'Es ist noch kein Elternteil eingetragen.';
	const each = sum.parents.map((p) => `${p.name} ${p.total} ${p.total === 1 ? 'Sache' : 'Sachen'}`);
	const parts = [`Die nächsten 7 Tage: ${listJoin(each)}.`];
	if (sum.heavy) {
		parts.push(`${sum.heavy} trägt gerade deutlich mehr.`);
		const h = sum.handover[0];
		if (h) parts.push(`Vorschlag: ${h.to} übernimmt ${h.label}.`);
	} else {
		parts.push('Das ist gut verteilt.');
	}
	return parts.join(' ');
}

// ── Festmenü: Garplan ──────────────────────────────────────────────────────

/** „Vortag 18:00“ → „am Vortag um 18 Uhr“, „14:30“ → „um 14 Uhr 30“ */
function stepWhen(label: string): string {
	const m = /^(.*?)\s*(\d{2}:\d{2})$/.exec(label);
	if (!m) return label;
	const clock = `um ${timeWords(m[2])}`;
	if (!m[1]) return clock;
	return m[1] === 'Vortag' ? `am Vortag ${clock}` : `${m[1]} ${clock}`;
}

/** „Um 14 Uhr Gänsebraten in den Ofen bei 160°, …“ – mit Blick auf die Uhrzeit am Festtag */
export function cookPlanAnswer(
	title: string,
	day: string,
	today: string,
	steps: readonly PlanStep[],
	nowMin: number | null = null
): string {
	if (!steps.length) {
		return `Für ${title} gibt es noch keinen Garplan. Trag in der App Servierzeit und Garzeit der Gänge ein.`;
	}
	const fromNow = day === today && nowMin !== null ? steps.filter((s) => s.at >= nowMin) : steps;
	const when = whenWords(day, today);
	if (!fromNow.length) return `${title}: Alles ist im Ofen oder serviert. Guten Appetit!`;
	const list = fromNow.slice(0, 4).map((s) => `${stepWhen(s.label)} ${s.text}`);
	const more = fromNow.length > 4 ? ` Dazu ${fromNow.length - 4} weitere Schritte in der App.` : '';
	return `${title} ${when}: ${list.join(', ')}.${more}`;
}
