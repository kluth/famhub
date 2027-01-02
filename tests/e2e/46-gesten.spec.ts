import { chromium, expect, test, type Browser, type Page } from '@playwright/test';
import postgres from 'postgres';
import {
	TABLET,
	addChild,
	createFamily,
	pairTablet,
	setOwnPin,
	voiceReady,
	gotoOpen
} from './helpers';

/**
 * Gesten vor dem Tablet (P5) mit einer Ersatz-Erkennung: Gesicht und Hand kommen aus
 * localStorage („face“: 1 = jemand schaut her, „yaw“: Kopfdrehung, „hand“: up/down/open).
 */
test.describe.configure({ mode: 'serial' });

const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

const MAMA = {
	name: 'Mama Geste',
	email: 'mama.geste@example.test',
	password: 'daumen-hoch-bitte-1',
	family: 'Familie Geste'
};

let camera: Browser;
let mama: Page;
let tablet: Page;
let familyId = '';
let mamaId = '';
let linaId = '';

async function show(opts: { face?: boolean; hand?: '' | 'up' | 'down' | 'open'; yaw?: number }) {
	await tablet.evaluate((o) => {
		if (o.face !== undefined) localStorage.setItem('face', o.face ? '1' : '');
		if (o.hand !== undefined) localStorage.setItem('hand', o.hand);
		if (o.yaw !== undefined) localStorage.setItem('yaw', String(o.yaw));
	}, opts);
}

async function sendText(text: string) {
	await tablet.evaluate(async (t) => {
		const voice = (window as unknown as { famhubVoice: { sendText(t: string): Promise<void> } })
			.famhubVoice;
		await voice.sendText(t);
	}, text);
}

test.beforeAll(async ({ browser }) => {
	test.setTimeout(90_000);
	camera = await chromium.launch({
		args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream']
	});
	mama = await createFamily(browser, MAMA);
	await setOwnPin(mama, MAMA.name, '1357');
	await addChild(mama, 'Lina');
	const [fam] = await sql<{ id: string }[]>`select id from families where name = ${MAMA.family}`;
	familyId = fam.id;
	const rows = await sql<{ id: string; role: string }[]>`
		select id, role from members where family_id = ${familyId}`;
	mamaId = rows.find((r) => r.role === 'parent')!.id;
	linaId = rows.find((r) => r.role === 'child')!.id;
	// Kamera bleibt an, Sprache an, keine Nachtruhe; Mama hat ein Gesicht hinterlegt
	await sql`update families set face_watch = true, voice_enabled = true, greet_on_face = true,
		night_start = 0, night_end = 0, gestures = true where id = ${familyId}`;
	const v = `{${Array.from({ length: 1024 }, (_, i) => (i === 0 ? 1 : 0)).join(',')}}`;
	for (let i = 0; i < 3; i++) {
		await sql`insert into biometric_samples (family_id, member_id, kind, vector, model)
			values (${familyId}, ${mamaId}, 'face', ${v}::real[], 'human-faceres-3')`;
	}

	const context = await camera.newContext({
		viewport: TABLET,
		baseURL: `http://localhost:${process.env.E2E_PORT ?? 4174}`,
		permissions: ['camera', 'microphone']
	});
	await context.addInitScript(() => {
		/** Hand mit dem Handgelenk bei (x, y), Größe s – wie in gestures.spec.ts */
		function hand(x: number, y: number, s: number, fingers: boolean, thumb: string) {
			const k: [number, number][] = [[x, y]];
			for (let i = 1; i <= 4; i++) {
				const step = (i / 4) * s;
				if (thumb === 'up') k.push([x - s * 0.3, y - s * 0.2 - step * 1.2]);
				else if (thumb === 'down') k.push([x - s * 0.3, y + s * 0.2 + step * 1.2]);
				else k.push([x - s * 0.3 - step, y - s * 0.3]);
			}
			for (let f = 0; f < 4; f++) {
				const fx = x + (f - 1.5) * s * 0.25;
				if (fingers) k.push([fx, y - s], [fx, y - s * 1.35], [fx, y - s * 1.6], [fx, y - s * 1.8]);
				else k.push([fx, y - s], [fx, y - s * 1.2], [fx, y - s * 0.95], [fx, y - s * 0.85]);
			}
			const xs = k.map((p) => p[0]);
			const ys = k.map((p) => p[1]);
			const bx = Math.min(...xs);
			const by = Math.min(...ys);
			return {
				keypoints: k,
				box: [bx, by, Math.max(...xs) - bx, Math.max(...ys) - by] as [
					number,
					number,
					number,
					number
				],
				score: 0.9
			};
		}
		const face = () => {
			if (!localStorage.getItem('face')) return [];
			const embedding = new Array<number>(1024).fill(0);
			embedding[0] = 1;
			return [
				{
					embedding,
					box: [280, 120, 100, 120] as [number, number, number, number],
					score: 0.99,
					width: 640,
					height: 480,
					real: 0.9,
					live: 0.9,
					yaw: Number(localStorage.getItem('yaw') ?? 0)
				}
			];
		};
		window.__famhubFace = {
			detect: () => Promise.resolve(face()[0] ?? null),
			detectAll: () => Promise.resolve(face()),
			detectHands: () => {
				const kind = localStorage.getItem('hand');
				if (!kind) return Promise.resolve([]);
				if (kind === 'up') return Promise.resolve([hand(420, 320, 50, false, 'up')]);
				if (kind === 'down') return Promise.resolve([hand(420, 250, 50, false, 'down')]);
				return Promise.resolve([hand(420, 340, 50, true, 'side')]);
			}
		};
	});
	tablet = await context.newPage();
	await pairTablet(mama, tablet, 'Flur');
	await voiceReady(tablet);
});

