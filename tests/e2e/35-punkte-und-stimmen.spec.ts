import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { TABLET, addChild, createFamily, gotoReady, newPage, pairTablet } from './helpers';

/**
 * Jede Person behält ihre eigene Wahl: am Tablet zählt eine Stimme nur für die Person, die
 * sich gerade dafür gemeldet hat, und gleichzeitiges Tippen verliert nichts. Dazu Punkte fürs
 * Bringen und Abholen und für die fertige Abendroutine – jeweils nur einmal.
 */
test.describe.configure({ mode: 'serial' });

const PARENT = {
	name: 'Mama',
	email: 'mama.gerecht@example.test',
	password: 'jede-stimme-zaehlt-1',
	family: 'Familie Gerecht'
};

const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
const ORIGIN = `http://localhost:${process.env.E2E_PORT ?? 4174}`;
const ACTION = { origin: ORIGIN, 'x-sveltekit-action': 'true' };

let parent: Page;
let tablet: Page;
let familyId: string;
const ids: Record<string, string> = {};

const berlinToday = () =>
	new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date());

async function votes(pollId: string) {
	const rows = await sql<{ name: string; choice: number }[]>`
		select m.display_name as name, v.choice from poll_votes v
		join members m on m.id = v.member_id where v.poll_id = ${pollId} order by m.display_name`;
	return Object.fromEntries(rows.map((r) => [r.name, r.choice]));
}

async function points(name: string) {
	await parent.goto('/app/chores');
	return Number((await parent.getByTestId(`points-${name}`).textContent())!.replace(/\D/g, ''));
}

test.beforeAll(async ({ browser }) => {
	parent = await createFamily(browser, PARENT);
	await addChild(parent, 'Lina');
	await addChild(parent, 'Ben');
	tablet = await newPage(browser, TABLET);
	await pairTablet(parent, tablet);
	const rows = await sql<{ id: string; family_id: string; display_name: string }[]>`
		select m.id, m.family_id, m.display_name from members m
		join families f on f.id = m.family_id where f.name = ${PARENT.family}`;
	familyId = rows[0].family_id;
	for (const r of rows) ids[r.display_name] = r.id;
});

test.afterAll(async () => {
	await sql.end();
});

test('Abstimmen nacheinander am Tablet: keine Stimme überschreibt eine andere', async () => {
	await parent.goto('/app/family');
	await parent.getByLabel('Frage').fill('Wohin am Sonntag?');
	await parent.getByLabel('Antworten (eine je Zeile)').fill('Zoo\nSchwimmbad');
	await parent.getByRole('button', { name: 'Abstimmen lassen' }).click();
	await expect(parent.getByText('Abstimmung gestartet.')).toBeVisible();
	const [{ id: pollId }] = await sql<{ id: string }[]>`
		select id from polls where family_id = ${familyId}`;

	await gotoReady(tablet, '/kiosk/family?tab=polls');
	const poll = tablet.getByTestId('kiosk-poll');
	const ask = tablet.getByText('Wer stimmt ab? Tippe unten auf dein Bild 👇');

	await poll.getByRole('button', { name: /Zoo/ }).click();
	await expect(ask).toBeVisible();
	await tablet.getByTestId('member-Lina').click();
	await expect(poll).toContainText('Noch nicht abgestimmt: Mama, Ben');

	// Lina ist noch angemeldet – Ben tippt trotzdem gleich: das Tablet fragt neu
	await poll.getByRole('button', { name: /Schwimmbad/ }).click();
	await expect(ask).toBeVisible();
	await expect(tablet.getByText('Angemeldet:')).toBeHidden();
	await tablet.getByTestId('member-Ben').click();
	await expect(poll).not.toContainText('Ben');
	await expect.poll(() => votes(pollId)).toEqual({ Ben: 1, Lina: 0 });

	// Und noch einmal: auch Bens Anmeldung zählt nur für seine eine Stimme
	await poll.getByRole('button', { name: /Zoo/ }).click();
	await expect(ask).toBeVisible();
	expect(await votes(pollId)).toEqual({ Ben: 1, Lina: 0 });

	// Die offene Frage beantwortet Lina – ihre Stimme (Zoo) zählt, Bens bleibt
	await tablet.getByTestId('member-Lina').click();
	await expect.poll(() => votes(pollId)).toEqual({ Ben: 1, Lina: 0 });
	// Gleich danach noch einmal: auch dafür muss sie sich wieder melden
	await poll.getByRole('button', { name: /Schwimmbad/ }).click();
	await expect(ask).toBeVisible();
	await tablet.getByTestId('member-Lina').click();
	await expect.poll(() => votes(pollId)).toEqual({ Ben: 1, Lina: 1 });
});

test('Der Server zählt nur für die Person, die das Tablet gemeint hat', async () => {
	const [{ id: pollId }] = await sql<{ id: string }[]>`
		select id from polls where family_id = ${familyId}`;
	// Lina ist angemeldet (letzter Test) – eine Stimme „für Ben“ wird abgelehnt
	const res = await tablet.request.post('/kiosk/family?/vote', {
		form: { pollId, choice: '0', kioskAs: ids.Ben },
		headers: ACTION
	});
	const body = (await res.json()) as { type: string; data: string };
	expect(body.type).toBe('failure');
	expect(body.data).toContain('Gerade ist jemand anderes angemeldet');
	expect(await votes(pollId)).toEqual({ Ben: 1, Lina: 1 });
	// Ebenso, wenn das Tablet niemanden angemeldet glaubt
	const nobody = await tablet.request.post('/kiosk/family?/vote', {
		form: { pollId, choice: '0', kioskAs: '' },
		headers: ACTION
	});
	expect(((await nobody.json()) as { type: string }).type).toBe('failure');
	expect(await votes(pollId)).toEqual({ Ben: 1, Lina: 1 });
});

