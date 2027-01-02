import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import {
	addChild,
	createFamily,
	gotoReady,
	newPage,
	pairTablet,
	TABLET,
	gotoOpen
} from './helpers';

/**
 * Für die Kleinen (P12c): Sparziel am Tablet, Medienzeit-Sanduhr, Kinder-Sprachruhe mit einer
 * Geschichte am Abend, Vorlese-Modus, Lob fürs Warten an der Ampel und die Folgeaktion fürs
 * volle Familien-Glas.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama Klein',
	email: 'mama.klein@example.test',
	password: 'fuer-die-kleinen-75',
	family: 'Familie Klein'
};
const TZ = 'Europe/Berlin';
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

let mama: Page;
let tablet: Page;
let familyId = '';
const ids: Record<string, string> = {};

async function axe(page: Page) {
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.disableRules(['meta-viewport'])
		.analyze();
	expect(
		violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
	).toEqual([]);
}

/** Am Tablet antippen und warten, bis der Server die Anmeldung kennt */
async function signIn(name: string) {
	await tablet.getByTestId(`member-${name}`).click();
	await expect
		.poll(async () => {
			const [d] = await sql<{ id: string | null }[]>`
				select active_member_id as id from devices where family_id = ${familyId}`;
			return d?.id;
		})
		.toBe(ids[name]);
}

const say = async (text: string) => {
	const r = await tablet.request.post('/kiosk/voice', { data: { text } });
	expect(r.status()).toBe(200);
	return ((await r.json()) as { say: string }).say;
};

test.beforeAll(async ({ browser }) => {
	test.setTimeout(120_000);
	mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Mia');
	await addChild(mama, 'Tom');
	const rows = await sql<{ id: string; display_name: string; family_id: string }[]>`
		select m.id, m.display_name, m.family_id from members m join families f on f.id = m.family_id
		where f.name = ${MAMA.family}`;
	for (const r of rows) ids[r.display_name] = r.id;
	familyId = rows[0].family_id;
	await sql`update families set voice_enabled = true where id = ${familyId}`;
	tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
});

test.afterAll(async () => {
	await sql.end();
});

