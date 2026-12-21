import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { MOCK_URL, TABLET, addChild, createFamily, newPage, pairTablet } from './helpers';

test.describe.configure({ mode: 'serial' });

const PAPA = {
	name: 'Papa',
	email: 'papa.sprache@example.test',
	password: 'sprich-mit-mir-123',
	family: 'Familie Plapper'
};

type Reply = {
	transcript: string;
	say: string;
	navigate?: string;
	pending?: unknown;
	understood: boolean;
};

let parent: Page;
let tablet: Page;

/** Wie die Browser-Spracherkennung: schon erkannter Text an den Server */
async function say(text: string, pending?: unknown): Promise<Reply> {
	const res = await tablet.request.post('/kiosk/voice', { data: { text, pending } });
	expect(res.status()).toBe(200);
	return (await res.json()) as Reply;
}

async function saveVoice(enabled: boolean, wakeWord = 'hallo computer') {
	await parent.goto('/app/settings');
	const box = parent.getByTestId('voice-enabled');
	if (enabled) await box.check();
	else await box.uncheck();
	await parent.getByLabel('Aktivierungswort').selectOption(wakeWord);
	await box.locator('xpath=ancestor::form').getByRole('button', { name: 'Speichern' }).click();
	await expect(
		parent.getByText(
			enabled
				? 'Sprachsteuerung eingeschaltet. Das Tablet fragt gleich nach dem Mikrofon.'
				: 'Sprachsteuerung ausgeschaltet.'
		)
	).toBeVisible();
}

test.beforeAll(async ({ browser }) => {
	parent = await createFamily(browser, PAPA);
	await addChild(parent, 'Lina');
	await addChild(parent, 'Tom', '4321');

	await parent.goto('/app/chores');
	await parent.getByRole('button', { name: 'Neue Aufgabe' }).click();
	const form = parent.locator('form[action="?/create"]');
	await form.getByRole('button', { name: '🪥 Zähne putzen' }).click();
	await form.getByRole('button', { name: '⭐ 5', exact: true }).click();
	await form.getByRole('button', { name: 'Aufgabe anlegen' }).click();
	await expect(parent.getByRole('button', { name: 'Neue Aufgabe' })).toBeVisible();

	tablet = await newPage(browser, TABLET);
	// Sprachausgabe von Fully Kiosk nachbilden und mitschreiben
	await tablet.addInitScript(() => {
		const w = window as unknown as { spoken: string[]; fully: unknown };
		w.spoken = [];
		w.fully = { textToSpeech: (text: string) => w.spoken.push(text) };
	});
	await pairTablet(parent, tablet);
});

test('Eltern schalten die Sprachsteuerung ein – das Tablet zeigt sofort das Mikrofon', async () => {
	await expect(tablet.getByTestId('voice-mic')).toHaveCount(0);
	const off = await tablet.request.post('/kiosk/voice', { data: { text: 'Wie spät ist es?' } });
	expect(off.status()).toBe(403);

	await parent.goto('/app/settings');
	await expect(parent.getByTestId('voice-stt-status')).toContainText(
		'Spracherkennung (Whisper) auf dem Server ist erreichbar'
	);
	await saveVoice(true);
	await expect(tablet.getByTestId('voice-mic')).toBeVisible({ timeout: 10_000 });
});

test('Kinder ohne PIN haken per Name ab, Kinder mit PIN brauchen die Freigabe', async () => {
	const lina = await say('Ich bin Lina, ich habe Zähne geputzt.');
	expect(lina.say).toBe('Super, Lina! Zähne putzen ist abgehakt. Dafür bekommst du 5 Punkte.');
	expect((await say('Ich bin Lina und ich hab Zähne geputzt')).say).toBe(
		'Lina, das ist heute schon erledigt.'
	);

	const tom = await say('Ich bin Tom, ich habe Zähne geputzt.');
	expect(tom.say).toBe('Tom, dafür musst du dich bitte erst unten auf deinem Bild anmelden.');

	// Ohne Namen fragt das Tablet nach
	const who = await say('Ich habe Zähne geputzt');
	expect(who.say).toBe('Wer bist du? Sag bitte deinen Namen.');
	expect(who.pending).toBeTruthy();
	expect((await say('Tom', who.pending)).say).toContain('dafür musst du dich bitte erst');

	// Kinder ohne PIN: deutlich als eingeschaltet erkennbar, kein ausgegrautes Häkchen
	await parent.goto('/app/members');
	await parent.getByRole('link', { name: /Lina/ }).click();
	await expect(parent.getByTestId('voice-by-name-auto')).toContainText('Eingeschaltet');
	await expect(parent.getByTestId('voice-by-name')).toHaveCount(0);

	await parent.goto('/app/members');
	await parent.getByRole('link', { name: /Tom/ }).click();
	await expect(parent.getByTestId('voice-by-name-auto')).toHaveCount(0);
	await parent.getByTestId('voice-by-name').check();
	await parent
		.getByTestId('voice-by-name')
		.locator('xpath=ancestor::form')
		.getByRole('button', { name: 'Speichern' })
		.click();
	await expect(parent.getByText('Sprachsteuerung gespeichert.')).toBeVisible();

	const again = await say('Ich habe Zähne geputzt');
	expect((await say('Das ist Tom', again.pending)).say).toBe(
		'Super, Tom! Zähne putzen ist abgehakt. Dafür bekommst du 5 Punkte.'
	);
	expect((await say('Wie viele Punkte hat Lina?')).say).toContain('Lina');

	await parent.goto('/app/chores');
	const row = parent.getByTestId('today-Zähne putzen');
	await expect(row.getByRole('button', { name: /Lina hat es erledigt/ })).toBeVisible();
	await expect(row.getByRole('button', { name: /Tom hat es erledigt/ })).toBeVisible();
});