test('„Will ich mit“ gleichzeitig: beide bleiben drin', async () => {
	await parent.goto('/app/family#ausfluege');
	const outing = parent.locator('form[action="?/outing"]');
	await outing.getByLabel('Was?').fill('Kletterwald');
	await outing.getByRole('button', { name: 'Speichern' }).click();
	await expect(parent.getByText('Kletterwald').first()).toBeVisible();
	const [{ id }] = await sql<{ id: string }[]>`
		select id from outings where family_id = ${familyId}`;
	// Mama hat die Idee eingetragen und will schon mit. Ben am eigenen Handy gibt es nicht –
	// also tippen Mama (wieder raus) und Lina am Tablet (rein) im selben Moment, mehrmals
	for (let round = 0; round < 3; round++) {
		const replies = await Promise.all([
			parent.request.post('/app/family?/fan', { form: { id }, headers: ACTION }),
			tablet.request.post('/kiosk/family?/fan', {
				form: { id, kioskAs: ids.Lina },
				headers: ACTION
			})
		]);
		for (const r of replies) expect(await r.text()).toContain('"type":"success"');
		const [{ fans }] = await sql<{ fans: string[] }[]>`select fans from outings where id = ${id}`;
		// Jede Runde schaltet beide um – niemand geht verloren, niemand kommt doppelt dazu
		expect([...fans].sort()).toEqual((round % 2 === 0 ? [ids.Lina] : [ids.Mama]).sort());
	}
});

test('Fertige Abendroutine gibt einmal am Abend Punkte', async () => {
	await parent.goto('/app/evening');
	const plan = parent.getByRole('form', { name: 'Abendroutine von Lina' });
	await plan
		.getByLabel('Abend-Schritte (ein Schritt je Zeile, Symbol vorne)')
		.fill('📚 Lesen\n💡 Licht aus');
	await plan.getByLabel('Punkte, wenn alles geschafft ist').fill('7');
	await plan.getByRole('button', { name: 'Speichern' }).click();
	await expect(parent.getByText('Abendroutine gespeichert.')).toBeVisible();

	const toggle = async (stepId: string) => {
		const res = await tablet.request.post('/kiosk/evening', {
			data: { memberId: ids.Lina, stepId }
		});
		return (await res.json()) as { finished: boolean; points: number };
	};
	expect(await toggle('e0-lesen')).toMatchObject({ finished: false });
	expect(await toggle('e1-licht-aus')).toMatchObject({ finished: true, points: 7 });
	// Zurücknehmen und wieder abhaken: fertig, aber keine Punkte mehr
	expect(await toggle('e1-licht-aus')).toMatchObject({ finished: false });
	expect(await toggle('e1-licht-aus')).toMatchObject({ finished: true, points: 0 });
	expect(await points('Lina')).toBe(7);
});

test('Bringen und Abholen geben Punkte, sobald die Zeit vorbei ist', async () => {
	await parent.goto('/app/escort');
	const today = berlinToday();
	const off = parent.getByTestId('escort-day').first().getByText('🏖️');
	test.skip(await off.isVisible().catch(() => false), `Heute (${today}) ist frei`);

	await parent.getByTestId('escort-points').getByLabel('Punkte fürs Bringen und Abholen').fill('3');
	await parent.getByTestId('escort-points').getByRole('button', { name: 'Speichern' }).click();
	await expect(parent.getByText('Jedes Bringen und Abholen gibt jetzt 3 Punkte.')).toBeVisible();

	const before = { mama: await points('Mama'), lina: await points('Lina') };
	await parent.goto('/app/escort');
	// Wochentag von heute: Mama bringt Ben um 00:00 (vorbei), Lina holt ihn um 23:59 ab (noch nicht)
	const weekday = ((new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;
	const ben = parent.getByTestId('escort-plan-Ben');
	await ben.locator('summary').click();
	await ben.locator(`select[name="bring${weekday}"]`).selectOption({ label: 'Mama' });
	await ben.locator(`input[name="bringTime${weekday}"]`).fill('00:00');
	await ben.locator(`select[name="pick${weekday}"]`).selectOption({ label: 'Lina' });
	await ben.locator(`input[name="pickTime${weekday}"]`).fill('23:59');
	await ben.getByRole('button', { name: 'Speichern' }).click();
	await expect(parent.getByText('Wochenplan gespeichert.')).toBeVisible();

	// Gutschrift beim Öffnen der Seite oder im Hintergrund – aber nur einmal
	await parent.goto('/app/escort');
	await parent.goto('/app/escort');
	await expect.poll(() => points('Mama')).toBe(before.mama + 3);
	expect(await points('Lina')).toBe(before.lina);
	await parent.goto('/app/chores/rewards');
	await expect(parent.getByText('🚸 Ben gebracht')).toBeVisible();
});
