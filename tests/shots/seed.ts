import { readFileSync } from 'node:fs';
import { type Browser, type Page } from '@playwright/test';
import postgres from 'postgres';
import { addChild, createFamily, setOwnPin } from '../e2e/helpers';

// Testdaten für die Screenshot-Matrix: eine Familie je Tageszeit, alle Bereiche gefüllt.
// Die Tageszeit entsteht über die Zeitzone der Familie (Etc/GMT±N), damit Server und
// Browser dieselbe Uhrzeit sehen, ohne die Uhr zu verstellen.

const DB = process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test';

/** Zeitzone, in der es gerade `hour` Uhr ist (Minuten wie in echt) */
export function zoneForHour(hour: number, now = new Date()): string {
	let off = (((hour - now.getUTCHours()) % 24) + 24) % 24;
	if (off > 14) off -= 24;
	// Etc/GMT hat das Vorzeichen umgekehrt: Etc/GMT-3 = UTC+3
	return off === 0 ? 'Etc/UTC' : `Etc/GMT${off > 0 ? '-' : '+'}${Math.abs(off)}`;
}

function offsetMinutes(tz: string, at = new Date()): number {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone: tz,
		hourCycle: 'h23',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit'
	}).formatToParts(at);
	const v = (t: string) => Number(parts.find((p) => p.type === t)!.value);
	const local = Date.UTC(v('year'), v('month') - 1, v('day'), v('hour'), v('minute'));
	return Math.round((local - Math.floor(at.getTime() / 60000) * 60000) / 60000);
}

export function clock(tz: string) {
	const off = offsetMinutes(tz);
	const localNow = new Date(Date.now() + off * 60000);
	/** Datum (YYYY-MM-DD) in der Familie, `offset` Tage ab heute */
	const day = (offset: number) => {
		const d = new Date(localNow);
		d.setUTCDate(d.getUTCDate() + offset);
		return d.toISOString().slice(0, 10);
	};
	/** Zeitpunkt in der Familie */
	const at = (offset: number, hour: number, minute = 0) =>
		new Date(Date.parse(`${day(offset)}T00:00:00Z`) + (hour * 60 + minute - off) * 60000);
	/** Uhrzeit HH:MM in der Familie, `minutes` ab jetzt */
	const hm = (minutes: number) => {
		const d = new Date(localNow.getTime() + minutes * 60000);
		return d.toISOString().slice(11, 16);
	};
	return { day, at, hm, now: hm(0) };
}

export type Seeded = { familyId: string; members: Record<string, string> };

/** Tageszeit der Aufnahme: bestimmt Morgenplan, Abendroutine und Ampel */
export type SceneKind = 'frueh' | 'morgen' | 'tag' | 'nachmittag' | 'abend' | 'nacht';

/** Familie mit Mama (PIN 1111), Lina (10, Schulkind) und Ben (5, PIN 1234) */
export async function sceneFamily(
	browser: Browser,
	family: string,
	tz: string,
	fill: boolean,
	scene: SceneKind = 'tag'
): Promise<{ parent: Page; seeded: Seeded }> {
	const parent = await createFamily(browser, {
		name: 'Mama',
		email: `shots-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.test`,
		password: 'sehr-geheim-123',
		family
	});
	await addChild(parent, 'Lina');
	await addChild(parent, 'Ben', '1234');
	await setOwnPin(parent, 'Mama', '1111');
	await parent.goto('/app/shopping');
	await parent.goto('/app/calendar');
	const sql = postgres(DB, { onnotice: () => {} });
	const [row] =
		await sql`select id from families where name = ${family} order by created_at desc limit 1`;
	const f = row.id as string;
	const list = await sql`select id, display_name from members where family_id = ${f}`;
	const members = Object.fromEntries(list.map((x) => [x.display_name as string, x.id as string]));
	const { day } = clock(tz);
	await sql`update families set timezone = ${tz}, state = 'DE-HE' where id = ${f}`;
	await sql`update members set birthday = ${`2016-${day(9).slice(5)}`} where id = ${members.Lina}`;
	await sql`update members set birthday = '2021-03-14' where id = ${members.Ben}`;
	if (fill) await fillAll(sql, f, members, tz, scene);
	await sql.end();
	return { parent, seeded: { familyId: f, members } };
}

