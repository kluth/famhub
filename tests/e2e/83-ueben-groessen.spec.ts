import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { addChild, createFamily, gotoReady, newPage, pairTablet, TABLET } from './helpers';

/**
 * P21c (Teil 3): Übe-Modus fürs Instrument (Timer, taubes Mikro, Wochenziel, Notiz der
 * Lehrkraft) und Kleidergrößen mit Verlauf – per Sprache, und Oma (Gast) kann nachsehen.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.ueben@example.test',
	password: 'ueben-groessen-83',
	family: 'Familie Klavier'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
const berlinDay = (offset = 0) =>
	new Date(Date.now() + offset * 86_400_000).toLocaleDateString('sv-SE', {
		timeZone: 'Europe/Berlin'
	});

let mama: Page;
let tablet: Page;
let familyId = '';

async function axe(page: Page) {
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.disableRules(['meta-viewport'])
		.analyze();
	expect(
		violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
	).toEqual([]);
}
async function say(text: string) {
	const r = await tablet.request.post('/kiosk/voice', { data: { text } });
	expect(r.ok()).toBe(true);
	return (await r.json()) as { say: string; silent?: boolean; timer?: { seconds: number } };
}

test.beforeAll(async ({ browser }) => {
	test.setTimeout(120_000);
	mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Ben');
	const [f] = await sql<{ id: string }[]>`select id from families where name = ${MAMA.family}`;
	familyId = f.id;
	await sql`update families set voice_enabled = true where id = ${familyId}`;
	tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
});

test.afterAll(async () => {
	await sql.end();
});

test('Üben: Notiz, Timer, taubes Mikro, Wochenziel', async () => {
	await gotoReady(mama, '/app/kurse');
	const plan = mama.getByTestId('practice-Ben');
	await plan.getByLabel('Instrument').fill('Klavier');
	await plan.getByLabel('Minuten je Mal').fill('20');
	await plan.getByLabel('Wochenziel (Min.)').fill('60');
	await plan.getByLabel('Notiz der Lehrkraft').fill('Tonleiter G-Dur langsam.');
	await plan.getByRole('button', { name: 'Übe-Plan speichern' }).click();
	await expect(plan.getByText('Übe-Plan gespeichert.')).toBeVisible();
	await axe(mama);

	const start = await say('Ben übt jetzt Klavier');
	expect(start.say).toContain('Viel Spaß beim Klavier, Ben!');
	expect(start.say).toContain('Denk dran: Tonleiter G-Dur langsam.');
	expect(start.timer?.seconds).toBe(1200);

	// Während des Übens hört das Tablet weg
	const ignored = await say('Wie spät ist es?');
	expect(ignored.silent).toBe(true);
	await gotoReady(mama, '/app/kurse');
	await expect(mama.getByTestId('practice-Ben')).toContainText('übt gerade');

	// 15 Minuten früher angefangen → 15 Minuten gutgeschrieben
	await sql`update practice_plans set started_at = now() - interval '15 minutes'
		where family_id = ${familyId}`;
	const stop = await say('Fertig mit Üben');
	expect(stop.say).toBe('15 Minuten geübt – diese Woche 15 von 60 Minuten. Noch 45 bis zum Ziel.');
	expect((await say('Wie spät ist es?')).say).toMatch(/^Es ist/);
	expect((await say('Wie viel hat Ben diese Woche geübt?')).say).toBe(
		'Ben hat diese Woche 15 von 60 Minuten geübt.'
	);
	await gotoReady(mama, '/app/kurse');
	await expect(mama.getByTestId('practice-Ben').getByTestId('practice-week')).toHaveText(
		'Diese Woche: 15 von 60 Minuten'
	);
});

test('Kleidergrößen per Sprache und Seite, Oma liest mit', async ({ browser }) => {
	expect((await say('Ben hat jetzt Schuhgröße 32')).say).toBe('Notiert: Ben hat jetzt Schuhe 32.');

	await gotoReady(mama, '/app/more');
	await mama.getByRole('link', { name: /Kleidergrößen/ }).click();
	const ben = mama.getByTestId('sizes-Ben');
	await expect(ben.getByTestId('size-now')).toHaveCount(1);
	await ben.getByLabel('Art').selectOption('clothes');
	await ben.getByLabel('Größe').fill('134/140');
	await ben.getByRole('button', { name: 'Eintragen' }).click();
	await expect(ben.getByText('Notiert: Ben hat jetzt Kleidung 134/140.')).toBeVisible();
	// Ein älterer Eintrag zählt nicht als aktuell, bleibt aber im Verlauf
	await ben.getByLabel('Art').selectOption('shoes');
	await ben.getByLabel('Größe').fill('30');
	await ben.getByLabel('Seit').fill(berlinDay(-200));
	await ben.getByRole('button', { name: 'Eintragen' }).click();
	await expect(ben.getByTestId('size-now')).toHaveCount(2);
	await expect(ben.getByTestId('size-now').filter({ hasText: 'Schuhe' })).toContainText('32');
	await ben.getByText('Verlauf (3)').click();
	await expect(ben.getByTestId('size-history')).toHaveCount(3);
	await axe(mama);

	expect((await say('Welche Größen hat Ben?')).say).toMatch(
		/^Ben: Kleidung 134\/140 \(seit .+\), Schuhe 32 \(seit .+\)\.$/
	);

	// Oma als Gast: sieht die Größen, kann aber nichts eintragen
	await mama.goto('/app/members');
	const guests = mama.getByTestId('guests');
	await guests.getByLabel('Name des Gastes').fill('Oma Ute');
	await guests.getByLabel('Bis wann?').fill(berlinDay(10));
	await guests.getByRole('button', { name: 'Gast anlegen' }).click();
	const row = guests.getByTestId('guest').filter({ hasText: 'Oma Ute' });
	await row.getByRole('button', { name: 'QR-Code fürs Handy' }).click();
	const url = await row.getByTestId('invite-url').inputValue();
	const oma = await newPage(browser);
	await oma.goto(url);
	await expect(oma).toHaveURL(/\/app$/);
	await gotoReady(oma, '/app/groessen');
	await expect(oma.getByTestId('sizes-Ben').getByTestId('size-now')).toHaveCount(2);
	await expect(oma.getByRole('button', { name: 'Eintragen' })).toHaveCount(0);
	const denied = await oma.request.post('/app/groessen?/add', {
		form: { memberId: 'x', kind: 'shoes', value: '40' },
		headers: { origin: new URL(oma.url()).origin }
	});
	expect(denied.status()).toBe(403);
	await oma.close();
});
