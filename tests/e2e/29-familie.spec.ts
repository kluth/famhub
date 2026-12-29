import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import postgres from 'postgres';
import { createPushClient } from '../helpers/push-client';
import {
	MOCK_URL,
	TABLET,
	addChild,
	createFamily,
	focusItem,
	newPage,
	pairTablet,
	openArea,
	showTile
} from './helpers';

test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.familie@example.test',
	password: 'familie-geheim-123',
	family: 'Familie Zusammen'
};

const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

type Payload = { title: string; body: string; url: string };

let mama: Page;
let tablet: Page;
let familyId: string;
let linaId: string;
const phone = createPushClient();

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date());

/** HH:MM in Berlin, um `minutes` verschoben */
function berlinClock(minutes: number) {
	return new Intl.DateTimeFormat('en-GB', {
		timeZone: 'Europe/Berlin',
		hour: '2-digit',
		minute: '2-digit',
		hourCycle: 'h23'
	}).format(new Date(Date.now() + minutes * 60_000));
}
const minutesToday = () => {
	const [h, m] = berlinClock(0).split(':').map(Number);
	return h * 60 + m;
};

/** Kleinste „WebM-Datei“: der Server prüft nur die ersten Bytes */
const WEBM = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(2048, 7)]);

async function messages(): Promise<Payload[]> {
	const res = await mama.request.get(`${MOCK_URL}/mock/push`);
	return ((await res.json()) as { id: string; body: string }[])
		.filter((r) => r.id === 'mama-familie')
		.map((r) => JSON.parse(phone.decrypt(Buffer.from(r.body, 'base64'))) as Payload);
}

async function axe(page: Page) {
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.disableRules(['meta-viewport'])
		.analyze();
	expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
}

async function signOutTablet() {
	const button = tablet.getByRole('button', { name: /Abmelden/ });
	if (await button.isVisible()) await button.click();
	await expect(button).toBeHidden();
}

test.beforeAll(async ({ browser }) => {
	mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Lina');
	await addChild(mama, 'Ben');
	[{ id: familyId }] = await sql<{ id: string }[]>`
		select id from families where name = ${MAMA.family}`;
	[{ id: linaId }] = await sql<{ id: string }[]>`
		select id from members where family_id = ${familyId} and display_name = 'Lina'`;
	const sub = await mama.request.post('/app/notifications/subscription', {
		headers: { 'content-type': 'application/json' },
		data: { endpoint: `${MOCK_URL}/mock/push/mama-familie`, keys: phone.keys }
	});
	expect(sub.ok()).toBe(true);
	tablet = await newPage(browser, TABLET);
	// Aufnahme ohne Mikrofon: liefert eine kleine WebM-Datei
	await tablet.addInitScript(() => {
		window.__famhubRecorder = {
			start: async () => {},
			stop: () => {
				const bytes = new Uint8Array(2052).fill(7);
				bytes.set([0x1a, 0x45, 0xdf, 0xa3]);
				return Promise.resolve(new Blob([bytes], { type: 'audio/webm' }));
			}
		};
	});
	await pairTablet(mama, tablet);
});

test.afterAll(async () => {
	await sql.end();
});

