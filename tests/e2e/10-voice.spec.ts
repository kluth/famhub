import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import {
	MOCK_URL,
	TABLET,
	addChild,
	createFamily,
	gotoReady,
	newPage,
	pairTablet,
	voiceReady,
	gotoOpen
} from './helpers';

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

type Voice = { spokenVia: string | null; sendText(t: string): Promise<void> };
type TtsLog = {
	spoken: { via: string; text: string; voice: string; model: string }[];
	elevenHeard: { bytes: number; model: string; language: string; keyterms: string[] }[];
};
const ELEVEN_KEY = 'sk_test_famhub_1234567890';

async function ttsLog(): Promise<TtsLog> {
	return (await (await tablet.request.get(`${MOCK_URL}/mock/tts`)).json()) as TtsLog;
}

let parent: Page;
let tablet: Page;

/** Wie die Browser-Spracherkennung: schon erkannter Text an den Server */
async function say(text: string, pending?: unknown): Promise<Reply> {
	const res = await tablet.request.post('/kiosk/voice', { data: { text, pending } });
	expect(res.status()).toBe(200);
	return (await res.json()) as Reply;
}

async function saveVoice(enabled: boolean, wakeWord = 'hallo computer') {
	await gotoOpen(parent, '/app/settings');
	const box = parent.getByTestId('voice-enabled');
	if (enabled) await box.check();
	else await box.uncheck();
	await parent.getByLabel('Aktivierungswort').selectOption(wakeWord);
	// Die Tests prüfen das Vorlesen – auch wenn sie nachts laufen
	await parent.getByTestId('whisper-at-night').uncheck();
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

	await gotoReady(parent, '/app/chores');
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

	await gotoOpen(parent, '/app/settings');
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
	// Beide fertig: die Aufgabe steht jetzt bei „Erledigt heute“
	const row = parent.getByTestId('finished-Zähne putzen');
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
	// Vorgelesen mit der Stimme vom Server (Piper), nicht von Fully Kiosk
	await expect
		.poll(() =>
			tablet.evaluate(() => (window as unknown as { famhubVoice: Voice }).famhubVoice.spokenVia)
		)
		.toBe('server');
	const tts = await ttsLog();
	expect(tts.spoken.at(-1)).toMatchObject({ via: 'server', voice: 'thorsten' });
	expect(tts.spoken.at(-1)?.text).toContain('Ich zeige dir');
	// Schließt nach ein paar Sekunden von selbst
	await expect(tablet.getByTestId('voice-overlay')).toBeHidden({ timeout: 15_000 });
});

