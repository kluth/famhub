import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { MOCK_URL, TABLET, addChild, createFamily, newPage, pairTablet, gotoOpen } from './helpers';

/**
 * Anmeldung per Stimme mit dem echten Sprecher-Modell auf dem Server. Statt des Mikrofons
 * liefert ein Ersatz feste Aufnahmen: „Lina“ ist ein Stück der Testaufnahme, „Ben“ ein
 * künstlicher Klang. Gleiche Aufnahme → gleiches Merkmal, so bleibt der Test verlässlich.
 */
test.describe.configure({ mode: 'serial' });

const PARENT = {
	name: 'Mama',
	email: 'mama.stimme@example.test',
	password: 'stimme-geheim-123',
	family: 'Familie Stimme'
};

function wav(samples: Float32Array): Buffer {
	const data = Buffer.alloc(samples.length * 2);
	samples.forEach((v, i) =>
		data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), i * 2)
	);
	const head = Buffer.alloc(44);
	head.write('RIFF', 0);
	head.writeUInt32LE(36 + data.length, 4);
	head.write('WAVEfmt ', 8);
	head.writeUInt32LE(16, 16);
	head.writeUInt16LE(1, 20);
	head.writeUInt16LE(1, 22);
	head.writeUInt32LE(16000, 24);
	head.writeUInt32LE(32000, 28);
	head.writeUInt16LE(2, 32);
	head.writeUInt16LE(16, 34);
	head.write('data', 36);
	head.writeUInt32LE(data.length, 40);
	return Buffer.concat([head, data]);
}

const fixture = readFileSync('tests/e2e/fixtures/hallo-tablet.wav');
/** Die ersten 3 Sekunden der Testaufnahme (16 kHz, 16 bit, mono) */
const LINA = (() => {
	const at = fixture.indexOf('data') + 8;
	const samples = new Float32Array(48000);
	for (let i = 0; i < samples.length; i++) samples[i] = fixture.readInt16LE(at + i * 2) / 32768;
	return wav(samples);
})();
/** Ein Summen mit Obertönen – klingt nach niemandem aus der Familie */
const BEN = wav(
	Float32Array.from({ length: 48000 }, (_, i) => {
		const t = i / 16000;
		const f = 220 * (1 + 0.03 * Math.sin(2 * Math.PI * 4 * t));
		let v = 0;
		for (let h = 1; h < 12; h++) v += Math.sin(2 * Math.PI * f * h * t) / h;
		return 0.2 * v * (0.6 + 0.4 * Math.sin(2 * Math.PI * 3 * t) ** 2);
	})
);

let parent: Page;
let tablet: Page;

async function useVoices(page: Page) {
	await page.addInitScript(
		(voices: Record<string, string>) => {
			window.__famhubVoice = {
				record: async ({ onlevel }) => {
					onlevel?.(0.5);
					await new Promise((r) => setTimeout(r, 150));
					const who = localStorage.getItem('voice-who') ?? 'lina';
					const bytes = Uint8Array.from(atob(voices[who]), (c) => c.charCodeAt(0));
					return new Blob([bytes], { type: 'audio/wav' });
				}
			};
		},
		{ lina: LINA.toString('base64'), ben: BEN.toString('base64') }
	);
}

const speak = (page: Page, who: 'lina' | 'ben') =>
	page.evaluate((w) => localStorage.setItem('voice-who', w), who);

test.beforeAll(async ({ browser }) => {
	parent = await createFamily(browser, PARENT);
	await addChild(parent, 'Lina', '1234');
	await addChild(parent, 'Ben', '5678');
	tablet = await newPage(browser, TABLET);
	await useVoices(tablet);
	await pairTablet(parent, tablet);
});

test('Lina spricht am Tablet fünf Sätze nach', async () => {
	await speak(tablet, 'lina');
	await parent.goto('/app/members');
	await parent.getByRole('link', { name: /Lina/ }).click();
	const card = parent.getByTestId('voice-card');
	await expect(card.getByTestId('voice-count')).toContainText('Noch nicht eingelernt');
	await card.getByRole('button', { name: 'Mikrofon am Tablet öffnen' }).click();
	await expect(parent.getByText('Am Tablet „Küche“ geht jetzt das Mikrofon auf')).toBeVisible();
	const scan = tablet.getByTestId('voice-scan');
	await expect(scan.getByRole('heading', { name: 'Lina: Stimme einlernen' })).toBeVisible();
	await expect(tablet.getByTestId('voice-status')).toContainText('Gespeichert', {
		timeout: 30_000
	});
	await expect(scan).toBeHidden({ timeout: 10_000 });
	await expect(card.getByTestId('voice-count')).toContainText('Eingelernt (5 Aufnahmen)');
	await expect(tablet.getByTestId('voice-login')).toBeVisible();
});

test('Ben wird mit dem Handy eingelernt', async ({ browser }) => {
	const phone = await browser.newPage({ storageState: await parent.context().storageState() });
	await useVoices(phone);
	await phone.goto('/app/members');
	await speak(phone, 'ben');
	await phone.getByRole('link', { name: /Ben/ }).click();
	await phone
		.getByTestId('voice-card')
		.getByRole('button', { name: 'Mit diesem Mikrofon' })
		.click();
	await expect(phone.getByTestId('voice-status')).toContainText('Gespeichert', {
		timeout: 30_000
	});
	await phone.getByRole('button', { name: 'Schließen' }).last().click();
	await expect(phone.getByTestId('voice-count')).toContainText('Eingelernt (5 Aufnahmen)');
	await phone.close();
});

