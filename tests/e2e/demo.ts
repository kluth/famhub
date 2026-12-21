import { type Browser, type Page } from '@playwright/test';
import postgres from 'postgres';
import { addChild, createFamily } from './helpers';

// Eine Beispielfamilie mit Inhalten auf allen Seiten – für Screenshots und
// die Barrierefreiheitsprüfung, damit auch volle Listen und Dialoge geprüft werden.

const DB = process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test';

function day(offset: number) {
	const d = new Date();
	d.setDate(d.getDate() + offset);
	return d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
}

function at(offset: number, hour: number, minute = 0) {
	const d = new Date(`${day(offset)}T00:00:00`);
	d.setHours(hour, minute, 0, 0);
	return d;
}

async function seed(familyName: string) {
	const sql = postgres(DB, { onnotice: () => {} });
	const [family] =
		await sql`select id from families where name = ${familyName} order by created_at desc limit 1`;
	const f = family.id as string;
	const members = await sql`select id, display_name from members where family_id = ${f}`;
	const m = (name: string) => members.find((x) => x.display_name === name)?.id as string;
	await sql`update families set location_name = 'Bad Homburg, Hessen', latitude = 50.23, longitude = 8.62 where id = ${f}`;
	await sql`update members set birthday = ${`2016-${day(9).slice(5)}`} where id = ${m('Lina')}`;

	const [list] =
		await sql`select id from shopping_lists where family_id = ${f} order by position limit 1`;
	const items: [string, string | null, string, boolean][] = [
		['Äpfel', '1 kg', 'obst_gemuese', false],
		['Bananen', null, 'obst_gemuese', false],
		['Paprika', '3', 'obst_gemuese', false],
		['Vollkornbrot', null, 'backwaren', false],
		['Milch', '2 l', 'kuehlregal', false],
		['Joghurt', '4', 'kuehlregal', false],
		['Gouda', null, 'kuehlregal', true],
		['Spaghetti', '500 g', 'vorrat', false],
		['Haferflocken', null, 'fruehstueck', true],
		['Spülmittel', null, 'haushalt', false]
	];
	for (const [name, quantity, category, checked] of items) {
		await sql`insert into shopping_items (family_id, list_id, name, quantity, category, checked, checked_at, added_by_member_id)
			values (${f}, ${list.id as string}, ${name}, ${quantity}, ${category}, ${checked}, ${checked ? new Date() : null}, ${m('Mama')})`;
	}

	const chores: [string, string, number, string, string, string[]][] = [
		['Zähne putzen', '🪥', 2, 'daily', 'each', [m('Lina'), m('Ben')]],
		['Tisch decken', '🍽️', 5, 'daily', 'rotating', [m('Lina'), m('Ben')]],
		['Zimmer aufräumen', '🧸', 10, 'weekly', 'each', [m('Lina'), m('Ben')]],
		['Blumen gießen', '🪴', 5, 'weekly', 'anyone', []],
		['Müll rausbringen', '🗑️', 5, 'daily', 'anyone', []]
	];
	const choreIds: string[] = [];
	for (const [title, icon, points, recurrence, assignment, assignees] of chores) {
		const [c] =
			await sql`insert into chores (family_id, title, icon, points, recurrence, assignment, assignee_ids)
			values (${f}, ${title}, ${icon}, ${points}, ${recurrence}, ${assignment}, ${assignees}) returning id`;
		choreIds.push(c.id as string);
	}
	await sql`insert into chore_completions (family_id, chore_id, period_key, slot, member_id, done_on, points)
		values (${f}, ${choreIds[0]}, ${day(0)}, ${m('Lina')}, ${m('Lina')}, ${day(0)}, 2)`;
	for (const [who, pts] of [
		['Lina', 42],
		['Ben', 27]
	] as const) {
		await sql`insert into points_ledger (family_id, member_id, delta, kind, reason) values (${f}, ${m(who)}, ${pts}, 'adjust', 'Start')`;
	}
	for (const [title, icon, cost] of [
		['Kinoabend', '🎬', 50],
		['30 Min. Tablet', '🎮', 20],
		['Eis essen gehen', '🍦', 35]
	] as const) {
		await sql`insert into rewards (family_id, title, icon, cost) values (${f}, ${title}, ${icon}, ${cost})`;
	}

	const [cal] = await sql`select id from calendars where family_id = ${f} limit 1`;
	const events: [string, Date, Date, string[], string | null][] = [
		['Schwimmkurs', at(0, 16, 30), at(0, 17, 30), [m('Lina')], 'Hallenbad'],
		['Elternabend', at(0, 19, 30), at(0, 21, 0), [m('Mama')], 'Grundschule'],
		['Fußballtraining', at(1, 17), at(1, 18, 30), [m('Ben')], 'Sportplatz'],
		['Zahnarzt', at(2, 9, 15), at(2, 10), [m('Ben'), m('Mama')], null],
		['Oma & Opa kommen', at(4, 15), at(4, 19), [], null]
	];
	for (const [title, start, end, who, location] of events) {
		await sql`insert into events (family_id, calendar_id, title, start_at, end_at, member_ids, location)
			values (${f}, ${cal.id as string}, ${title}, ${start}, ${end}, ${who}, ${location})`;
	}
	await sql`insert into events (family_id, calendar_id, title, all_day, start_date, end_date, start_at, end_at)
		values (${f}, ${cal.id as string}, 'Schulfrei', true, ${day(3)}, ${day(4)}, ${at(3, 0)}, ${at(4, 0)})`;

	for (const [i, slot, title, icon] of [
		[0, 'dinner', 'Spaghetti Bolognese', '🍝'],
		[1, 'dinner', 'Gemüsecurry', '🍛'],
		[2, 'lunch', 'Pfannkuchen', '🥞'],
		[2, 'dinner', 'Ofenkartoffeln', '🥔'],
		[3, 'dinner', 'Pizza', '🍕']
	] as const) {
		await sql`insert into meals (family_id, date, slot, title, icon) values (${f}, ${day(i)}, ${slot}, ${title}, ${icon})`;
	}
	await sql`insert into countdowns (family_id, title, icon, date, kind) values
		(${f}, 'Sommerurlaub', '🏖️', ${day(38)}, 'once'),
		(${f}, 'Oma Helga', '🎂', ${`1954-${day(16).slice(5)}`}, 'birthday')`;
	await sql`insert into waste_rules (family_id, type, start_date, interval_weeks) values
		(${f}, 'rest', ${day(1)}, 2), (${f}, 'bio', ${day(3)}, 1), (${f}, 'paper', ${day(8)}, 4)`;
	await sql`insert into posts (family_id, author_member_id, text, color, pinned) values
		(${f}, ${m('Mama')}, 'Schlüssel liegt beim Nachbarn – ich bin um 18 Uhr zurück.', 'yellow', true),
		(${f}, ${m('Lina')}, 'Bitte Turnbeutel waschen!', 'pink', false),
		(${f}, ${m('Mama')}, 'Freitag Ausflug in den Zoo 🦒', 'blue', false)`;
	await sql.end();
}

/** Legt „Familie Berger“ (Mama, Lina, Ben mit PIN 1234) an und füllt sie mit Inhalten. */
export async function demoFamily(browser: Browser, family = 'Familie Berger'): Promise<Page> {
	const parent = await createFamily(browser, {
		name: 'Mama',
		email: `demo-${Date.now()}@example.test`,
		password: 'sehr-geheim-123',
		family
	});
	await addChild(parent, 'Lina');
	await addChild(parent, 'Ben', '1234');
	// Legt die Standard-Einkaufsliste und den Familienkalender an
	await parent.goto('/app/shopping');
	await parent.goto('/app/calendar');
	await seed(family);
	return parent;
}