test('Abstimmung: am Handy fragen, am Tablet abstimmen, Ergebnis als Mitteilung', async () => {
	await mama.goto('/app/more');
	await mama.getByRole('link', { name: /Abstimmen & Ausflüge/ }).click();
	await expect(mama).toHaveURL(/\/app\/family$/);
	await expect(mama.getByText('Gerade läuft keine Abstimmung.')).toBeVisible();

	// Eine Antwort ist zu wenig
	await mama.getByLabel('Frage').fill('Was essen wir am Samstag?');
	await mama.getByLabel('Antworten (eine je Zeile)').fill('Pizza');
	await mama.getByRole('button', { name: 'Abstimmen lassen' }).click();
	await expect(mama.getByRole('alert')).toContainText('mindestens zwei Antworten');
	await expect(mama.getByLabel('Frage')).toHaveValue('Was essen wir am Samstag?');

	await mama.getByLabel('Antworten (eine je Zeile)').fill('Pizza\nNudeln\npizza');
	await mama.getByRole('button', { name: 'Abstimmen lassen' }).click();
	await expect(mama.getByText('Abstimmung gestartet.')).toBeVisible();
	const poll = mama.getByTestId('poll');
	await expect(poll).toContainText('0 von 3');
	await poll.getByRole('button', { name: /^Pizza: 0 Stimmen/ }).click();
	await expect(poll.getByRole('button', { name: /^Pizza: 1 Stimmen, deine Wahl/ })).toBeVisible();
	await axe(mama);

	// Tablet: Fokus-Karte und Abzeichen in der Leiste
	const [{ id: pollId }] = await sql<{ id: string }[]>`
		select id from polls where family_id = ${familyId}`;
	await tablet.goto('/kiosk');
	await expect(focusItem(tablet, `poll:${pollId}`)).toContainText('Was essen wir am Samstag?');
	await expect(focusItem(tablet, `poll:${pollId}`)).toContainText('Noch nicht: Lina, Ben');
	await expect(await showTile(tablet, tablet.getByTestId('badge-family'))).toHaveText('1');
	await (await showTile(tablet, focusItem(tablet, `poll:${pollId}`))).click();
	await expect(tablet).toHaveURL(/\/kiosk\/family\?tab=polls$/);
	const kiosk = tablet.getByTestId('kiosk-poll');
	await expect(kiosk).toContainText('Noch nicht abgestimmt: Lina, Ben');

	// Lina tippt „Nudeln“ und meldet sich mit ihrem Bild an
	await kiosk.getByRole('button', { name: /Nudeln/ }).click();
	await expect(tablet.getByText('Wer stimmt ab? Tippe unten auf dein Bild 👇')).toBeVisible();
	await tablet.getByTestId('member-Lina').click();
	await expect(kiosk).toContainText('Noch nicht abgestimmt: Ben');
	await axe(tablet);
	await signOutTablet();

	// Ben stimmt als Letzter ab – die Abstimmung endet von selbst
	await kiosk.getByRole('button', { name: /Pizza/ }).click();
	await tablet.getByTestId('member-Ben').click();
	await expect(tablet.getByTestId('kiosk-poll-result')).toContainText(
		'Was essen wir am Samstag? – Pizza gewinnt (2 von 3 Stimmen)'
	);
	await signOutTablet();

	await expect
		.poll(async () => (await messages()).map((m) => m.body), { timeout: 10_000 })
		.toContain('Pizza gewinnt (2 von 3 Stimmen)');
	const result = (await messages()).find((m) => m.body.startsWith('Pizza gewinnt'))!;
	expect(result.title).toBe('🗳️ Was essen wir am Samstag?');
	await mama.reload();
	await expect(mama.getByTestId('poll-result')).toHaveText('Pizza gewinnt (2 von 3 Stimmen)');
	// Nach dem Ende zählt keine Stimme mehr
	const late = await mama.request.post('/app/family?/vote', {
		form: { pollId, choice: '1' },
		headers: {
			origin: `http://localhost:${process.env.E2E_PORT ?? 4174}`,
			'x-sveltekit-action': 'true'
		}
	});
	expect(((await late.json()) as { type: string }).type).toBe('failure');
});