test('Etwas sagen meldet an – auch beim Antippen des eigenen Bilds', async () => {
	await speak(tablet, 'lina');
	await tablet.getByTestId('voice-login').click();
	await expect(tablet.getByTestId('voice-status')).toContainText('Hallo Lina', {
		timeout: 20_000
	});
	await expect(tablet.getByTestId('member-Lina')).toHaveAttribute('aria-pressed', 'true');
	await tablet.getByRole('button', { name: 'Abmelden' }).click();

	// Lina tippt auf Ben → abgelehnt, PIN als Ausweg
	await tablet.getByTestId('member-Ben').click();
	await expect(tablet.getByRole('heading', { name: 'Bist du Ben?' })).toBeVisible();
	await expect(tablet.getByTestId('voice-status')).toHaveText(
		'Ich bin mir nicht sicher, ob du Ben bist.',
		{ timeout: 20_000 }
	);
	await expect(tablet.getByRole('button', { name: 'Mit PIN' })).toBeVisible();
	await tablet.getByRole('button', { name: 'Abbrechen' }).click();

	await speak(tablet, 'ben');
	await tablet.getByTestId('member-Ben').click();
	await expect(tablet.getByTestId('voice-status')).toContainText('Hallo Ben', {
		timeout: 20_000
	});
	await expect(tablet.getByTestId('member-Ben')).toHaveAttribute('aria-pressed', 'true');
	await tablet.getByRole('button', { name: 'Abmelden' }).click();
});

test('Sprachbefehle wissen ohne Namen, wer spricht', async () => {
	await gotoOpen(parent, '/app/settings');
	const box = parent.getByTestId('voice-enabled');
	if (!(await box.isChecked())) {
		await box.check();
		await parent
			.locator('form[action="?/voice"]')
			.getByRole('button', { name: 'Speichern' })
			.click();
		await expect(parent.getByText('Sprachsteuerung eingeschaltet')).toBeVisible();
	}
	const origin = new URL(tablet.url()).origin;
	const ask = async (audio: Buffer) => {
		await tablet.request.post(`${MOCK_URL}/mock/stt`, {
			data: { text: 'Wie viele Punkte habe ich?' }
		});
		const res = await tablet.request.post('/kiosk/voice', {
			headers: { origin },
			multipart: { audio: { name: 'sprache.wav', mimeType: 'audio/wav', buffer: audio } }
		});
		return ((await res.json()) as { say: string }).say;
	};
	expect(await ask(LINA)).toMatch(/^Lina, du hast /);
	expect(await ask(BEN)).toMatch(/^Ben, du hast /);
});

test('Server prüft selbst: kaputte Aufnahmen, Ausschalten, Löschen', async () => {
	const origin = new URL(tablet.url()).origin;
	const bad = await tablet.request.post('/kiosk/voice/embed', {
		headers: { origin },
		multipart: { audio: { name: 'x.wav', mimeType: 'audio/wav', buffer: Buffer.from('kaputt') } }
	});
	expect(bad.status()).toBe(400);
	expect(await bad.json()).toMatchObject({ error: 'Die Aufnahme lässt sich nicht lesen.' });
	const short = await tablet.request.post('/kiosk/voice/embed', {
		headers: { origin },
		multipart: {
			audio: { name: 'x.wav', mimeType: 'audio/wav', buffer: wav(new Float32Array(8000)) }
		}
	});
	expect(await short.json()).toMatchObject({ error: 'Die Aufnahme ist zu kurz.' });

	await gotoOpen(parent, '/app/settings');
	await parent.getByLabel('Stimme erkennen').selectOption('off');
	await parent.locator('#anmeldung').getByRole('button', { name: 'Speichern' }).click();
	await expect(parent.getByText('Anmeldung am Tablet gespeichert.')).toBeVisible();
	await expect(tablet.getByTestId('voice-login')).toHaveCount(0);
	const off = await tablet.request.post('/kiosk/voice/embed', {
		headers: { origin },
		multipart: { audio: { name: 'x.wav', mimeType: 'audio/wav', buffer: LINA } }
	});
	expect(off.status()).toBe(403);
	// Sprachbefehle erkennen die Stimme dann nicht mehr (es zählt nur noch der Gesprächsverlauf)
	await tablet.request.post(`${MOCK_URL}/mock/stt`, {
		data: { text: 'Wie viele Punkte habe ich?' }
	});
	const asked = await tablet.request.post('/kiosk/voice', {
		headers: { origin },
		multipart: { audio: { name: 'sprache.wav', mimeType: 'audio/wav', buffer: LINA } }
	});
	expect(((await asked.json()) as { say: string }).say).not.toMatch(/^Lina/);
	await parent.getByLabel('Stimme erkennen').selectOption('normal');
	await parent.locator('#anmeldung').getByRole('button', { name: 'Speichern' }).click();
	await expect(tablet.getByTestId('voice-login')).toBeVisible();

	await parent.goto('/app/members');
	await parent.getByRole('link', { name: /Ben/ }).click();
	parent.once('dialog', (d) => void d.accept());
	await parent.getByTestId('voice-card').getByRole('button', { name: 'Löschen' }).click();
	await expect(parent.getByText('Stimme gelöscht.')).toBeVisible();
	await expect(parent.getByTestId('voice-count')).toContainText('Noch nicht eingelernt');
});
