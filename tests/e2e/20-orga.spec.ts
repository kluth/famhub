import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { createPushClient } from '../helpers/push-client';
import { ANTHROPIC_KEY } from './mock-anthropic.mjs';
import postgres from 'postgres';
import {
	MOCK_URL,
	TABLET,
	addChild,
	createFamily,
	gotoReady,
	kioskAt,
	newPage,
	pairTablet,
	gotoOpen
} from './helpers';

test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.orga@example.test',
	password: 'orga-geheim-123',
	family: 'Familie Ordentlich'
};

const TZ = 'Europe/Berlin';
const WEEKDAY_NAMES = [
	'Montag',
	'Dienstag',
	'Mittwoch',
	'Donnerstag',
	'Freitag',
	'Samstag',
	'Sonntag'
];
const today = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
function plus(n: number) {
	const d = new Date(`${today}T12:00:00Z`);
	d.setUTCDate(d.getUTCDate() + n);
	return d.toISOString().slice(0, 10);
}
const tomorrow = plus(1);
const weekdayName = (date: string) =>
	WEEKDAY_NAMES[(new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7];
const dm = (date: string) => `${Number(date.slice(8))}.${Number(date.slice(5, 7))}.`;

/** Bundesweite Feiertage (ohne App-Importe, wie in 19-morning) */
function isHoliday(date: string): boolean {
	const y = Number(date.slice(0, 4));
	const a = y % 19,
		b = Math.floor(y / 100),
		c = y % 100;
	const h =
		(19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
	const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
	const m = Math.floor((a + 11 * h + 22 * l) / 451);
	const easter = Date.UTC(
		y,
		Math.floor((h + l - 7 * m + 114) / 31) - 1,
		((h + l - 7 * m + 114) % 31) + 1
	);
	const day = (offset: number) => new Date(easter + offset * 86_400_000).toISOString().slice(0, 10);
	const fixed = ['01-01', '05-01', '10-03', '12-25', '12-26'].map((md) => `${y}-${md}`);
	return [...fixed, day(-2), day(1), day(39), day(50)].includes(date);
}

type Payload = {
	title: string;
	body: string;
	url: string;
	actions?: { action: string; title: string; post: string; fields: Record<string, string> }[];
};

let mama: Page;
let papa: Page;
let tablet: Page;
const papaPhone = createPushClient();

async function papaMessages(): Promise<Payload[]> {
	const res = await papa.request.get(`${MOCK_URL}/mock/push`);
	return ((await res.json()) as { id: string; body: string }[])
		.filter((r) => r.id === 'papa-orga')
		.map((r) => JSON.parse(papaPhone.decrypt(Buffer.from(r.body, 'base64'))) as Payload);
}

async function notice(match: (p: Payload) => boolean): Promise<Payload> {
	let found: Payload | undefined;
	await expect
		.poll(async () => (found = (await papaMessages()).find(match)) !== undefined, {
			timeout: 15_000
		})
		.toBe(true);
	return found!;
}

/** So führt der Service Worker einen Knopf in der Mitteilung aus */
async function press(page: Page, action: NonNullable<Payload['actions']>[number]) {
	const res = await page.request.post(action.post, {
		form: action.fields,
		headers: {
			origin: `http://localhost:${process.env.E2E_PORT ?? 4174}`,
			'x-sveltekit-action': 'true'
		}
	});
	expect(((await res.json()) as { type: string }).type).toBe('success');
}

async function axe(page: Page) {
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.disableRules(['meta-viewport'])
		.analyze();
	expect(
		violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
	).toEqual([]);
}

test.beforeAll(async ({ browser }) => {
	await (await browser.newContext()).request.delete(`${MOCK_URL}/mock/anthropic`);
	mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Lina');

	// Papa als zweiter Elternteil
	await mama.goto('/app/members');
	await mama.getByLabel('Für wen? (optional)').fill('Papa');
	await mama.getByRole('button', { name: 'Einladungslink erstellen' }).click();
	const invite = await mama.getByTestId('invite-url').inputValue();
	papa = await newPage(browser);
	await papa.goto(invite);
	await papa.getByLabel('Dein Name').fill('Papa');
	await papa.getByLabel('E-Mail').fill('papa.orga@example.test');
	await papa.getByLabel(/^Passwort/).fill('orga-geheim-456');
	await papa.getByRole('button', { name: /Konto/ }).click();
	await expect(papa).toHaveURL(/\/app$/);
	const sub = await papa.request.post('/app/notifications/subscription', {
		headers: { 'content-type': 'application/json' },
		data: { endpoint: `${MOCK_URL}/mock/push/papa-orga`, keys: papaPhone.keys }
	});
	expect(sub.ok()).toBe(true);

	tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
});

test('Fristen: anlegen, Erinnerung am Abend, aus der Mitteilung erledigen', async () => {
	await mama.goto('/app/more');
	await mama.getByRole('link', { name: /^Fristen/ }).click();
	await expect(mama).toHaveURL(/\/app\/deadlines$/);
	await expect(mama.getByText('Keine offenen Fristen.')).toBeVisible();

	// Reisepass: morgen fällig, Erinnerung am Tag vorher
	await mama.getByLabel('Bild').last().selectOption('🛂');
	await mama.getByLabel('Was?').last().fill('Reisepass beantragen');
	await mama.getByLabel('Fällig am').last().fill(tomorrow);
	await mama.getByLabel('Für wen?').last().selectOption({ label: 'Lina' });
	await mama.getByLabel('Erinnern').last().selectOption({ label: 'Am Tag vorher' });
	await mama.getByRole('button', { name: 'Eintragen' }).click();
	await expect(mama.getByTestId('deadline')).toHaveCount(1);
	await expect(mama.getByTestId('due')).toHaveText('morgen');

	// TÜV in 3 Monaten, alle 2 Jahre
	const tuev = plus(95);
	await mama.getByLabel('Bild').last().selectOption('🚗');
	await mama.getByLabel('Was?').last().fill('TÜV Auto');
	await mama.getByLabel('Fällig am').last().fill(tuev);
	await mama.getByLabel('Wiederholen').last().selectOption({ label: 'Alle 2 Jahre (z. B. TÜV)' });
	await mama.getByRole('button', { name: 'Eintragen' }).click();
	await expect(mama.getByTestId('deadline')).toHaveCount(2);
	await expect(mama.getByTestId('deadline').first()).toContainText('Reisepass beantragen');

	// Wiederkehrend erledigen: rückt zwei Jahre weiter
	await mama.getByRole('button', { name: 'TÜV Auto erledigt' }).click();
	const next = `${Number(tuev.slice(8))}.${Number(tuev.slice(5, 7))}.${Number(tuev.slice(0, 4)) + 2}`;
	await expect(mama.getByText(`Erledigt. Nächste Frist: ${next}`)).toBeVisible();
	await expect(mama.getByTestId('deadline')).toHaveCount(2);

	// Abends kommt die Erinnerung – mit „Erledigt“-Knopf
	const reminder = await notice((p) => p.title === '🛂 Reisepass beantragen (Lina)');
	expect(reminder.body).toContain('Fällig morgen');
	expect(reminder.url).toBe('/app/deadlines');
	expect(reminder.actions?.map((a) => a.title)).toEqual(['✓ Erledigt']);
	await press(papa, reminder.actions![0]);
	await mama.reload();
	await expect(mama.getByTestId('deadline')).toHaveCount(1);
	await mama.getByText('Erledigt (1)').click();
	await expect(mama.getByTestId('deadline-done')).toContainText('Reisepass beantragen');
	await axe(mama);
});

test('Bringen & Abholen: Wochenplan, „Ich kann nicht“, Papa übernimmt per Mitteilung', async ({
	browser
}) => {
	test.skip(isHoliday(today) || isHoliday(tomorrow), 'Feiertag – kein Bringen und Abholen');
	await mama.goto('/app/more');
	await mama.getByRole('link', { name: /^Bringen & Abholen/ }).click();
	await expect(mama).toHaveURL(/\/app\/escort$/);

	const plan = mama.getByTestId('escort-plan-Lina');
	await plan.locator('summary').click();
	await plan.getByLabel(`${weekdayName(today)}: Abholen`, { exact: true }).selectOption({
		label: 'Mama'
	});
	await plan.getByLabel(`${weekdayName(today)}: Abholen um`).fill('16:00');
	await plan.getByLabel(`${weekdayName(tomorrow)}: Bringen`, { exact: true }).selectOption({
		label: 'Mama'
	});
	await plan.getByLabel(`${weekdayName(tomorrow)}: Bringen um`).fill('07:30');
	await plan.getByRole('button', { name: 'Speichern' }).click();
	await expect(mama.getByText('Wochenplan gespeichert.')).toBeVisible();

	const days = mama.getByTestId('escort-day');
	await expect(days.first().getByTestId('escort-entry')).toContainText('Lina abholen · 16:00');
	await expect(days.first().getByTestId('escort-who')).toHaveText('Mama');
	const morgen = days.nth(1).getByTestId('escort-entry');
	await expect(morgen).toContainText('Lina bringen · 07:30');

	// Auf dem Tablet: wer holt heute ab?
	const afternoon = await kioskAt(browser, tablet, '15:00');
	await expect(afternoon.getByTestId('focus-hero')).toContainText('Mama holt Lina ab');
	await expect(afternoon.getByTestId('focus-hero')).toContainText('Gleich abholen');
	await expect(afternoon.getByTestId('focus-hero')).toContainText('um 16:00');
	await afternoon.context().close();

	// Mama kann morgen nicht → Papa wird gefragt
	await morgen.getByRole('button', { name: 'Ich kann nicht' }).click();
	await expect(mama.getByText('Die anderen Eltern sind gefragt.')).toBeVisible();
	await expect(days.nth(1).getByTestId('escort-who')).toHaveText('Niemand!');
	await expect(mama.getByTestId('escort-gaps')).toBeVisible();

	const ask = await notice((p) => p.title === '🙋 Wer kann Lina bringen?');
	expect(ask.body).toContain('Mama kann am');
	expect(ask.actions?.map((a) => a.title)).toEqual(['🙋 Ich mache das']);
	// Am Abend vorher erinnert FamHub an die Lücke
	const gap = await notice((p) => p.title === '⚠️ Morgen: niemand zum Bringen');
	expect(gap.body).toContain('Lina am');

	await press(papa, ask.actions![0]);
	await mama.reload();
	await expect(days.nth(1).getByTestId('escort-who')).toHaveText('Papa übernimmt');
	await expect(mama.getByTestId('escort-gaps')).toHaveCount(0);

	// Fällt aus und zurück
	await days.first().locator('summary', { hasText: 'Mehr' }).click();
	await days.first().getByRole('button', { name: 'Fällt aus' }).click();
	await expect(days.first().getByTestId('escort-who')).toHaveText('fällt aus');
	const reset = days.first().getByRole('button', { name: 'Wie geplant' });
	if (!(await reset.isVisible()))
		await days.first().locator('summary', { hasText: 'Mehr' }).click();
	await reset.click();
	await expect(days.first().getByTestId('escort-who')).toHaveText('Mama');
	await axe(mama);
});

test('Bundesland wählen: Ferien laden, im Kalender und als Countdown', async () => {
	await gotoOpen(mama, '/app/settings');
	await mama.getByLabel('Bundesland').selectOption({ label: 'Nordrhein-Westfalen' });
	await mama
		.getByLabel('Bundesland')
		.locator('xpath=ancestor::form')
		.getByRole('button', { name: 'Speichern' })
		.click();
	await expect(mama.getByText('2 Ferienzeiträume geladen.', { exact: false })).toBeVisible();
	await expect(mama.getByTestId('holidays-status')).toContainText('2');

	// Im Kalender am ersten Ferientag
	await mama.goto('/app/calendar');
	await expect(mama.getByTestId('day-off').filter({ hasText: 'Testferien NW' })).toHaveCount(1);

	// Countdown am Tablet
	await tablet.goto('/kiosk');
	await expect(tablet.getByTestId('focus').getByText('Testferien NW')).toBeVisible();
	// Kalender-Monat am Tablet: jeder Ferientag markiert
	await tablet.goto(`/kiosk/calendar/month/${plus(20)}`);
	await expect(
		tablet.getByTestId('day-off').filter({ hasText: 'Testferien NW' }).first()
	).toBeVisible();

	// Die Vorwarnung kommt am Abend an die Eltern
	const heads = await notice((p) => p.title === '🏖️ Testsommer NW in 6 Wochen');
	expect(heads.body).toContain('Betreuung und Urlaub schon geplant?');
});

test('Elternbrief: Foto lesen lassen, prüfen, übernehmen', async () => {
	await mama.goto('/app/more');
	await mama.getByRole('link', { name: /^Elternbrief lesen/ }).click();
	await expect(mama).toHaveURL(/\/app\/letters$/);
	await expect(mama.getByTestId('letters-no-key')).toBeVisible();

	await gotoOpen(mama, '/app/settings');
	const section = mama.locator('#verstehen');
	await section.getByTestId('ai-key').fill(ANTHROPIC_KEY);
	await section.getByRole('button', { name: 'Speichern' }).click();
	await expect(
		mama.getByText('Anthropic-Schlüssel geprüft und gespeichert.', { exact: false })
	).toBeVisible();

	const ausflug = plus(10);
	await mama.request.post(`${MOCK_URL}/mock/anthropic`, {
		data: {
			readable: true,
			title: 'Ausflug in den Zoo',
			summary: 'Die Klasse 2b fährt in den Zoo. Bitte Abschnitt unterschreiben.',
			events: [
				{ title: 'Zooausflug 2b', date: ausflug, start: '8:15', end: '13:00', child: 'Lina' }
			],
			items: [{ item: '5 € Eintritt', date: ausflug, child: 'Lina' }],
			deadlines: [{ title: 'Abschnitt unterschreiben', date: plus(5), child: 'Lina' }]
		}
	});

	await gotoReady(mama, '/app/letters');
	await mama.getByTestId('letter-file').setInputFiles('tests/e2e/fixtures/foto-wald.jpg');
	await expect(mama.getByTestId('letter-pages')).toHaveText('1 Seite bereit.');
	await mama.getByRole('button', { name: 'Brief lesen' }).click();
	await expect(mama).toHaveURL(/\/app\/letters\/[0-9a-f-]{36}$/);
	await expect(mama.getByRole('heading', { name: 'Ausflug in den Zoo' })).toBeVisible();
	await expect(mama.getByTestId('letter-summary')).toContainText('Klasse 2b');
	await expect(mama.getByTestId('letter-proposal')).toHaveCount(3);
	await axe(mama);

	// Gefragt wurde mit Bild, Schema und den Kindern der Familie
	const res = await mama.request.get(`${MOCK_URL}/mock/anthropic`);
	const asked = ((await res.json()) as { asked: { format: string; prompt: string }[] }).asked.at(
		-1
	)!;
	expect(asked.format).toBe('json_schema');
	expect(asked.prompt).toContain('"type":"image","media":"image/jpeg"');
	expect(asked.prompt).toContain('Kinder der Familie: Lina');

	// Die Uhrzeit hat Claude als 8:15 geschrieben – FamHub macht 08:15 daraus
	await expect(mama.getByLabel('Beginn (leer: ganztägig)')).toHaveValue('08:15');
	await mama.getByLabel('Titel').fill('Zooausflug Klasse 2b');
	await mama.getByTestId('letter-apply').click();
	await expect(mama.getByTestId('letter-applied')).toHaveText(
		'Übernommen: 1 Termin, 1 Mitbringsel, 1 Frist.'
	);

	await gotoOpen(mama, '/app/morning');
	await expect(mama.getByTestId('pack-item')).toContainText('5 € Eintritt');
	await expect(mama.getByTestId('pack-item')).toContainText(dm(ausflug));
	await mama.goto('/app/deadlines');
	await expect(
		mama.getByTestId('deadline').filter({ hasText: 'Abschnitt unterschreiben' })
	).toHaveCount(1);
	await mama.goto(`/app/calendar`);
	await expect(mama.getByText('Zooausflug Klasse 2b')).toBeVisible();

	await gotoReady(mama, '/app/letters');
	await expect(mama.getByTestId('letter-scan')).toContainText('übernommen');

	// Sondertage: früher Schluss → Abholen zur neuen Zeit, offen; Schließtag → frei
	await mama.request.post(`${MOCK_URL}/mock/anthropic`, {
		data: {
			readable: true,
			title: 'Zeugnistag',
			summary: 'Am Zeugnistag ist um 11:30 Schluss, danach ist pädagogischer Tag.',
			events: [],
			items: [],
			deadlines: [],
			specials: [
				{ title: 'Zeugnisse, Schluss nach der 4.', date: plus(3), end: '11.30', child: 'Lina' },
				{ title: 'Pädagogischer Tag', date: plus(4), end: null, child: null }
			]
		}
	});
	await mama.getByTestId('letter-file').setInputFiles('tests/e2e/fixtures/foto-wald.jpg');
	await mama.getByRole('button', { name: 'Brief lesen' }).click();
	await expect(mama.getByRole('heading', { name: 'Zeugnistag' })).toBeVisible();
	await expect(mama.getByTestId('letter-proposal')).toHaveCount(2);
	await expect(mama.getByLabel('Abholen um (leer: ganz geschlossen)').first()).toHaveValue('11:30');
	await axe(mama);
	await mama.getByTestId('letter-apply').click();
	await expect(mama.getByTestId('letter-applied')).toHaveText('Übernommen: 2 Sondertage.');
	const db = postgres(
		process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
		{ onnotice: () => {} }
	);
	try {
		const changes = await db<
			{ status: string; time: string | null }[]
		>`select c.status, c.time from escort_changes c
			join members m on m.id = c.member_id
			join families f on f.id = m.family_id
			where f.name = 'Familie Ordentlich' and m.display_name = 'Lina'
			and c.day = ${plus(3)} and c.kind = 'pick'`;
		expect(changes.map((c) => [c.status, c.time])).toEqual([['open', '11:30']]);
		const closed = await db<
			{ reason: string }[]
		>`select a.reason from absences a join members m on m.id = a.member_id
			join families f on f.id = m.family_id
			where f.name = 'Familie Ordentlich' and m.display_name = 'Lina' and a.from_day = ${plus(4)}`;
		expect(closed.map((c) => c.reason)).toContain('closed');
	} finally {
		await db.end();
	}
	await gotoReady(mama, '/app/letters');

	// Ein unlesbares Foto
	await mama.request.post(`${MOCK_URL}/mock/anthropic`, {
		data: { readable: false, title: '', summary: '', events: [], items: [], deadlines: [] }
	});
	await mama.getByTestId('letter-file').setInputFiles('tests/e2e/fixtures/foto-strand.jpg');
	await mama.getByRole('button', { name: 'Brief lesen' }).click();
	await expect(
		mama.getByText('Darauf konnte ich keinen Brief erkennen.', { exact: false })
	).toBeVisible();
});