test('Wunschzettel: Reservierung und Geschenkideen bleiben geheim', async () => {
	await mama.goto('/app/wishes?fuer=' + linaId);
	await expect(mama.getByRole('tab', { name: /Lina/ })).toHaveAttribute('aria-selected', 'true');
	await mama.getByLabel('Lina wünscht sich').fill('Fahrrad');
	await mama.getByLabel('Hinweis (optional)').first().fill('Größe 20 Zoll');
	await mama.getByLabel('Link (optional)').fill('ftp://fahrrad');
	await mama.getByRole('button', { name: 'Auf den Zettel' }).click();
	await expect(mama.getByRole('alert')).toContainText('https://');
	await mama.getByLabel('Link (optional)').fill('https://example.test/fahrrad');
	await mama.getByRole('button', { name: 'Auf den Zettel' }).click();
	await expect(mama.getByText('Wunsch notiert.')).toBeVisible();
	const wish = mama.getByTestId('wish').filter({ hasText: 'Fahrrad' });
	await wish.getByRole('button', { name: 'Ich besorge das' }).click();
	await expect(mama.getByText('Du besorgst das – bleibt geheim.')).toBeVisible();
	await expect(wish.getByTestId('reserved')).toHaveText('Besorgst du');

	const ideas = mama.getByTestId('gift-ideas');
	await ideas.getByLabel('Idee').fill('Puzzle mit Einhorn');
	await ideas.getByRole('button', { name: 'Merken' }).click();
	await expect(mama.getByText('Idee gespeichert – geheim.')).toBeVisible();
	await expect(ideas.getByTestId('gift-idea')).toContainText('von Mama');
	await axe(mama);

	// Am Tablet ohne Anmeldung: weder „wird besorgt“ noch geheime Ideen
	await tablet.goto('/kiosk/family?tab=wishes');
	await tablet.getByTestId('wish-person-Lina').click();
	await expect(tablet.getByTestId('kiosk-wish')).toContainText('Fahrrad');
	await expect(tablet.getByText('wird besorgt')).toBeHidden();
	await expect(tablet.getByText('Geheime Ideen')).toBeHidden();

	// Lina angemeldet: eigener Zettel ohne Verrat, neuer Wunsch
	await tablet.goto('/kiosk');
	await openArea(tablet, /Familie/);
	await tablet.getByRole('tab', { name: /Wünsche/ }).click();
	await tablet.getByTestId('member-Lina').click();
	const html = await tablet.content();
	expect(html).not.toContain('Puzzle mit Einhorn');
	await expect(tablet.getByTestId('wish-person-Lina')).toHaveAttribute('aria-pressed', 'true');
	await expect(tablet.getByText('wird besorgt')).toBeHidden();
	await tablet.getByLabel('Ich wünsche mir').fill('Einhorn-Kuscheltier');
	await tablet.getByRole('button', { name: 'Dazu' }).click();
	await expect(tablet.getByTestId('kiosk-wish')).toHaveCount(2);
	await axe(tablet);
	await signOutTablet();

	// Die Seite für Lina liefert keine Spur der Reservierung oder Idee
	const rows = await sql<{ title: string; reserved_by: string | null }[]>`
		select title, reserved_by from wishes where member_id = ${linaId} order by created_at`;
	expect(rows.map((r) => r.title)).toEqual(['Fahrrad', 'Einhorn-Kuscheltier']);
	expect(rows[0].reserved_by).not.toBeNull();

	await mama.goto('/app/wishes?fuer=' + linaId);
	await expect(mama.getByTestId('wish')).toHaveCount(2);
});

test('Ausflüge: Idee sammeln, mitwollen, als Termin eintragen', async () => {
	await mama.goto('/app/family');
	const sunday = (() => {
		const d = new Date(`${today}T12:00:00Z`);
		d.setUTCDate(d.getUTCDate() + ((7 - d.getUTCDay()) % 7));
		return d.toISOString().slice(0, 10);
	})();
	await mama.getByLabel('Was?').fill('Weihnachtsmarkt');
	await mama.getByLabel('Wo? (optional)').fill('Altstadt');
	await mama.getByLabel('Veranstaltung ab (optional)').fill(today);
	await mama.getByLabel('bis', { exact: true }).fill(sunday);
	await mama.getByRole('button', { name: 'Speichern' }).click();
	await expect(mama.getByText('Idee gespeichert.')).toBeVisible();
	await mama.getByLabel('Was?').fill('Zoo');
	await mama.getByLabel('Wetter').selectOption('outdoor');
	await mama.getByRole('button', { name: 'Speichern' }).click();
	await expect(mama.getByTestId('outing')).toHaveCount(2);
	// Die Veranstaltung, die bald endet, ist der Tipp
	await expect(mama.getByTestId('outing').filter({ hasText: 'Weihnachtsmarkt' })).toContainText(
		'Tipp fürs Wochenende'
	);
	await axe(mama);

	// Ben will am Tablet in den Zoo
	await tablet.goto('/kiosk/family?tab=outings');
	const zoo = tablet.getByTestId('kiosk-outing').filter({ hasText: 'Zoo' });
	await zoo.getByRole('button', { name: /Zoo: will ich/ }).click();
	await tablet.getByTestId('member-Ben').click();
	// Unter Last in CI kommt die Live-Aktualisierung auch mal später
	await expect(zoo.getByRole('button', { name: 'Zoo: will ich (2)' })).toBeVisible({
		timeout: 15_000
	});
	await axe(tablet);
	await signOutTablet();

	// Planen: ganztägiger Termin mit Mama und Ben
	await mama.reload();
	const row = mama.getByTestId('outing').filter({ hasText: 'Zoo' });
	await row.getByRole('button', { name: 'Planen' }).click();
	await row.getByLabel('An welchem Tag?').fill(sunday);
	await row.getByRole('button', { name: 'In den Kalender' }).click();
	await expect(mama.getByText('Im Kalender eingetragen.')).toBeVisible();
	const [event] = await sql<{ all_day: boolean; start_date: string; member_ids: string[] }[]>`
		select all_day, start_date, member_ids from events
		where family_id = ${familyId} and title = '🌳 Zoo'`;
	expect(event).toMatchObject({ all_day: true, start_date: sunday });
	expect(event.member_ids).toHaveLength(2);

	await row.getByRole('button', { name: 'Gemacht' }).click();
	await expect(mama.getByText('Schön! Als gemacht vermerkt.')).toBeVisible();
	await expect(row).toContainText('zuletzt am');
});

