import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { addChild, createFamily, newPage, pairTablet, TABLET } from './helpers';

/**
 * Sprache überall, Teil B: Verträge, Steuer-Mappe, Babysitter-Stunden, Belastung, Anlässe,
 * Meilensteine und Garplan – was bisher nur per Antippen ging, geht jetzt auch per Sprache.
 */
const PAPA = {
	name: 'Papa',
	email: 'papa.sprache-b@example.test',
	password: 'sprache-ueberall-110-b',
	family: 'Familie Sprachrohr B'
};

const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
test.afterAll(async () => {
	await sql.end();
});

let tablet: Page;
let familyId: string;

async function say(text: string) {
	const res = await tablet.request.post('/kiosk/voice', { data: { text } });
	expect(res.ok()).toBe(true);
	return ((await res.json()) as { say: string }).say;
}

async function signIn(id: string | null) {
	await sql`update devices set active_member_id = ${id}, active_member_via = 'pin',
		active_member_expires_at = now() + interval '5 minutes' where family_id = ${familyId}`;
}

test('Verwaltung, Familie und Feste per Sprache', async ({ browser }) => {
	test.setTimeout(120_000);
	const papa = await createFamily(browser, PAPA);
	await addChild(papa, 'Lina');
	const [fam] = await sql<{ id: string }[]>`select id from families where name = ${PAPA.family}`;
	familyId = fam.id;
	await sql`update families set voice_enabled = true where id = ${familyId}`;
	const people = await sql<{ id: string; display_name: string }[]>`
		select id, display_name from members where family_id = ${familyId}`;
	const id = (n: string) => people.find((p) => p.display_name === n)?.id ?? '';
	tablet = await newPage(browser, TABLET);
	await pairTablet(papa, tablet);

	await sql`insert into contracts (family_id, name, kind, amount_cents, every_months, ends_on, notice_days, renew_months)
		values (${familyId}, 'Fitnessstudio', 'membership', 3000, 1, ((now() at time zone 'Europe/Berlin')::date + 40)::text, 30, 12),
		       (${familyId}, 'Streaming', 'subscription', 999, 1, null, 0, 0)`;
	await sql`insert into sitter_shifts (family_id, name, start_at, end_at, rate_cents)
		values (${familyId}, 'Jule', now() - interval '3 hours', now() - interval '1 hour', 1200)`;
	await sql`insert into occasions (family_id, person, title, date, rsvp, gift)
		values (${familyId}, 'Mila', '7. Geburtstag', ((now() at time zone 'Europe/Berlin')::date + 5)::text, 'open', 'Puzzle')`;
	const [party] = await sql<{ id: string }[]>`
		insert into parties (family_id, title, day) values (${familyId}, 'Silvesteressen', ((now() at time zone 'Europe/Berlin')::date + 3)::text)
		returning id`;
	await sql`insert into party_courses (party_id, position, course, dish, ready_at, cook_minutes, oven_minutes, oven_temp)
		values (${party.id}, 0, 'Hauptgang', 'Braten', '19:00', 180, 120, 170)`;

	// Ohne Anmeldung: Verwaltung nur für Eltern, Anlässe und Garplan für alle
	await signIn(null);
	expect(await say('Was fehlt noch für die Steuer?')).toContain('Mama oder Papa');
	expect(await say('Zu welchen Geburtstagen sind wir eingeladen?')).toMatch(
		/7\. Geburtstag von Mila – noch zusagen, Geschenk: Puzzle/
	);
	expect(await say('Wann muss der Braten in den Ofen?')).toMatch(
		/Silvesteressen in 3 Tagen .*um 16 Uhr Braten anfangen, um 17 Uhr Braten in den Ofen bei 170°, um 19 Uhr Braten servieren/
	);

	await signIn(id('Papa'));
	expect(await say('Welche Verträge müssen wir bald kündigen?')).toMatch(
		/Kündigen bis: Fitnessstudio in 10 Tagen.*2 Verträge laufen, zusammen 39,99 Euro im Monat/
	);
	expect(await say('Was fehlt noch für die Steuer?')).toContain(
		'Es fehlt noch: Lohnsteuerbescheinigung'
	);
	// Die Schicht lag vor 1–3 Stunden: in den ersten Stunden eines Monats zählt sie zum Vormonat
	const monthStart = await sql<{ fresh: boolean }[]>`
		select (now() at time zone 'Europe/Berlin') - interval '3 hours'
			< date_trunc('month', now() at time zone 'Europe/Berlin') as fresh`;
	if (!monthStart[0].fresh) {
		expect(await say('Wie viele Babysitter-Stunden hatten wir?')).toMatch(
			/Jule 2 Std\. für 24 Euro, offen 24 Euro/
		);
	}
	expect(await say('Wer hat diese Woche mehr zu tun?')).toContain('Die nächsten 7 Tage: Papa');

	// Aktionen: Vertrag gekündigt, Meilenstein eingetragen
	expect(await say('Fitnessstudio ist gekündigt')).toContain('Fitnessstudio ist gekündigt');
	const [c] = await sql<{ cancelled: boolean }[]>`
		select cancelled_at is not null as cancelled from contracts where family_id = ${familyId} and name = 'Fitnessstudio'`;
	expect(c.cancelled).toBe(true);
	expect(await say('Meilenstein: Lina kann Fahrrad fahren')).toContain('Linas Erfolge-Wand');
	const ms = await sql<{ title: string; member_id: string }[]>`
		select title, member_id from milestones where family_id = ${familyId}`;
	expect(ms).toHaveLength(1);
	expect(ms[0].member_id).toBe(id('Lina'));
	expect(ms[0].title.toLowerCase()).toContain('fahrrad');
});