async function fillAll(
	sql: postgres.Sql,
	f: string,
	m: Record<string, string>,
	tz: string,
	scene: SceneKind
) {
	const { day, at, hm } = clock(tz);
	await sql`update families set location_name = 'Bad Homburg, Hessen', latitude = 50.23, longitude = 8.62,
		offers_zip = '61348', pollen_region = 92 where id = ${f}`;

	// Einkauf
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
			values (${f}, ${list.id as string}, ${name}, ${quantity}, ${category}, ${checked}, ${checked ? new Date() : null}, ${m.Mama})`;
	}
	await sql`insert into pantry_items (family_id, name, quantity, expires_on, added_by_member_id) values
		(${f}, 'Hackfleisch', '500 g', ${day(1)}, ${m.Mama}),
		(${f}, 'Sahne', null, ${day(0)}, ${m.Mama}),
		(${f}, 'Joghurt', '4', ${day(6)}, ${m.Mama})`;

	// Aufgaben, Punkte, Belohnungen, Garten, Glas, Wer ist dran
	const chores: [string, string, number, string, string, string[], boolean][] = [
		['Zähne putzen', '🪥', 2, 'daily', 'each', [m.Lina, m.Ben], true],
		['Tisch decken', '🍽️', 5, 'daily', 'rotating', [m.Lina, m.Ben], false],
		['Zimmer aufräumen', '🧸', 10, 'weekly', 'each', [m.Lina, m.Ben], false],
		['Blumen gießen', '🪴', 5, 'weekly', 'anyone', [], false],
		['Müll rausbringen', '🗑️', 5, 'daily', 'anyone', [], false]
	];
	const choreIds: string[] = [];
	for (const [title, icon, points, recurrence, assignment, assignees, habit] of chores) {
		const [c] =
			await sql`insert into chores (family_id, title, icon, points, recurrence, assignment, assignee_ids, habit, habit_since)
			values (${f}, ${title}, ${icon}, ${points}, ${recurrence}, ${assignment}, ${assignees}, ${habit}, ${habit ? day(-20) : null}) returning id`;
		choreIds.push(c.id as string);
	}
	await sql`insert into chore_completions (family_id, chore_id, period_key, slot, member_id, done_on, points)
		values (${f}, ${choreIds[0]}, ${day(0)}, ${m.Lina}, ${m.Lina}, ${day(0)}, 2)`;
	for (let i = 1; i <= 18; i++) {
		await sql`insert into chore_completions (family_id, chore_id, period_key, slot, member_id, done_on, points)
			values (${f}, ${choreIds[0]}, ${day(-i)}, ${m.Lina}, ${m.Lina}, ${day(-i)}, 2)`;
	}
	for (const [who, pts] of [
		['Lina', 42],
		['Ben', 27]
	] as const) {
		await sql`insert into points_ledger (family_id, member_id, delta, kind, reason) values (${f}, ${m[who]}, ${pts}, 'adjust', 'Start')`;
	}
	for (const [title, icon, cost] of [
		['Kinoabend', '🎬', 50],
		['30 Min. Tablet', '🎮', 20],
		['Eis essen gehen', '🍦', 35]
	] as const) {
		await sql`insert into rewards (family_id, title, icon, cost) values (${f}, ${title}, ${icon}, ${cost})`;
	}
	await sql`insert into family_jars (family_id, title, icon, goal, bonus) values (${f}, 'Ausflug in den Kletterpark', '🧗', 300, 20)`;
	await sql`insert into turns (family_id, title, icon, member_ids, idx, changed_on) values
		(${f}, 'Vorne sitzen', '🚗', ${[m.Lina, m.Ben]}, 0, ${day(0)}),
		(${f}, 'Gute-Nacht-Geschichte aussuchen', '📖', ${[m.Ben, m.Lina]}, 1, ${day(0)})`;

	// Kalender
	const [cal] = await sql`select id from calendars where family_id = ${f} limit 1`;
	const events: [string, Date, Date, string[], string | null][] = [
		['Schwimmkurs', at(0, 16, 30), at(0, 17, 30), [m.Lina], 'Hallenbad'],
		['Elternabend', at(0, 19, 30), at(0, 21, 0), [m.Mama], 'Grundschule'],
		['Kita-Sommerfest', at(0, 10, 0), at(0, 12, 0), [m.Ben, m.Mama], 'Kita Sonnenschein'],
		['Fußballtraining', at(1, 17), at(1, 18, 30), [m.Ben], 'Sportplatz'],
		['Zahnarzt', at(2, 9, 15), at(2, 10), [m.Ben, m.Mama], null],
		['Oma & Opa kommen', at(4, 15), at(4, 19), [], null],
		['Laternenumzug', at(-365, 17), at(-365, 18), [m.Ben], null]
	];
	for (const [title, start, end, who, location] of events) {
		await sql`insert into events (family_id, calendar_id, title, start_at, end_at, member_ids, location)
			values (${f}, ${cal.id as string}, ${title}, ${start}, ${end}, ${who}, ${location})`;
	}
	await sql`insert into events (family_id, calendar_id, title, all_day, start_date, end_date, start_at, end_at)
		values (${f}, ${cal.id as string}, 'Schulfrei', true, ${day(3)}, ${day(4)}, ${at(3, 0)}, ${at(4, 0)})`;

	// Essen, Rezeptbuch
	for (const [i, slot, title, icon] of [
		[0, 'dinner', 'Spaghetti Bolognese', '🍝'],
		[0, 'lunch', 'Linsensuppe', '🥣'],
		[1, 'dinner', 'Gemüsecurry', '🍛'],
		[2, 'lunch', 'Pfannkuchen', '🥞'],
		[2, 'dinner', 'Ofenkartoffeln', '🥔'],
		[3, 'dinner', 'Pizza', '🍕']
	] as const) {
		await sql`insert into meals (family_id, date, slot, title, icon) values (${f}, ${day(i)}, ${slot}, ${title}, ${icon})`;
	}
	await sql`insert into dishes (family_id, name, icon, ingredients, servings, minutes, steps) values
		(${f}, 'Spaghetti Bolognese', '🍝', ${['500 g Spaghetti', '500 g Hackfleisch', '1 Dose Tomaten', '1 Zwiebel']}, 4, 40,
			${['Zwiebel würfeln und anbraten.', 'Hackfleisch dazu, krümelig braten.', 'Tomaten dazu, 20 Minuten köcheln.', 'Spaghetti kochen und servieren.']}),
		(${f}, 'Pfannkuchen', '🥞', ${['250 g Mehl', '3 Eier', '500 ml Milch']}, 4, 25, ${['Teig rühren.', 'Portionsweise ausbacken.']})`;

	// Besondere Tage, Müll, Pinnwand, Fristen
	await sql`insert into countdowns (family_id, title, icon, date, kind) values
		(${f}, 'Sommerurlaub', '🏖️', ${day(38)}, 'once'),
		(${f}, 'Oma Helga', '🎂', ${`1954-${day(16).slice(5)}`}, 'birthday')`;
	await sql`insert into waste_rules (family_id, type, start_date, interval_weeks) values
		(${f}, 'rest', ${day(1)}, 2), (${f}, 'bio', ${day(3)}, 1), (${f}, 'paper', ${day(8)}, 4)`;
	await sql`insert into posts (family_id, author_member_id, text, color, pinned) values
		(${f}, ${m.Mama}, 'Schlüssel liegt beim Nachbarn – ich bin um 18 Uhr zurück.', 'yellow', true),
		(${f}, ${m.Lina}, 'Bitte Turnbeutel waschen!', 'pink', false),
		(${f}, ${m.Mama}, 'Freitag Ausflug in den Zoo 🦒', 'blue', false)`;
	await sql`insert into deadlines (family_id, title, icon, due, member_id, note) values
		(${f}, 'Reisepass Lina', '🛂', ${day(20)}, ${m.Lina}, 'Termin beim Bürgerbüro'),
		(${f}, 'TÜV Auto', '🚗', ${day(5)}, null, null),
		(${f}, 'Kita-Vertrag kündigen', '📄', ${day(-2)}, ${m.Ben}, null)`;

	// Orga: Brief, Bringen/Abholen, Mitbringen
	await sql`insert into letter_scans (family_id, created_by, title, summary, proposals) values
		(${f}, ${m.Mama}, 'Elternbrief Wandertag', 'Am Freitag ist Wandertag. Bitte Rucksack, Trinkflasche und Regenjacke mitgeben. Rückmeldung bis Mittwoch.',
		${sql.json([
			{
				id: 'e1',
				kind: 'event',
				title: 'Wandertag',
				date: day(2),
				start: '08:00',
				end: '13:00',
				memberId: m.Lina
			},
			{ id: 'p1', kind: 'pack', title: 'Trinkflasche', date: day(2), memberId: m.Lina },
			{
				id: 'd1',
				kind: 'deadline',
				title: 'Rückmeldung Wandertag',
				date: day(1),
				memberId: m.Lina
			}
		])})`;
	for (let wd = 1; wd <= 5; wd++) {
		await sql`insert into escort_plan (member_id, family_id, weekday, kind, escort_id, time) values
			(${m.Ben}, ${f}, ${wd}, 'bring', ${m.Mama}, '07:45'),
			(${m.Ben}, ${f}, ${wd}, 'pick', ${m.Mama}, '15:00')`;
	}
	await sql`insert into pack_rules (family_id, member_id, weekdays, item, icon) values
		(${f}, ${m.Lina}, ${[1, 2, 3, 4, 5]}, 'Turnbeutel', '🎽')`;

	// Morgen und Abend: Zeiten relativ zu jetzt, damit die passende Tageszeit sichtbar ist
	const morning = scene === 'morgen';
	const leave = morning ? hm(40) : '07:40';
	await sql`insert into morning_plans (member_id, family_id, leave_times, travel_minutes, steps) values
		(${m.Lina}, ${f}, ${Array(7).fill(leave)}, 15, ${sql.json([
			{ id: 's1', icon: '👕', label: 'Anziehen' },
			{ id: 's2', icon: '🥣', label: 'Frühstück' },
			{ id: 's3', icon: '🪥', label: 'Zähne putzen' },
			{ id: 's4', icon: '🎒', label: 'Ranzen' }
		])}),
		(${m.Ben}, ${f}, ${Array(7).fill(morning ? hm(55) : '07:55')}, 10, ${sql.json([
			{ id: 's1', icon: '👕', label: 'Anziehen' },
			{ id: 's2', icon: '🥣', label: 'Frühstück' },
			{ id: 's3', icon: '👟', label: 'Schuhe' }
		])})`;
	const steps = sql.json([
		{ id: 'e1', icon: '🛁', label: 'Waschen' },
		{ id: 'e2', icon: '🪥', label: 'Zähne putzen' },
		{ id: 'e3', icon: '👕', label: 'Schlafanzug' },
		{ id: 'e4', icon: '📖', label: 'Vorlesen' }
	]);
	const evening = scene === 'abend';
	const early = scene === 'frueh';
	await sql`update members set bedtime = ${evening ? hm(25) : '19:30'} where id = ${m.Ben}`;
	await sql`update members set bedtime = ${evening ? hm(70) : '20:30'} where id = ${m.Lina}`;
	await sql`insert into evening_plans (member_id, family_id, steps, lead_minutes, wake_times, yellow_minutes) values
		(${m.Ben}, ${f}, ${steps}, 60, ${Array(7).fill(early ? hm(10) : '06:30')}, 15),
		(${m.Lina}, ${f}, ${steps}, 90, ${Array(7).fill(early ? hm(50) : '07:00')}, 15)`;

	// Gesundheit
	await sql`insert into medications (family_id, member_id, name, dose, times, start_on, end_on) values
		(${f}, ${m.Ben}, 'Amoxicillin', '5 ml', ${['08:00', '19:00']}, ${day(-2)}, ${day(5)})`;
	await sql`insert into medications (family_id, member_id, name, dose, as_needed, start_on) values
		(${f}, ${m.Lina}, 'Ibuprofen-Saft', '7,5 ml', true, ${day(-10)})`;
	await sql`insert into vaccinations (family_id, member_id, name, given_on, due_on) values
		(${f}, ${m.Ben}, 'Masern-Mumps-Röteln', '2022-04-01', null),
		(${f}, ${m.Lina}, 'Tetanus-Diphtherie-Keuchhusten', '2021-05-10', ${day(12)})`;
	await sql`insert into checkups (family_id, member_id, code, done_on) values (${f}, ${m.Ben}, 'U8', '2025-03-20')`;
	await sql`insert into health_contacts (family_id, kind, name, phone, position) values
		(${f}, 'parent', 'Mama', '0170 1234567', 0),
		(${f}, 'doctor', 'Dr. Sommer (Kinderarzt)', '06172 123456', 1)`;
	await sql`update members set pollen_allergies = ${['Birke', 'Graeser']}, health_notes = 'Erdnussallergie' where id = ${m.Lina}`;

	// Unterwegs: Pakete, Stundenplan
	await sql`insert into parcels (family_id, carrier, number, label, status, status_text, added_by_member_id) values
		(${f}, 'dhl', '00340434161234567890', 'Laufschuhe Lina', 'out', 'In Zustellung', ${m.Mama}),
		(${f}, 'hermes', 'H1000000000000000001', 'Bastelset', 'transit', 'Im Paketzentrum', ${m.Mama})`;
	const lessons: [string, string, number, string][] = [
		['08:00', '08:45', 1, 'Deutsch'],
		['08:50', '09:35', 2, 'Mathe'],
		['09:55', '10:40', 3, 'Sport'],
		['10:45', '11:30', 4, 'Sachunterricht'],
		['11:45', '12:30', 5, 'Englisch']
	];
	for (const d of [0, 1, 2]) {
		for (const [start, end, period, subject] of lessons) {
			const cancelled = d === 0 && period === 3;
			await sql`insert into school_lessons (member_id, family_id, day, key, start, "end", period, subject, room, status, note) values
				(${m.Lina}, ${f}, ${day(d)}, ${`${period}`}, ${start}, ${end}, ${period}, ${subject}, ${'R 12'}, ${cancelled ? 'cancelled' : 'normal'}, ${cancelled ? 'Fällt aus' : null})`;
		}
	}

	// Familie: Abstimmung, Ausflüge, Wünsche, Sprachnachricht, Fotos
	const [poll] = await sql`insert into polls (family_id, question, options, created_by) values
		(${f}, 'Was essen wir am Samstag?', ${['Pizza', 'Nudeln', 'Pfannkuchen']}, ${m.Mama}) returning id`;
	await sql`insert into poll_votes (poll_id, member_id, choice) values (${poll.id as string}, ${m.Mama}, 0)`;
	await sql`insert into outings (family_id, title, place, setting, start_on, end_on, fans, added_by) values
		(${f}, 'Weihnachtsmarkt', 'Altstadt', 'outdoor', ${day(-1)}, ${day(4)}, ${[m.Lina, m.Ben]}, ${m.Mama}),
		(${f}, 'Hallenbad', 'Taunus-Therme', 'indoor', null, null, ${[m.Ben]}, ${m.Mama}),
		(${f}, 'Zoo', null, 'outdoor', null, null, ${[]}, ${m.Mama})`;
	await sql`insert into wishes (family_id, member_id, title, note, favorite, reserved_by) values
		(${f}, ${m.Lina}, 'Fahrrad', 'Größe 20 Zoll', true, ${m.Mama}),
		(${f}, ${m.Lina}, 'Einhorn-Kuscheltier', null, false, null),
		(${f}, ${m.Ben}, 'Feuerwehrauto', null, true, null)`;
	await sql`insert into gift_ideas (family_id, for_member_id, by_member_id, title) values
		(${f}, ${m.Lina}, ${m.Mama}, 'Puzzle mit Einhorn')`;
	const webm = new Uint8Array(2052).fill(7);
	webm.set([0x1a, 0x45, 0xdf, 0xa3]);
	await sql`insert into voice_messages (family_id, from_member_id, from_device, to_member_id, mime, duration_ms, data) values
		(${f}, ${m.Mama}, false, null, 'audio/webm', 6400, ${webm}),
		(${f}, ${m.Ben}, true, ${m.Mama}, 'audio/webm', 3100, ${webm})`;
	const jpg = readFileSync(new URL('../e2e/fixtures/foto-strand.jpg', import.meta.url));
	for (const offset of [-365, -730, -40, -3]) {
		await sql`insert into photos (family_id, source, mime, taken_at, data, thumb)
			values (${f}, 'upload', 'image/jpeg', ${at(offset, 12)}, ${jpg}, ${jpg})`;
	}

	await fillTabletAreas(sql, f, m, tz);
}

/** Viel Inhalt für die Tablet-Bereiche: lange Titel, volle Tage, alle Pflanzen-Stufen */
async function fillTabletAreas(
	sql: postgres.Sql,
	f: string,
	m: Record<string, string>,
	tz: string
) {
	const { day, at } = clock(tz);
	const [cal] = await sql`select id from calendars where family_id = ${f} limit 1`;
	const events: [string, Date, Date, string[]][] = [
		[
			'Geburtstagsfeier bei Paul im Indoor-Spielplatz Kletterwald',
			at(0, 14, 30),
			at(0, 17),
			[m.Ben]
		],
		['Klavierstunde', at(0, 18), at(0, 18, 45), [m.Lina]],
		['Weihnachtsfeier der Theater-AG mit Aufführung', at(1, 15), at(1, 17), [m.Lina, m.Mama]]
	];
	for (const [title, start, end, who] of events) {
		await sql`insert into events (family_id, calendar_id, title, start_at, end_at, member_ids)
			values (${f}, ${cal.id as string}, ${title}, ${start}, ${end}, ${who})`;
	}

	// Aufgaben mit langen Titeln und eine Gewohnheit in jeder Stufe
	const chores: [string, string, number, string, string[], boolean][] = [
		['Hausaufgaben im Mathe-Arbeitsheft erledigen', '📚', 5, 'each', [m.Lina], false],
		['Hamster füttern', '🐹', 2, 'each', [m.Lina], false],
		['Spülmaschine ausräumen', '🫧', 5, 'anyone', [], false],
		['Bett machen', '🛏️', 2, 'each', [m.Lina, m.Ben], true]
	];
	for (const [title, icon, points, assignment, assignees, habit] of chores) {
		const [c] =
			await sql`insert into chores (family_id, title, icon, points, recurrence, assignment, assignee_ids, habit, habit_since)
			values (${f}, ${title}, ${icon}, ${points}, 'daily', ${assignment}, ${assignees}, ${habit}, ${habit ? day(-50) : null}) returning id`;
		if (!habit) continue;
		const id = c.id as string;
		for (let i = 1; i <= 45; i++) {
			await sql`insert into chore_completions (family_id, chore_id, period_key, slot, member_id, done_on, points)
				values (${f}, ${id}, ${day(-i)}, ${m.Lina}, ${m.Lina}, ${day(-i)}, 0)`;
		}
		await sql`insert into habit_plants (chore_id, member_id, family_id, bloomed_on) values (${id}, ${m.Lina}, ${f}, ${day(-5)})`;
		for (let i = 1; i <= 12; i++) {
			await sql`insert into chore_completions (family_id, chore_id, period_key, slot, member_id, done_on, points)
				values (${f}, ${id}, ${day(-i)}, ${m.Ben}, ${m.Ben}, ${day(-i)}, 2)`;
		}
	}
	for (const [title, icon, cost] of [
		['Freund oder Freundin zum Übernachten einladen', '🏕️', 80],
		['Ausflug ins Schwimmbad mit Rutsche', '🏊', 120]
	] as const) {
		await sql`insert into rewards (family_id, title, icon, cost) values (${f}, ${title}, ${icon}, ${cost})`;
	}

	// Essen mit Rezept: am Tablet erscheint dann „Rezept“
	await sql`update meals set dish_id = d.id from dishes d
		where meals.family_id = ${f} and d.family_id = ${f} and d.name = meals.title`;

	// Familie: lange Wünsche, abgeschlossene Abstimmung, Ausflug mit langem Namen
	await sql`insert into wishes (family_id, member_id, title, note, favorite) values
		(${f}, ${m.Ben}, 'Lego-Feuerwache mit Drehleiter und Blaulicht', null, false),
		(${f}, ${m.Lina}, 'Buch: Die Schule der magischen Tiere, Band 14', 'Taschenbuch', false),
		(${f}, ${m.Lina}, 'Inliner', 'Größe 34–37, verstellbar', false)`;
	const [done] =
		await sql`insert into polls (family_id, question, options, created_by, closed_at) values
		(${f}, 'Welcher Film am Freitag?', ${['Paddington', 'Die Eiskönigin']}, ${m.Mama}, ${new Date()}) returning id`;
	await sql`insert into poll_votes (poll_id, member_id, choice) values
		(${done.id as string}, ${m.Mama}, 0), (${done.id as string}, ${m.Lina}, 1), (${done.id as string}, ${m.Ben}, 1)`;
	await sql`insert into outings (family_id, title, place, setting, fans, added_by) values
		(${f}, 'Wildpark mit Streichelzoo und Abenteuerspielplatz', 'Alte Fasanerie, Hanau', 'outdoor', ${[m.Lina]}, ${m.Mama})`;

	// Schule: Stundenplan von WebUntis (gerade abgeglichen, damit nichts nachlädt)
	const [untis] =
		await sql`insert into untis_accounts (family_id, server, school, school_name, username, password, synced_at)
		values (${f}, 'demo.webuntis.com', 'demo-schule', 'Grundschule am Park', 'eltern', 'x', ${new Date()}) returning id`;
	await sql`insert into untis_links (member_id, family_id, account_id, element_type, element_id, element_name)
		values (${m.Lina}, ${f}, ${untis.id as string}, 5, 1, 'Lina')`;
	// Unterwegs: Haltestelle (Abfahrten kommen vom Test-Fahrplan)
	await sql`insert into transit_stops (family_id, stop_id, name, label, walk_minutes)
		values (${f}, 'de-DELFI_de:01234:5678', 'Lindenplatz', 'Schulbus', 4)`;
}