test('Sprachnachrichten in beide Richtungen', async ({ browser }) => {
	// Vom Handy ans Tablet (der Upload, den die Aufnahme-Taste schickt)
	const origin = { origin: `http://localhost:${process.env.E2E_PORT ?? 4174}` };
	const sent = await mama.request.post('/app/messages/send', {
		headers: origin,
		multipart: {
			audio: { name: 'nachricht', mimeType: 'audio/webm', buffer: WEBM },
			durationMs: '4200',
			to: ''
		}
	});
	expect(sent.status(), await sent.text()).toBe(200);
	// Keine Audiodatei → abgelehnt
	const bad = await mama.request.post('/app/messages/send', {
		headers: origin,
		multipart: {
			audio: { name: 'x', mimeType: 'audio/webm', buffer: Buffer.from('<html>nope</html>xxxx') },
			durationMs: '4200'
		}
	});
	expect(bad.status()).toBe(400);
	expect(((await bad.json()) as { error: string }).error).toBe('Das ist keine Aufnahme.');

	await tablet.goto('/kiosk');
	await expect(focusItem(tablet, 'voice')).toContainText('Neue Sprachnachricht');
	await expect(focusItem(tablet, 'voice')).toContainText('von Mama');
	await focusItem(tablet, 'voice').click();
	await expect(tablet).toHaveURL(/tab=voice/);
	const msg = tablet.getByTestId('voice-message').first();
	await expect(msg).toHaveAttribute('data-new', 'true');
	await expect(msg).toContainText('0:04');
	await msg.getByRole('button', { name: /Von Mama an alle abspielen/ }).click();
	await expect(msg).toHaveAttribute('data-new', 'false');
	await expect(tablet.getByTestId('badge-family')).toBeHidden();

	// Abspielen nur für die Familie
	const [{ id }] = await sql<{ id: string }[]>`
		select id from voice_messages where family_id = ${familyId} and from_device = false`;
	const audio = await tablet.request.get(`/media/voice/${id}`);
	expect(audio.headers()['content-type']).toBe('audio/webm');
	const stranger = await browser.newContext();
	expect(
		(
			await stranger.request.get(
				`http://localhost:${process.env.E2E_PORT ?? 4174}/media/voice/${id}`
			)
		).status()
	).toBe(401);
	await stranger.close();

	// An Lina: am Tablet hört sie nur Lina – nicht Ben und nicht, wer gerade vorbeikommt
	const toLina = await mama.request.post('/app/messages/send', {
		headers: origin,
		multipart: {
			audio: { name: 'nachricht', mimeType: 'audio/webm', buffer: WEBM },
			durationMs: '3000',
			to: linaId
		}
	});
	expect(toLina.status(), await toLina.text()).toBe(200);
	const [{ id: linaMsg }] = await sql<{ id: string }[]>`
		select id from voice_messages where family_id = ${familyId} and to_member_id = ${linaId}`;
	const status = async () => (await tablet.request.get(`/media/voice/${linaMsg}`)).status();
	expect(await status()).toBe(403);
	await tablet.reload();
	// „an Lina“ – für Lina selbst „an dich“
	const forLina = tablet
		.getByTestId('voice-message')
		.filter({ has: tablet.getByRole('button', { name: / an (Lina|dich) (gesperrt|abspielen)/ }) });
	await forLina.getByRole('button', { name: /gesperrt/ }).click();
	await expect(tablet.getByText('Nur für Lina – Lina, tippe unten auf dein Bild 👇')).toBeVisible();
	await tablet.getByTestId('member-Ben').click();
	await expect(tablet.getByTestId('member-Ben')).toHaveAttribute('aria-pressed', 'true');
	expect(await status()).toBe(403);
	await expect(forLina.getByRole('button', { name: /gesperrt/ })).toBeVisible();
	await tablet.getByTestId('member-Lina').click();
	await expect(forLina.getByRole('button', { name: /an dich abspielen/ })).toBeVisible();
	expect(await status()).toBe(200);
	await signOutTablet();

	// Vom Tablet an Mama: Lina nimmt auf
	await tablet.getByRole('button', { name: 'Wer spricht?' }).click();
	await tablet.getByTestId('member-Lina').click();
	await tablet.getByRole('radio', { name: /Mama/ }).click();
	await tablet.getByRole('button', { name: 'Lina spricht' }).click();
	await expect(tablet.getByRole('button', { name: /Aufnahme läuft/ })).toBeVisible();
	await tablet.waitForTimeout(1_200);
	await tablet.getByRole('button', { name: /Aufnahme läuft/ }).click();
	await expect(tablet.getByText('Geschickt! 📨')).toBeVisible();
	await expect(tablet.getByTestId('voice-message').filter({ hasText: 'Von dir' })).toBeVisible();
	await axe(tablet);
	await signOutTablet();

	await expect
		.poll(async () => (await messages()).map((m) => m.title), { timeout: 10_000 })
		.toContain('🎙️ Sprachnachricht von Lina');
	await mama.goto('/app/messages');
	const fromLina = mama.getByTestId('voice-message').filter({ hasText: 'Von Lina' });
	await expect(fromLina).toContainText('an dich');
	await expect(fromLina).toHaveAttribute('data-new', 'true');
	await axe(mama);
	// Ältere als 7 Tage verschwinden (Aufräumen läuft stündlich) – hier nur die Abfrage
	const rows = await sql`select 1 from voice_messages where family_id = ${familyId}`;
	expect(rows).toHaveLength(3);
});

