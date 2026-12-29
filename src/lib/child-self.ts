/**
 * Ältere Kinder bestimmen mit (P18): „Schwerer Tag“, eigene Kontrolle über die Erkennung,
 * „Allein zu Hause“ und kein Veräppeln vor Fremden. Reine Logik, ohne Datenbank.
 */
import { listJoin } from './voice/say.js';

/** Nummer gegen Kummer – Kinder- und Jugendtelefon */
export const KUMMER = {
	label: 'Nummer gegen Kummer',
	number: '116 111',
	tel: 'tel:116111',
	hint: 'kostenlos und anonym'
} as const;

/** Wie lange ein gesehenes Elternteil als „zu Hause“ gilt */
export const PARENT_SEEN_MS = 2 * 60 * 60_000;

type Person = { id: string; displayName: string; role: string };

export function hardDayActive(until: Date | string | null | undefined, now = new Date()): boolean {
	if (!until) return false;
	return new Date(until).getTime() > now.getTime();
}

/** Vertrauenspersonen: erst die Eltern, dann Großeltern und andere Gäste – nie man selbst */
export function trustedPeople(members: Person[], selfId: string): string[] {
	const others = members.filter((m) => m.id !== selfId);
	return [
		...others.filter((m) => m.role === 'parent'),
		...others.filter((m) => m.role === 'guest')
	].map((m) => m.displayName);
}

/** Einfühlsame Antwort – ohne Ratschläge, ohne Vergleiche, mit Menschen zum Reden */
export function hardDayReply(name: string, trusted: string[], child: boolean): string {
	const who = trusted.length
		? ` Wenn du reden magst: ${listJoin(trusted, 'oder')} ${trusted.length === 1 ? 'ist' : 'sind'} für dich da.`
		: '';
	const kummer = child
		? ` Und die ${KUMMER.label} hört dir auch zu: ${KUMMER.number}, ${KUMMER.hint}.`
		: '';
	return `Das tut mir leid, ${name}. Heute lasse ich die frechen Sprüche weg.${who}${kummer}`;
}

/** Leise Begrüßung, wenn ein Kind allein nach Hause kommt: kurz, was heute noch ansteht */
export function aloneGreeting(f: {
	name: string;
	nextEvent: { title: string; time: string } | null;
	openChores: string[];
}): string {
	const parts = [`Hallo ${f.name}, schön, dass du da bist.`];
	if (f.nextEvent) parts.push(`Um ${f.nextEvent.time} ist ${f.nextEvent.title}.`);
	if (f.openChores.length) parts.push(`Noch offen: ${listJoin(f.openChores.slice(0, 3))}.`);
	parts.push('Ich sage deinen Eltern leise Bescheid.');
	return parts.join(' ');
}

/** Allein zu Hause? Kein Elternteil wurde in den letzten zwei Stunden am Tablet gesehen */
export function aloneAtHome(lastParentSeen: Date | null, now = new Date()): boolean {
	return !lastParentSeen || now.getTime() - lastParentSeen.getTime() > PARENT_SEEN_MS;
}

/** Veräppeln nur unter sich: nie an schweren Tagen, nie vor Gästen oder Fremden */
export function teaseAllowed(base: boolean, o: { hardDay: boolean; outsiders: boolean }): boolean {
	return base && !o.hardDay && !o.outsiders;
}
