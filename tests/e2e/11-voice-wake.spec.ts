import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { MOCK_URL, TABLET, createFamily, newPage, pairTablet, gotoOpen } from './helpers';

// Echtes Mikrofon-Signal: Chromium spielt die Datei als Mikrofon ab (in Schleife).
// „Hallo Tablet.“ – kurze Pause – „Wie spät ist es?“ – Stille
test.use({
	launchOptions: {
		args: [
			'--use-fake-ui-for-media-stream',
			'--use-fake-device-for-media-stream',
			`--use-file-for-fake-audio-capture=${resolve('tests/e2e/fixtures/hallo-tablet.wav')}`,
			'--autoplay-policy=no-user-gesture-required'
		]
	}
});

const MAMA = {
	name: 'Mama',
	email: `mama.hallo.${Date.now()}@example.test`,
	password: 'hallo-tablet-123',
	family: 'Familie Hallo'
};

test('Aktivierungswort am Tablet erkannt, Satz danach per Whisper verstanden', async ({
	browser
}) => {
	test.setTimeout(90_000);
	const parent = await createFamily(browser, MAMA);
	await gotoOpen(parent, '/app/settings');
	await parent.getByTestId('voice-enabled').check();
	await parent.getByLabel('Aktivierungswort').selectOption('hallo tablet');
	// Der Test prüft das Vorlesen – auch wenn er nachts läuft
	await parent.getByTestId('whisper-at-night').uncheck();
	await parent
		.getByTestId('voice-enabled')
		.locator('xpath=ancestor::form')
		.getByRole('button', { name: 'Speichern' })
		.click();
	await expect(parent.getByText(/Sprachsteuerung eingeschaltet/)).toBeVisible();

	// Jede Erkennung liefert denselben Satz – die Datei läuft ja in Schleife
	for (let i = 0; i < 3; i++) {
		await parent.request.post(`${MOCK_URL}/mock/stt`, { data: { text: 'Wie spät ist es?' } });
	}
	const before = ((await (await parent.request.get(`${MOCK_URL}/mock/stt`)).json()) as unknown[])
		.length;

	const tablet = await newPage(browser, TABLET);
	await tablet.addInitScript(() => {
		const w = window as unknown as { spoken: string[]; fully: unknown };
		w.spoken = [];
		w.fully = { textToSpeech: (text: string) => w.spoken.push(text) };
	});
	await pairTablet(parent, tablet);

	const mic = tablet.getByTestId('voice-mic');
	await expect(mic).toBeVisible();
	// Modell laden (~45 MB) und zuhören
	await expect(mic).toHaveAttribute('data-status', /listening|recording|thinking|speaking/, {
		timeout: 60_000
	});

	await expect(tablet.getByTestId('voice-overlay')).toBeVisible({ timeout: 30_000 });
	await expect(tablet.getByTestId('voice-reply')).toContainText(/Es ist .+\./, {
		timeout: 30_000
	});
	// Vorgelesen mit der Stimme vom Server, abgespielt über den laufenden AudioContext
	await expect
		.poll(async () => {
			const log = (await (await parent.request.get(`${MOCK_URL}/mock/tts`)).json()) as {
				spoken: { via: string; text: string }[];
			};
			return log.spoken.filter((s) => s.via === 'server').map((s) => s.text);
		})
		.toContainEqual(expect.stringMatching(/^Es ist /));
	await expect
		.poll(() =>
			tablet.evaluate(
				() =>
					(window as unknown as { famhubVoice: { spokenVia: string | null } }).famhubVoice.spokenVia
			)
		)
		.toBe('server');

	const received = (await (await parent.request.get(`${MOCK_URL}/mock/stt`)).json()) as {
		wav: boolean;
		bytes: number;
	}[];
	const upload = received[before];
	expect(upload.wav).toBe(true);
	// 16 kHz, 16 bit: mindestens eine Sekunde Sprache, höchstens 12 Sekunden
	expect(upload.bytes).toBeGreaterThan(32_000);
	expect(upload.bytes).toBeLessThan(12 * 32_000 + 44);
	await tablet.context().close();
});