test('Heute vor einem Jahr: Foto auf der Startseite und im Bildschirmschoner', async () => {
	const jpg = readFileSync(new URL('./fixtures/foto-strand.jpg', import.meta.url));
	const lastYear = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;
	// Am 29. Februar gibt es kein „vor einem Jahr“
	test.skip(today.endsWith('02-29'), 'Schalttag');
	const [{ id: photoId }] = await sql<{ id: string }[]>`
		insert into photos (family_id, source, mime, taken_at, data, thumb)
		values (${familyId}, 'upload', 'image/jpeg', ${`${lastYear}T12:00:00+01:00`}, ${jpg}, ${jpg})
		returning id`;
	await tablet.goto('/kiosk');
	const memory = focusItem(tablet, 'memory');
	await expect(memory).toContainText('Heute vor einem Jahr');
	await expect(memory).toContainText('Ein Foto von damals');
	await expect(memory.locator('img')).toHaveAttribute('src', `/media/photo/${photoId}?thumb`);
	const saver = (await (await tablet.request.get('/kiosk/screensaver')).json()) as {
		memories: { id: string; caption: string }[];
	};
	expect(saver.memories).toEqual([{ id: photoId, caption: 'Heute vor einem Jahr' }]);
});

test('Abendroutine am Tablet und Aufsteh-Ampel', async () => {
	// Das Abendfenster darf nicht über Mitternacht gehen
	test.skip(minutesToday() > 23 * 60 + 10 || minutesToday() < 50, 'kurz vor oder nach Mitternacht');
	await mama.goto('/app/more');
	await mama.getByRole('link', { name: /Abendroutine/ }).click();
	const plan = mama.getByRole('form', { name: 'Abendroutine von Lina' });
	await expect(plan).toContainText('(noch nicht eingerichtet)');
	await plan.getByLabel('Schlafenszeit', { exact: true }).fill(berlinClock(20));
	await plan.getByLabel('Routine beginnt (Min. vorher)').fill('45');
	await plan
		.getByLabel('Abend-Schritte (ein Schritt je Zeile, Symbol vorne)')
		.fill('🪥 Zähne putzen\n👕 Schlafanzug\nVorlesen');
	const wake = berlinClock(5);
	for (const day of ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']) {
		await plan.getByLabel(day, { exact: true }).fill(wake);
	}
	await plan.getByRole('button', { name: 'Speichern' }).click();
	await expect(mama.getByText('Abendroutine gespeichert.')).toBeVisible();
	await expect(plan).not.toContainText('(noch nicht eingerichtet)');
	await expect(plan.getByLabel('Abend-Schritte (ein Schritt je Zeile, Symbol vorne)')).toHaveValue(
		'🪥 Zähne putzen\n👕 Schlafanzug\n⭐ Vorlesen'
	);
	await axe(mama);

	// Tablet: Abendansicht statt Übersicht
	await tablet.goto('/kiosk');
	const card = tablet.getByTestId('evening-Lina');
	await expect(card).toBeVisible();
	await expect(card).toContainText(`Ins Bett um ${berlinClock(20)}`);
	await expect(card.getByTestId('evening-remaining')).toContainText(/noch (19|20) Minuten/);
	// Abhaken nur nach Anmeldung: erst fragt das Tablet, wer es ist
	const steps = await card.getByTestId('evening-step').all();
	await steps[0].click();
	await expect(tablet.getByText('Lina, tippe unten auf dein Bild 👇')).toBeVisible();
	await tablet.getByTestId('member-Lina').click();
	await expect(steps[0]).toHaveAttribute('aria-pressed', 'true');
	for (const step of steps.slice(1)) await step.click();
	// Standard: 10 Punkte für die ganze Routine
	await expect(tablet.getByText('Lina ist bettfertig! +10 Punkte. Gute Nacht')).toBeVisible();
	await expect
		.poll(async () => {
			const [row] = await sql<{ evening: string[] }[]>`
				select evening from morning_progress where member_id = ${linaId} and day = ${today}`;
			return row?.evening.length ?? 0;
		})
		.toBe(3);
	await axe(tablet);
	await signOutTablet();
	await tablet.getByRole('button', { name: 'Übersicht' }).click();
	await expect(tablet.getByTestId('start')).toBeVisible();

	// Weggetippt: der Knopf unten rechts holt die Abendroutine zurück – auch von anderen Seiten
	const fab = tablet.getByTestId('quick-fab');
	await expect(fab).toHaveAccessibleName('Gerade wichtig: 1');
	await fab.click();
	const item = tablet.getByTestId('quick-evening');
	await expect(item).toContainText('Abendroutine');
	await expect(item).toContainText('Lina ✓');
	await axe(tablet);
	await item.click();
	await expect(card).toBeVisible();
	// Die gezeigte Ansicht steht nicht nochmal im Knopf
	await expect(fab).toBeHidden();
	await tablet.getByRole('button', { name: 'Übersicht' }).click();
	await expect(tablet).toHaveURL(/\/kiosk$/);
	await expect(tablet.getByTestId('start')).toBeVisible();
	await openArea(tablet, /Aufgaben/);
	await expect(tablet).toHaveURL(/\/kiosk\/chores/);
	await fab.click();
	await tablet.getByTestId('quick-evening').click();
	await expect(card).toBeVisible();
	await tablet.getByRole('button', { name: 'Übersicht' }).click();

	// Vollbild-Ampel: vormittags gelb (gleich aufstehen), nachmittags rot (Zeit von morgen)
	await tablet.goto('/kiosk/ampel');
	const ampel = tablet.getByTestId('ampel');
	const expected = minutesToday() < 12 * 60 ? 'yellow' : 'red';
	await expect(ampel).toHaveAttribute('data-state', expected);
	await expect(ampel).toContainText(
		expected === 'yellow' ? 'Gleich darfst du aufstehen' : 'Noch liegen bleiben'
	);
	await axe(tablet);
});