test('Sparziel: Mia tippt eine zu teure Belohnung an und spart darauf', async () => {
	await sql`insert into rewards (family_id, title, icon, cost) values
		(${familyId}, 'Eis essen gehen', '🍦', 50)`;
	await sql`insert into points_ledger (family_id, member_id, delta, kind, reason)
		values (${familyId}, ${ids.Mia}, 20, 'adjust', 'Start')`;

	await gotoReady(tablet, '/kiosk/rewards');
	// Belohnungen fragen jedes Mal, wer es ist
	await tablet.getByRole('button', { name: /^Eis essen gehen/ }).click();
	await tablet.getByTestId('member-Mia').click();
	const offer = tablet.getByTestId('goal-offer');
	await expect(offer).toBeVisible();
	await offer.getByRole('button', { name: '🎯 Darauf spare ich' }).click();
	const goal = tablet.getByTestId('saving-goal');
	await expect(goal).toContainText('Eis essen gehen');
	await expect(goal.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40');
	await axe(tablet);

	// Mama sieht Mias Sparziel in der App
	await mama.goto('/app/chores/rewards');
	await expect(mama.getByTestId('saving-goal-Mia')).toContainText('noch 30 ⭐');
	await axe(mama);
});

test('Medienzeit: Mama schaltet das Konto ein, Mia startet und stoppt die Sanduhr', async () => {
	await mama.goto('/app/chores/rewards');
	const media = mama.locator('#medienzeit');
	await media.getByLabel('Medienzeit-Konto einschalten').check();
	await media.getByRole('button', { name: 'Speichern' }).click();
	await media.getByLabel('Mia: Minuten je Woche').fill('120');
	await media.getByRole('button', { name: 'Speichern' }).click();
	await expect(mama.getByTestId('media-Mia')).toContainText('noch 2 Std. von 2 Std.');
	await expect(mama.getByTestId('media-Tom')).toHaveCount(0);
	await axe(mama);

	await gotoReady(tablet, '/kiosk/rewards');
	await tablet.getByTestId('member-Mia').click();
	const account = tablet.getByTestId('media-account');
	await expect(account.getByTestId('media-balance')).toContainText('noch 2 Std.');
	await account.getByRole('button', { name: '30′' }).click();
	await expect(account.getByTestId('media-running')).toContainText(/⏳ (29|30):/);
	await axe(tablet);
	await account.getByRole('button', { name: 'Anhalten' }).click();
	await expect(account.getByTestId('media-balance')).toBeVisible();
	// Gleich wieder angehalten: höchstens eine Minute verbraucht
	const [{ used }] = await sql<{ used: number }[]>`
		select coalesce(sum(minutes), 0)::int as used from media_log
		where member_id = ${ids.Mia} and kind = 'use'`;
	expect(used).toBeGreaterThanOrEqual(-1);
	expect(used).toBeLessThanOrEqual(0);

	// Mama bucht Minuten dazu, per Sprache fragt Mia nach
	await signIn('Mia');
	await mama.goto('/app/chores/rewards');
	const mia = mama.getByTestId('media-Mia');
	await mia.getByLabel('Minuten ±').fill('15');
	await mia.getByLabel('Warum? (optional)').fill('Zimmer aufgeräumt');
	await mia.getByRole('button', { name: 'Buchen' }).click();
	await expect(mia).toContainText('+15 Min. · Zimmer aufgeräumt');
	expect(await say('Wie viel Medienzeit habe ich noch?')).toMatch(
		/noch 2 Stunden und 1[45] Minuten/
	);
});

test('Sprachruhe: nach der Schlafenszeit eine Geschichte, dann nur noch „Psst“', async () => {
	await gotoOpen(mama, '/app/evening');
	await mama.getByLabel(/Nach der Schlafenszeit gibt das Tablet/).check();
	await mama.getByRole('button', { name: 'Sprachruhe speichern' }).click();
	await expect
		.poll(async () => {
			const [f] = await sql<{ kids_quiet: boolean }[]>`
			select kids_quiet from families where id = ${familyId}`;
			return f.kids_quiet;
		})
		.toBe(true);
	// Schlafenszeit um Mitternacht: jetzt ist es immer „nach der Schlafenszeit“
	await sql`update members set bedtime = '00:00' where id = ${ids.Tom}`;

	await gotoReady(tablet, '/kiosk');
	// Mia hat eben noch gesprochen: mit Toms Anmeldung beginnt ein neues Gespräch
	await signIn('Tom');
	expect(await say('Wie spät ist es?')).toBe('Psst – jetzt ist Schlafenszeit. Gute Nacht!');
	expect(await say('Erzähl mir eine Gute-Nacht-Geschichte')).not.toContain('Psst');
	expect(await say('Erzähl mir noch eine Geschichte')).toContain(
		'Eine Geschichte gab es heute schon'
	);
	// Die Eltern erfahren es einmal am Abend
	const notices = await sql`select key from notice_log
		where family_id = ${familyId} and key like ${`quiet-awake:${ids.Tom}:%`}`;
	expect(notices).toHaveLength(1);
	// Erwachsene sind nicht betroffen
	await sql`update devices set active_member_id = ${ids['Mama Klein']} where family_id = ${familyId}`;
	expect(await say('Wie spät ist es?')).not.toContain('Psst');
	await sql`update members set bedtime = null where id = ${ids.Tom}`;
});

test('Vorlese-Modus: Für Tom liest das Tablet vor und sagt, was als Nächstes kommt', async () => {
	await mama.goto(`/app/members/${ids.Tom}`);
	await mama.getByLabel('Kann noch nicht lesen – Tablet liest vor').check();
	await mama.getByRole('button', { name: 'Speichern' }).first().click();
	await expect
		.poll(async () => {
			const [m] = await sql<{ read_aloud: boolean }[]>`
			select read_aloud from members where id = ${ids.Tom}`;
			return m.read_aloud;
		})
		.toBe(true);
	await sql`insert into chores (family_id, title, icon, points, recurrence, assignment, assignee_ids)
		values (${familyId}, 'Zähne putzen', '🪥', 5, 'daily', 'each', ${[ids.Tom]})`;

	await tablet.addInitScript(() => {
		(window as unknown as { spoken: string[] }).spoken = [];
		(window as unknown as { fully: unknown }).fully = {
			textToSpeech: (t: string) => (window as unknown as { spoken: string[] }).spoken.push(t)
		};
	});
	await gotoReady(tablet, '/kiosk');
	await tablet.getByTestId('member-Tom').click();
	const next = tablet.getByTestId('what-next');
	await expect(next).toBeVisible();
	await next.click();
	await expect
		.poll(() => tablet.evaluate(() => (window as unknown as { spoken: string[] }).spoken))
		.toContainEqual(expect.stringContaining('Tom, als Nächstes: Zähne putzen'));
	await axe(tablet);
	// Mia liest selbst: kein Knopf
	await tablet.getByTestId('member-Mia').click();
	await expect(next).toHaveCount(0);
});

test('Ampel: Sterne fürs Warten (einmal am Morgen) und Einstellung am Abend', async () => {
	await gotoOpen(mama, '/app/evening');
	const wait = mama.getByLabel('Sterne fürs Warten bis Grün').first();
	await expect(wait).toBeVisible();
	await axe(mama);

	// Aufstehzeit: vor einer Minute – vormittags ist die Ampel dann grün
	const now = new Intl.DateTimeFormat('de-DE', {
		timeZone: TZ,
		hour: '2-digit',
		minute: '2-digit',
		hour12: false
	}).format(new Date(Date.now() - 60_000));
	await sql`insert into evening_plans (family_id, member_id, steps, wake_times, wait_points)
		values (${familyId}, ${ids.Mia}, '[]', ${`{${Array.from({ length: 7 }, () => now).join(',')}}`}::text[], 3)`;
	// Ab 12 Uhr zeigt die Ampel die Zeit von morgen früh (rot) – maßgeblich ist die Uhr jetzt
	const current = new Intl.DateTimeFormat('de-DE', {
		timeZone: TZ,
		hour: '2-digit',
		minute: '2-digit',
		hour12: false
	}).format(new Date());
	const morning = current < '12:00' && now <= current;
	const res = await tablet.request.post('/kiosk/ampel/gewartet', { data: { memberId: ids.Mia } });
	if (morning) {
		expect(res.status()).toBe(200);
		expect(((await res.json()) as { points: number }).points).toBe(3);
		const again = await tablet.request.post('/kiosk/ampel/gewartet', {
			data: { memberId: ids.Mia }
		});
		expect(((await again.json()) as { points: number }).points).toBe(0);
	} else {
		// Nachmittags ist die Ampel rot: keine Sterne
		expect(res.status()).toBe(409);
	}
});

test('Familien-Glas voll: als Ausflug eintragen und abstimmen, wofür als Nächstes', async () => {
	await sql`insert into family_jars (family_id, title, icon, goal, bonus)
		values (${familyId}, 'Freizeitpark', '🎢', 10, 20)`;
	await mama.goto('/app/chores/rewards');
	const next = mama.getByTestId('jar-next');
	await expect(next).toBeVisible();
	await next.getByLabel(/Abstimmen: Wofür sammeln wir/).fill('Kino\nSchwimmbad');
	await next.getByRole('button', { name: '🗳️ Abstimmung starten' }).click();
	await expect
		.poll(
			async () =>
				(
					await sql`select 1 from polls where family_id = ${familyId}
					and question like 'Wofür sammeln wir als Nächstes%'`
				).length
		)
		.toBe(1);
	await next.getByRole('button', { name: '📅 Als Ausflug eintragen' }).click();
	await expect(next).toHaveCount(0);
	const outings = await sql<
		{ title: string }[]
	>`select title from outings where family_id = ${familyId}`;
	expect(outings.map((o) => o.title)).toContain('🎢 Freizeitpark');
	await axe(mama);
});
