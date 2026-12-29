/**
 * Geburtstag (P11): Szene am Tablet, Geschenke-Verlauf und Danke-Liste.
 * Reine Logik – Datenbank und Seiten in server/birthday.ts.
 */
import { ageOn } from './greeting';

export { ageOn };

export const GREETING_MAX = 280;
export const GREETING_NAME_MAX = 40;
/** So viele Fotos zeigt die Szene höchstens */
export const SCENE_PHOTOS = 6;

/**
 * Zeitraum (YYYY-MM-DD, einschließlich), in dem jemand `age` Jahre alt war:
 * vom Geburtstag in jenem Jahr bis zum Tag vor dem nächsten.
 */
export function ageWindow(birthday: string, age: number): [string, string] {
	const [y, m, d] = birthday.split('-').map(Number);
	const pad = (n: number) => String(n).padStart(2, '0');
	const from = `${y + age}-${pad(m)}-${pad(d)}`;
	const end = new Date(Date.UTC(y + age + 1, m - 1, d - 1));
	const to = `${end.getUTCFullYear()}-${pad(end.getUTCMonth() + 1)}-${pad(end.getUTCDate())}`;
	return [from, to];
}

/** „So warst du mit 8“ – Überschrift zu den Fotos aus dem letzten Lebensjahr */
export function photosTitle(age: number, own: boolean, name: string) {
	if (age <= 0) return own ? 'Dein erstes Jahr' : `${name}s erstes Jahr`;
	return own ? `So warst du mit ${age}` : `So war ${name} mit ${age}`;
}

/** „Ben wird heute 9!“ */
export function sceneTitle(name: string, age: number | null) {
	return age === null ? `${name} hat heute Geburtstag!` : `${name} wird heute ${age}!`;
}

/** Ansage am Tablet */
export function sceneSpeech(
	people: { name: string; age: number | null; greetings: number }[]
): string {
	if (!people.length) return 'Heute hat niemand Geburtstag.';
	return people
		.map((p) => {
			const base =
				p.age === null
					? `Alles Gute zum Geburtstag, ${p.name}!`
					: `Alles Gute zum ${p.age}. Geburtstag, ${p.name}!`;
			if (!p.greetings) return base;
			return `${base} ${p.greetings === 1 ? 'Ein Glückwunsch wartet' : `${p.greetings} Glückwünsche warten`} auf dich.`;
		})
		.join(' ');
}

export type GiftWish = {
	title: string;
	receivedAt: Date | null;
	receivedFrom: string | null;
	thankedAt: Date | null;
};

/** Geschenke nach Jahr, neuestes zuerst */
export function giftHistory<T extends GiftWish>(
	list: T[],
	yearOf: (d: Date) => number
): { year: number; gifts: T[] }[] {
	const years: { year: number; gifts: T[] }[] = [];
	const got = list
		.filter((w) => w.receivedAt)
		.toSorted((a, b) => b.receivedAt!.getTime() - a.receivedAt!.getTime());
	for (const w of got) {
		const year = yearOf(w.receivedAt!);
		const slot = years.find((y) => y.year === year);
		if (slot) slot.gifts.push(w);
		else years.push({ year, gifts: [w] });
	}
	return years;
}

/** Wem noch zu danken ist: je Schenker einmal, mit den Geschenken */
export function thanksList(list: GiftWish[]): { from: string; gifts: string[] }[] {
	const out: { from: string; gifts: string[] }[] = [];
	for (const w of list) {
		if (!w.receivedAt || w.thankedAt) continue;
		const from = (w.receivedFrom ?? '').trim() || 'Unbekannt';
		const slot = out.find((o) => o.from.toLowerCase() === from.toLowerCase());
		if (slot) slot.gifts.push(w.title);
		else out.push({ from, gifts: [w.title] });
	}
	return out;
}

/** Titel der Kinderaufgabe: „Danke sagen: Oma Hilde (Lego), Tante Ute (Buch)“ */
export function thanksChoreTitle(list: { from: string; gifts: string[] }[], max = 100): string {
	const text = `Danke sagen: ${list.map((t) => `${t.from} (${t.gifts.join(', ')})`).join(', ')}`;
	return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}

/** „bekommen ✓ von Oma Hilde“ */
export function receivedLabel(from: string | null) {
	return from?.trim() ? `bekommen ✓ von ${from.trim()}` : 'bekommen ✓';
}