test('Einkaufsliste per Sprache füllen und vorlesen lassen', async () => {
	const add = await say('Schreib Milch und Bananen auf die Einkaufsliste');
	expect(add.say).toBe('Okay. Milch und Bananen stehen jetzt auf der Liste Supermarkt.');

	await parent.goto('/app/shopping');
	await expect(parent.getByTestId('item').filter({ hasText: 'Milch' })).toBeVisible();
	await expect(parent.getByTestId('item').filter({ hasText: 'Bananen' })).toBeVisible();

	const read = await say('Was steht auf der Einkaufsliste?');
	expect(read.say).toContain('Milch');
	expect(read.say).toContain('Bananen');
	expect((await say('Schreib Milch auf die Einkaufsliste')).say).toBe(
		'Okay. Milch stand schon drauf.'
	);
});

test('Am Tablet: Antwort wird angezeigt, vorgelesen und die Seite geöffnet', async () => {
	await tablet.evaluate(async () => {
		const voice = (window as unknown as { famhubVoice: { sendText(t: string): Promise<void> } })
			.famhubVoice;
		await voice.sendText('Zeig mir die Einkaufsliste');
	});
	await expect(tablet).toHaveURL(/\/kiosk\/shopping$/);
	await expect(tablet.getByTestId('voice-overlay')).toBeVisible();
	await expect(tablet.getByTestId('voice-transcript')).toContainText('Zeig mir die Einkaufsliste');
	await expect(tablet.getByTestId('voice-reply')).toContainText('Ich zeige dir');
	const spoken = await tablet.evaluate(() => (window as unknown as { spoken: string[] }).spoken);
	expect(spoken.at(-1)).toContain('Ich zeige dir');
	// Schließt nach ein paar Sekunden von selbst
	await expect(tablet.getByTestId('voice-overlay')).toBeHidden({ timeout: 15_000 });
});

test('Aufnahmen gehen an den Whisper-Dienst – mit Namen als Hinweis', async () => {
	await tablet.request.post(`${MOCK_URL}/mock/stt`, { data: { text: 'Wie spät ist es?' } });
	const wav = readFileSync('tests/e2e/fixtures/hallo-tablet.wav');
	// Wie der Browser: SvelteKit lehnt Formular-Uploads ohne eigene Herkunft ab
	const origin = new URL(tablet.url()).origin;
	const res = await tablet.request.post('/kiosk/voice', {
		headers: { origin },
		multipart: { audio: { name: 'sprache.wav', mimeType: 'audio/wav', buffer: wav } }
	});
	expect(res.status()).toBe(200);
	const reply = (await res.json()) as Reply;
	expect(reply.transcript).toBe('Wie spät ist es?');
	expect(reply.say).toMatch(/^Es ist .+\.$/);

	const received = (await (await tablet.request.get(`${MOCK_URL}/mock/stt`)).json()) as {
		wav: boolean;
		bytes: number;
		model: string;
		language: string;
		prompt: string;
	}[];
	const last = received.at(-1)!;
	expect(last).toMatchObject({ wav: true, bytes: wav.length, language: 'de' });
	expect(last.model).toBe('Systran/faster-whisper-small');
	expect(last.prompt).toContain('Lina');
	expect(last.prompt).toContain('Zähne putzen');

	// Stille → Whisper liefert nichts → freundliche Nachfrage
	const empty = await tablet.request.post('/kiosk/voice', {
		headers: { origin },
		multipart: { audio: { name: 'sprache.wav', mimeType: 'audio/wav', buffer: wav } }
	});
	expect(((await empty.json()) as Reply).say).toBe(
		'Ich habe dich leider nicht verstanden. Sag es bitte noch einmal.'
	);
});

test('Ausschalten nimmt das Mikrofon vom Tablet', async () => {
	await saveVoice(false);
	await expect(tablet.getByTestId('voice-mic')).toHaveCount(0, { timeout: 10_000 });
	const off = await tablet.request.post('/kiosk/voice', { data: { text: 'Hallo' } });
	expect(off.status()).toBe(403);
});
