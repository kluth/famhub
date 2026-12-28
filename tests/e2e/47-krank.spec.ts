import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import {
	TABLET,
	addChild,
	berlinTime,
	createFamily,
	newPage,
	pairTablet,
	setOwnPin
} from './helpers';
import { assigneesFor } from '../../src/lib/chores/schedule';

/**
 * Wer krank ist, fehlt überall (P7): Wer-ist-dran überspringt, eine Aufgabe übernimmt jemand
 * mit Bonus, Termine zeigen „fällt aus“, die Krank-Hilfe hat Krankmeldung und Kontakte,
 * und „Ben geht heute nicht zum Fußball“ sagt einen einzelnen Termin ab.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama Krank',
	email: 'mama.krank@example.test',
	password: 'gute-besserung-lina-1',
	family: 'Familie Schniefnase'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
const berlinDay = (offset = 0) =>
	new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(
		new Date(Date.now() + offset * 86_400_000)
	);

let mama: Page;
let tablet: Page;
let familyId = '';
const ids: Record<string, string> = {};

test.beforeAll(async ({ browser }) => {
	test.setTimeout(90_000);
	mama = await createFamily(browser, MAMA);
	await setOwnPin(mama, MAMA.name, '1470');
	await addChild(mama, 'Lina');
	await addChild(mama, 'Ben');
	tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
	const rows = await sql<{ id: string; family_id: string; display_name: string }[]>`
		select m.id, m.family_id, m.display_name from members m
		join families f on f.id = m.family_id where f.name = ${MAMA.family}`;
	familyId = rows[0].family_id;
	for (const r of rows) ids[r.display_name] = r.id;
	const [papa] = await sql<{ id: string }[]>`
		insert into members (family_id, role, display_name, avatar, color)
		values (${familyId}, 'parent', 'Papa', '🧔', '#2563eb') returning id`;
	ids.Papa = papa.id;

	const today = berlinDay();
	// Aufgabe reihum – so sortiert, dass heute Lina dran wäre
	const rule = {
		recurrence: 'daily' as const,
		weekdays: [],
		assignment: 'rotating' as const,
		assigneeIds: [ids.Lina, ids.Ben]
	};
	const order = assigneesFor(rule, today)[0] === ids.Lina ? rule.assigneeIds : [ids.Ben, ids.Lina];
	await sql`insert into chores (family_id, title, icon, points, recurrence, assignment, assignee_ids)
		values (${familyId}, 'Tisch decken', '🍽️', 3, 'daily', 'rotating', ${order}::uuid[])`;
	await sql`insert into turns (family_id, title, icon, member_ids, idx, changed_on)
		values (${familyId}, 'Vorne sitzen', '🚗', ${[ids.Lina, ids.Ben]}::uuid[], 0, ${today})`;
	// Der eigene Kalender entsteht beim ersten Öffnen
	await mama.goto('/app/calendar');
	const [cal] = await sql<{ id: string }[]>`
		select id from calendars where family_id = ${familyId} limit 1`;
	await sql`insert into events (family_id, calendar_id, title, start_at, end_at, member_ids)
		values (${familyId}, ${cal.id}, 'Schwimmen', ${berlinTime('16:00')}, ${berlinTime('17:00')}, ${[ids.Lina]}::uuid[]),
			(${familyId}, ${cal.id}, 'Fußball', ${berlinTime('17:00')}, ${berlinTime('18:00')}, ${[ids.Ben]}::uuid[])`;
});

test.afterAll(async () => {
	await sql.end();
});

test('Lina krank eintragen: Kontakte, Krankmeldung, wer bleibt zu Hause', async () => {
	await mama.goto('/app/escort');
	const help = mama.getByTestId('sick-help');
	await help.getByText('Kontakte je Kind').click();
	await mama.getByLabel('Kind', { exact: true }).last().selectOption({ label: 'Lina' });
	await mama.getByLabel('Name', { exact: true }).fill('Grundschule am Park');
	await mama.getByLabel('E-Mail (für die Krankmeldung)').fill('sekretariat@schule.example');
	await mama.getByRole('button', { name: 'Kontakt speichern' }).click();
	await expect(mama.getByText('Kontakt gespeichert.')).toBeVisible();

	const absences = mama.getByTestId('escort-absences');
	await absences.getByLabel('Wer fällt aus?').selectOption({ label: 'Lina' });
	await absences.getByLabel('Grund').selectOption('sick');
	await absences.getByRole('button', { name: 'Eintragen' }).click();
	await expect(absences.getByTestId('absence')).toContainText('Lina');

	const current = help.getByTestId('sick-current');
	await expect(current).toContainText('Lina');
	await expect(current.getByTestId('stay-home')).toContainText('Vorschlag:');
	const mail = current.getByTestId('sick-mail');
	await expect(mail).toHaveAttribute(
		'href',
		/^mailto:sekretariat@schule\.example\?subject=Krankmeldung%20Lina/
	);
	await expect(current.getByTestId('sick-excuse')).toHaveValue(
		/Fehlen von Lina .* wegen Krankheit/
	);

	await current.getByLabel('Zu Hause bleibt').selectOption({ label: 'Papa' });
	await current.getByRole('button', { name: 'Vermerken' }).click();
	await expect(mama.getByText('Vermerkt – zählt für die Kinderkrankentage.')).toBeVisible();
	await expect(help.getByTestId('sick-days')).toContainText(/Papa: \d von 15/);
});

test('Lina fehlt überall: Termin fällt aus, Ben ist vorne dran und springt ein', async () => {
	await mama.goto('/app/calendar');
	const swim = mama.getByTestId('event').filter({ hasText: 'Schwimmen' });
	await expect(swim.getByTestId('event-away-note')).toHaveText('Fällt aus');

	await mama.goto('/app/turns');
	await expect(mama.getByTestId('turn-who')).toContainText('Ben');
	await expect(mama.getByTestId('turn-skipped')).toContainText('Lina fehlt heute');

	await mama.goto('/app/chores');
	const chore = mama.getByTestId('today-Tisch decken');
	await expect(chore.getByTestId('stand-in')).toContainText('für Lina eingesprungen ⭐+2');
	await chore.getByRole('button', { name: 'Erledigt von Ben' }).click();
	await expect
		.poll(
			async () =>
				(
					await sql<{ delta: number; reason: string }[]>`
						select delta, reason from points_ledger where member_id = ${ids.Ben}`
				).map((r) => `${r.delta} ${r.reason}`),
			{ timeout: 10_000 }
		)
		.toEqual(['5 🍽️ Tisch decken (für Lina eingesprungen)']);
});

test('„Ben geht heute nicht zum Fußball“ sagt nur diesen Termin ab', async () => {
	await sql`update families set voice_enabled = true where id = ${familyId}`;
	await sql`update devices set active_member_id = ${ids[MAMA.name]}, active_member_via = 'pin',
		active_member_expires_at = now() + interval '5 minutes' where family_id = ${familyId}`;
	const res = await tablet.request.post('/kiosk/voice', {
		data: { text: 'Ben geht heute nicht zum Fußball' }
	});
	const reply = (await res.json()) as { say: string };
	expect(reply.say).toBe('Okay, Ben fällt heute bei „Fußball“ aus. Steht so im Kalender.');
	const skips = await sql<
		{ member_id: string }[]
	>`select member_id from event_skips where family_id = ${familyId}`;
	expect(skips.map((s) => s.member_id)).toEqual([ids.Ben]);

	await mama.goto('/app/calendar');
	await mama.getByTestId('event').filter({ hasText: 'Fußball' }).click();
	const away = mama.getByTestId('event-away');
	await away.getByRole('button', { name: 'Doch dabei' }).click();
	await expect(mama.getByText('Ist wieder dabei.')).toBeVisible();
	expect(await sql`select 1 from event_skips where family_id = ${familyId}`).toHaveLength(0);

	const turn = await tablet.request.post('/kiosk/voice', {
		data: { text: 'Wer ist dran mit vorne sitzen?' }
	});
	expect(((await turn.json()) as { say: string }).say).toContain('Lina fehlt heute.');
});