test.afterAll(async () => {
	await camera.close();
	await sql.end();
});

test('Daumen hoch bewertet die letzte Antwort', async () => {
	await show({ face: true, hand: '' });
	await expect(tablet.getByTestId('face-watch')).toHaveAttribute('data-state', 'watching', {
		timeout: 15_000
	});
	await sendText('Erzähl einen Witz');
	await expect(tablet.getByTestId('voice-reply')).not.toBeEmpty();
	const joke = (await tablet.getByTestId('voice-reply').textContent())!.trim();
	await show({ hand: 'up' });
	await expect(tablet.getByTestId('voice-rated')).toContainText('👍', { timeout: 10_000 });
	await show({ hand: '' });
	const [r] = await sql<{ value: number; answer: string }[]>`
		select value, answer from ratings where family_id = ${familyId}`;
	expect(r.value).toBe(1);
	expect(r.answer).toBe(joke);
});

test('Wer wegschaut, löst nichts aus', async () => {
	await show({ yaw: 1.2, hand: 'down' });
	await tablet.waitForTimeout(2500);
	await expect(tablet.getByTestId('gesture-hint')).toHaveCount(0);
	const [{ n }] = await sql<{ n: number }[]>`
		select count(*)::int as n from ratings where family_id = ${familyId}`;
	expect(n).toBe(1);
	await show({ yaw: 0, hand: '' });
});

test('Rückfrage mit Ring: Daumen hoch heißt Ja', async () => {
	await sql`update devices set active_member_id = ${mamaId}, active_member_via = 'pin',
		active_member_expires_at = now() + interval '5 minutes' where family_id = ${familyId}`;
	await sendText('Lina ist heute krank');
	await expect(tablet.getByTestId('voice-question')).toBeVisible();
	// Wartet ein paar Sekunden ab, falls die Gesten-Pause vom ersten Test noch läuft
	await tablet.waitForTimeout(1600);
	await show({ hand: 'up' });
	await expect(tablet.getByTestId('voice-transcript')).toContainText('Ja', { timeout: 10_000 });
	await show({ hand: '' });
	await expect
		.poll(
			async () =>
				(
					await sql<{ reason: string }[]>`
						select reason from absences where member_id = ${linaId}`
				).map((a) => a.reason),
			{ timeout: 10_000 }
		)
		.toEqual(['sick']);
});

test('Offene Hand zwei Sekunden: Kamera und Mikro eine Stunde aus', async () => {
	await tablet.waitForTimeout(1600);
	await show({ hand: 'open' });
	await expect(tablet.getByTestId('gesture-hint')).toHaveAttribute('data-kind', 'stop');
	await expect(tablet.getByTestId('camera-on')).toBeVisible({ timeout: 10_000 });
	await show({ hand: '', face: false });
	const [dev] = await sql<{ camera_off_until: Date | null }[]>`
		select camera_off_until from devices where family_id = ${familyId}`;
	expect(dev.camera_off_until!.getTime()).toBeGreaterThan(Date.now() + 50 * 60_000);
});

test('Gesten lassen sich in den Einstellungen abschalten', async () => {
	await gotoOpen(mama, '/app/settings');
	await expect(mama.getByTestId('ratings')).toBeVisible();
	const box = mama.getByTestId('gestures-on');
	await expect(box).toBeChecked();
	await box.uncheck();
	await box.locator('xpath=ancestor::form').getByRole('button', { name: 'Speichern' }).click();
	await expect
		.poll(
			async () =>
				(
					await sql<{ gestures: boolean }[]>`select gestures from families where id = ${familyId}`
				)[0].gestures
		)
		.toBe(false);
});