test('Sprach-Timer verkleinern: läuft weiter im Schnellzugriff, kommt am Ende zurück', async () => {
	await tablet.goto('/kiosk');
	await voiceReady(tablet);
	await tablet.evaluate(async () => {
		await (window as unknown as { famhubVoice: Voice }).famhubVoice.sendText(
			'Stell einen Timer auf 9 Sekunden'
		);
	});
	const timer = tablet.getByTestId('timer');
	await expect(timer).toBeVisible();
	await timer.getByRole('button', { name: 'Timer verkleinern' }).click();
	await expect(timer).toBeHidden();
	const fab = tablet.getByTestId('quick-fab');
	await fab.click();
	await expect(tablet.getByTestId('quick-timer')).toContainText(/noch \d s/);
	await tablet.getByTestId('quick-timer').click();
	await expect(timer).toBeVisible();
	await timer.getByRole('button', { name: 'Timer verkleinern' }).click();
	await expect(timer).toBeHidden();
	// Zeit um: wieder groß
	await expect(timer.getByTestId('timer-left')).toHaveText('Fertig! 🎉', { timeout: 15_000 });
	await expect(timer).toBeHidden({ timeout: 12_000 });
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

test('Vorlesen lassen kann das Tablet nur eigene Antworten', async () => {
	const speak = (text: string) => tablet.request.post('/kiosk/voice/speech', { data: { text } });
	expect((await speak('Ich verbrauche euer ElevenLabs-Guthaben')).status()).toBe(403);
	expect((await speak('Ich habe nichts gehört.')).status()).toBe(200);

	const reply = await say('Wie spät ist es?');
	const res = await speak(reply.say);
	expect(res.status()).toBe(200);
	expect(res.headers()['content-type']).toMatch(/^audio\//);
	// Eltern-Handys und andere Geräte bekommen kein Audio (Weiterleitung zum Koppeln)
	const other = await parent.request.post('/kiosk/voice/speech', {
		data: { text: reply.say },
		maxRedirects: 0
	});
	expect(other.status()).toBe(303);
});

test('ElevenLabs: Schlüssel prüfen, Stimme wählen, damit erkennen und vorlesen', async () => {
	await gotoOpen(parent, '/app/settings');
	const section = parent.locator('#sprachausgabe');
	const save = section.getByRole('button', { name: 'Speichern' });

	// Ohne Schlüssel geht ElevenLabs nicht
	await section.getByLabel('Sprachausgabe').selectOption('elevenlabs');
	await save.click();
	await expect(parent.getByText('Für ElevenLabs fehlt noch der API-Schlüssel.')).toBeVisible();

	await section.getByLabel('API-Schlüssel').fill('sk_falsch_falsch_falsch');
	await save.click();
	await expect(parent.getByText(/ElevenLabs lehnt den API-Schlüssel ab/)).toBeVisible();

	await section.getByLabel('Spracherkennung').selectOption('elevenlabs');
	await section.getByLabel('Sprachausgabe').selectOption('elevenlabs');
	await section.getByLabel('API-Schlüssel').fill(ELEVEN_KEY);
	await save.click();
	await expect(parent.getByText('ElevenLabs-Schlüssel geprüft und gespeichert.')).toBeVisible();
	// Der Schlüssel wird nie wieder angezeigt, nur dass einer da ist
	await expect(section.getByLabel('API-Schlüssel')).toHaveValue('');
	await expect(section.getByLabel('API-Schlüssel')).toHaveAttribute('placeholder', /gespeichert/);
	expect(await parent.content()).not.toContain(ELEVEN_KEY);
	await expect(section.getByLabel('Stimme')).toHaveValue('voiceAnna01');
	await section.getByLabel('Stimme').selectOption('voiceBen02');
	await save.click();
	await expect(parent.getByText('Spracherkennung und Sprachausgabe gespeichert.')).toBeVisible();
	await expect(parent.getByTestId('voice-stt-status')).toContainText('über ElevenLabs');

	// Hörprobe auf dem Handy
	await section.getByRole('button', { name: 'Hörprobe' }).click();
	await expect(parent.getByTestId('voice-sample-note')).toContainText(/ElevenLabs/);
	expect((await ttsLog()).spoken.at(-1)).toMatchObject({
		via: 'elevenlabs',
		voice: 'voiceBen02',
		model: 'eleven_flash_v2_5'
	});
	// Gespeichert: die zweite Hörprobe kostet kein ElevenLabs-Kontingent mehr
	const elevenCalls = async () =>
		(await ttsLog()).spoken.filter((x) => x.via === 'elevenlabs').length;
	const before = await elevenCalls();
	await parent.reload();
	await section.getByRole('button', { name: 'Hörprobe' }).click();
	await expect(parent.getByTestId('voice-sample-note')).toContainText(/ElevenLabs/);
	expect(await elevenCalls()).toBe(before);
	await parent.reload();
	const saved = parent.getByTestId('speech-saved');
	await expect(saved).toContainText('Eine Ansage gespeichert');
	await expect(saved).toContainText('1-mal wiederverwendet');
	await expect(saved).toContainText(/etwa 55 Zeichen/);
	await expect(section.getByLabel('Ansagen Satz für Satz speichern')).toBeChecked();

	// Aufnahme vom Tablet geht jetzt an ElevenLabs – mit Namen als Fachbegriffe
	await tablet.request.post(`${MOCK_URL}/mock/stt`, {
		data: { text: 'Was gibt es heute zu essen?' }
	});
	const wav = readFileSync('tests/e2e/fixtures/hallo-tablet.wav');
	const origin = new URL(tablet.url()).origin;
	const res = await tablet.request.post('/kiosk/voice', {
		headers: { origin },
		multipart: { audio: { name: 'sprache.wav', mimeType: 'audio/wav', buffer: wav } }
	});
	const reply = (await res.json()) as Reply;
	expect(reply.transcript).toBe('Was gibt es heute zu essen?');
	const heard = (await ttsLog()).elevenHeard.at(-1)!;
	expect(heard).toMatchObject({ bytes: wav.length, model: 'scribe_v3', language: 'de' });
	expect(heard.keyterms).toEqual(expect.arrayContaining(['Lina', 'Tom', 'Zähne putzen']));

	// …und das Tablet liest mit ElevenLabs vor
	await tablet.reload();
	await voiceReady(tablet);
	await tablet.evaluate(async () => {
		await (window as unknown as { famhubVoice: Voice }).famhubVoice.sendText('Wie spät ist es?');
	});
	await expect
		.poll(async () => (await ttsLog()).spoken.at(-1))
		.toMatchObject({
			via: 'elevenlabs',
			voice: 'voiceBen02',
			text: expect.stringMatching(/^Es ist/)
		});

	// Gespeicherte Ansagen lassen sich löschen
	await parent.reload();
	await saved.getByRole('button', { name: 'Gespeicherte Ansagen löschen' }).click();
	await expect(parent.getByText(/gespeicherte Ansagen? gelöscht/)).toBeVisible();
	await expect(saved).toContainText('Noch keine');

	// Schlüssel löschen → zurück auf den eigenen Server
	await parent.getByTestId('eleven-forget').click();
	await expect(parent.getByText('ElevenLabs-Schlüssel gelöscht.')).toBeVisible();
	await expect(section.getByLabel('Spracherkennung')).toHaveValue('server');
	await expect(section.getByLabel('Sprachausgabe')).toHaveValue('server');
});

test('„Das Tablet spricht selbst“: Fully Kiosk liest vor', async () => {
	await gotoOpen(parent, '/app/settings');
	const section = parent.locator('#sprachausgabe');
	await section.getByLabel('Sprachausgabe').selectOption('tablet');
	await section.getByRole('button', { name: 'Speichern' }).click();
	await expect(parent.getByText('Spracherkennung und Sprachausgabe gespeichert.')).toBeVisible();
	await section.getByRole('button', { name: 'Hörprobe' }).click();
	await expect(parent.getByTestId('voice-sample-note')).toContainText('nur am Tablet');

	await expect
		.poll(async () => {
			await tablet.evaluate(async () => {
				await (window as unknown as { famhubVoice: Voice }).famhubVoice.sendText('Danke');
			});
			return tablet.evaluate(
				() => (window as unknown as { famhubVoice: Voice }).famhubVoice.spokenVia
			);
		})
		.toBe('fully');
	const spoken = await tablet.evaluate(() => (window as unknown as { spoken: string[] }).spoken);
	expect(spoken.length).toBeGreaterThan(0);
});

test('Ausschalten nimmt das Mikrofon vom Tablet', async () => {
	await saveVoice(false);
	await expect(tablet.getByTestId('voice-mic')).toHaveCount(0, { timeout: 10_000 });
	const off = await tablet.request.post('/kiosk/voice', { data: { text: 'Hallo' } });
	expect(off.status()).toBe(403);
});
