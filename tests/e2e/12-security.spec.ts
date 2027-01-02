/**
 * Angriffe gegen die eigene App (Red Team): Familie A versucht mit gültiger Anmeldung,
 * Daten von Familie B zu lesen, zu ändern oder zu löschen – über jede Action und jeden
 * Endpunkt, mit den echten IDs von B. Geprüft wird direkt in der Datenbank.
 */
import postgres from 'postgres';
import { expect, test, type APIResponse, type Page } from '@playwright/test';
import {
	TABLET,
	addChild,
	createFamily,
	newPage,
	pairTablet,
	setOwnPin,
	gotoOpen
} from './helpers';

test.describe.configure({ mode: 'serial' });

/** Zeile aus der Datenbank: id ist immer da, der Rest wird nur verglichen */
type Row = { id: string } & Record<string, unknown>;

const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

const A = {
	name: 'Angreifer',
	email: 'angreifer@example.test',
	password: 'angriff-geheim-123',
	family: 'Familie Angriff'
};
const B = {
	name: 'Opfer',
	email: 'opfer@example.test',
	password: 'opfer-geheim-123',
	family: 'Familie Opfer'
};

let a: Page;
let b: Page;
let tabletA: Page;
let origin: string;

/** Wie ein Browser-Formular, nur direkt: SvelteKit-Action mit eigener Herkunft */
function act(page: Page, path: string, action: string, form: Record<string, string>) {
	return page.request.post(action === 'default' ? path : `${path}?/${action}`, {
		form,
		headers: { origin, 'x-sveltekit-action': 'true' },
		maxRedirects: 0
	});
}

async function ok(res: APIResponse) {
	const body = (await res.json()) as { type: string; data?: string };
	expect(['success', 'redirect'], body.data).toContain(body.type);
}

/** IDs und Zustand von Familie B direkt aus der Datenbank */
async function victim() {
	const [family] = await sql<Row[]>`select id from families where name = ${B.family}`;
	const fid = family.id;
	const one = async (q: Promise<Row[]>) => (await q)[0] ?? null;
	return {
		familyId: fid,
		post: await one(sql<Row[]>`select id, pinned from posts where family_id = ${fid}`),
		list: await one(sql<Row[]>`select id, name from shopping_lists where family_id = ${fid}`),
		item: await one(
			sql<Row[]>`select id, name, checked from shopping_items where family_id = ${fid}`
		),
		chore: await one(
			sql<
				Row[]
			>`select id, title, archived_at from chores where family_id = ${fid} and archived_at is null`
		),
		completions: Number(
			(await sql<Row[]>`select count(*) from chore_completions where family_id = ${fid}`)[0].count
		),
		reward: await one(
			sql<Row[]>`select id, title, archived_at from rewards where family_id = ${fid}`
		),
		points: Number(
			(
				await sql<
					Row[]
				>`select coalesce(sum(delta), 0) as s from points_ledger where family_id = ${fid}`
			)[0].s
		),
		countdown: await one(sql<Row[]>`select id from countdowns where family_id = ${fid}`),
		dish: await one(sql<Row[]>`select id from dishes where family_id = ${fid}`),
		rule: await one(sql<Row[]>`select id from waste_rules where family_id = ${fid}`),
		event: await one(
			sql<
				Row[]
			>`select id, title, deleted_at from events where family_id = ${fid} and deleted_at is null`
		),
		calendar: await one(
			sql<Row[]>`select id, color, member_id from calendars where family_id = ${fid}`
		),
		child: await one(
			sql<
				Row[]
			>`select id, display_name, pin_hash, avatar from members where family_id = ${fid} and role = 'child'`
		),
		parent: await one(
			sql<Row[]>`select id from members where family_id = ${fid} and role = 'parent'`
		),
		invite: await one(
			sql<Row[]>`select id from invites where family_id = ${fid} and used_at is null`
		)
	};
}

test.beforeAll(async ({ browser }) => {
	b = await createFamily(browser, B);
	origin = new URL(b.url()).origin;
	await addChild(b, 'Mia', '2468');

	// Familie B legt von allem etwas an – mit ihren eigenen, gültigen Rechten
	const v0 = await victim();
	await ok(await act(b, '/app/board', 'create', { text: 'Geheime Nachricht von B' }));
	await ok(await act(b, '/app/shopping', 'add', { listId: v0.list.id, item: 'Torte' }));
	await ok(
		await act(b, '/app/chores', 'create', {
			title: 'Rasen mähen',
			icon: '🌱',
			points: '5',
			recurrence: 'daily',
			assignment: 'anyone'
		})
	);
	await ok(
		await act(b, '/app/chores/rewards', 'createReward', { title: 'Kino', cost: '10', icon: '🎬' })
	);
	await ok(
		await act(b, '/app/countdowns', 'create', {
			title: 'Urlaub',
			icon: '🏖️',
			date: '2027-08-01',
			kind: 'once'
		})
	);
	await ok(
		await act(b, '/app/meals', 'saveDish', { name: 'Lasagne', icon: '🍝', ingredients: 'Nudeln' })
	);
	await ok(
		await act(b, '/app/waste', 'addRule', {
			type: 'bio',
			startDate: '2027-01-04',
			intervalWeeks: '1'
		})
	);
	await b.goto('/app/calendar'); // legt den Familienkalender an
	const v1 = await victim();
	await ok(
		await act(b, '/app/calendar/new', 'default', {
			title: 'Arzttermin B',
			calendarId: v1.calendar.id,
			date: '2027-02-01',
			allDay: 'on'
		})
	);
	await ok(await act(b, '/app/members', 'inviteAdult', { label: 'Oma' }));
	await ok(await act(b, '/app/chores/rewards', 'adjust', { memberId: v1.child.id, delta: '7' }));

	a = await createFamily(browser, A);
	await setOwnPin(a, A.name, '1357');
	tabletA = await newPage(browser, TABLET);
	await pairTablet(a, tabletA);
});

test.afterAll(async () => {
	await sql.end();
});

test('Familie B hat ihre Daten', async () => {
	const v = await victim();
	for (const [key, value] of Object.entries(v)) expect(value, key).not.toBeNull();
	expect(v.points).toBe(7);
});

test('Eltern von A können Daten von B weder ändern noch löschen', async () => {
	const v = await victim();
	const attacks: [string, string, Record<string, string>][] = [
		['/app/board', 'delete', { id: v.post.id }],
		['/app/board', 'pin', { id: v.post.id, pinned: 'true' }],
		['/app/shopping', 'add', { listId: v.list.id, item: 'Gift' }],
		['/app/shopping', 'toggle', { id: v.item.id, checked: 'true' }],
		['/app/shopping', 'update', { id: v.item.id, name: 'Gift', quantity: '', category: '' }],
		['/app/shopping', 'remove', { id: v.item.id }],
		['/app/shopping', 'clearChecked', { listId: v.list.id }],
		['/app/shopping', 'updateList', { listId: v.list.id, name: 'Gehackt', icon: '🛒' }],
		['/app/shopping', 'deleteList', { listId: v.list.id }],
		['/app/chores', 'complete', { choreId: v.chore.id }],
		['/app/chores', 'complete', { choreId: v.chore.id, forMemberId: v.child.id }],
		[`/app/chores/${v.chore.id}`, 'archive', {}],
		[
			`/app/chores/${v.chore.id}`,
			'update',
			{
				title: 'Gehackt',
				icon: '⭐',
				points: '1',
				recurrence: 'daily',
				assignment: 'anyone'
			}
		],
		['/app/chores/rewards', 'archiveReward', { id: v.reward.id }],
		['/app/chores/rewards', 'updateReward', { id: v.reward.id, title: 'Gehackt', cost: '1' }],
		['/app/chores/rewards', 'adjust', { memberId: v.child.id, delta: '-7' }],
		['/app/countdowns', 'remove', { id: v.countdown.id }],
		['/app/meals', 'deleteDish', { id: v.dish.id }],
		['/app/waste', 'deleteRule', { id: v.rule.id }],
		[`/app/calendar/${v.event.id}`, 'delete', {}],
		[
			`/app/calendar/${v.event.id}`,
			'update',
			{ title: 'Gehackt', calendarId: v.calendar.id, date: '2027-02-01', allDay: 'on' }
		],
		[
			'/app/calendar/new',
			'default',
			{ title: 'Untergeschoben', calendarId: v.calendar.id, date: '2027-02-02', allDay: 'on' }
		],
		[
			'/app/calendar/settings',
			'updateCalendar',
			{ calendarId: v.calendar.id, color: '#000000', memberId: '' }
		],
		[`/app/members/${v.child.id}`, 'setPin', { pin: '0000', pinConfirm: '0000' }],
		[`/app/members/${v.child.id}`, 'clearPin', {}],
		[`/app/members/${v.child.id}`, 'update', { displayName: 'Gehackt', avatar: '🐱' }],
		[`/app/members/${v.child.id}`, 'remove', {}],
		[`/app/members/${v.parent.id}`, 'remove', {}],
		['/app/members', 'revokeInvite', { id: v.invite.id }],
		['/app/switch', 'default', { familyId: v.familyId }]
	];
	for (const [path, action, form] of attacks) {
		const res = await act(a, path, action, form);
		expect(res.status(), `${path}?/${action}`).toBeLessThan(500);
	}

	const after = await victim();
	expect(after).toEqual(v);
	expect(
		(await sql<Row[]>`select count(*) from shopping_items where name = 'Gift'`)[0].count,
		'Artikel in fremde Liste'
	).toBe('0');
	expect(
		(await sql<Row[]>`select count(*) from events where title = 'Untergeschoben'`)[0].count
	).toBe('0');
	// Nach dem Wechselversuch ist A weiterhin in der eigenen Familie
	await gotoOpen(a, '/app/settings');
	await expect(a.getByLabel('Familienname')).toHaveValue(A.family);
});

test('Fremde Detailseiten liefern 404 statt Daten', async () => {
	const v = await victim();
	for (const path of [
		`/app/chores/${v.chore.id}`,
		`/app/calendar/${v.event.id}`,
		`/app/members/${v.child.id}`,
		`/app/shopping/${v.list.id}`,
		`/kiosk/shopping/${v.list.id}`
	]) {
		const page = path.startsWith('/kiosk') ? tabletA : a;
		const res = await page.request.get(path);
		const html = await res.text();
		expect(html, path).not.toContain('Arzttermin B');
		expect(html, path).not.toContain('Rasen mähen');
		expect(html, path).not.toContain('Torte');
		expect(html, path).not.toContain('Mia');
	}
});

test('Das Tablet von A kommt nicht an Familie B heran', async () => {
	const v = await victim();
	const kiosk: [string, string, Record<string, string>][] = [
		['/kiosk/chores', 'complete', { choreId: v.chore.id, forMemberId: v.child.id }],
		['/kiosk', 'deletePost', { id: v.post.id }],
		['/kiosk', 'pinPost', { id: v.post.id, pinned: 'true' }],
		['/kiosk/rewards', 'redeem', { rewardId: v.reward.id }],
		['/kiosk/shopping', 'toggle', { id: v.item.id, checked: 'true' }],
		['/kiosk/shopping', 'remove', { id: v.item.id }]
	];
	for (const [path, action, form] of kiosk) {
		const res = await act(tabletA, path, action, form);
		expect(res.status(), `${path}?/${action}`).toBeLessThan(500);
	}

	// Als Kind von B am Tablet von A anmelden
	const login = await tabletA.request.post('/kiosk/session', {
		data: { memberId: v.child.id, pin: '2468' }
	});
	expect(login.status()).toBe(404);

	// Sprachsteuerung: Rückfrage mit fremder Aufgabe einschleusen
	await sql<Row[]>`update families set voice_enabled = true where name = ${A.family}`;
	const voice = await tabletA.request.post('/kiosk/voice', {
		data: {
			text: 'Angreifer',
			pending: { need: 'speaker', intent: { kind: 'chores.done', choreIds: [v.chore.id] } }
		}
	});
	expect(voice.status()).toBe(200);
	expect(await victim()).toEqual(v);
});

test('PIN raten: gleichzeitige Versuche zählen alle, die Sperre greift sofort', async () => {
	const [me] = await sql<Row[]>`select id from members where display_name = ${A.name}`;
	const wrong = ['0000', '1111', '2222', '3333', '4444', '5555', '6666', '7777', '8888', '9999'];
	const replies = await Promise.all(
		wrong.map(async (pin) => {
			const res = await tabletA.request.post('/kiosk/session', { data: { memberId: me.id, pin } });
			return ((await res.json()) as { error: string }).error;
		})
	);
	// Nur die 5 freien Versuche werden überhaupt geprüft, alles danach ist gesperrt
	expect(replies.filter((e) => e === 'Falsche PIN.')).toHaveLength(4);
	expect(replies.filter((e) => e.includes('gesperrt'))).toHaveLength(6);
	const [row] = await sql<
		Row[]
	>`select pin_failed_attempts, pin_locked_until from members where id = ${me.id}`;
	expect(row.pin_failed_attempts).toBe(5);
	expect(row.pin_locked_until).not.toBeNull();

	// Gesperrt: auch die richtige PIN hilft jetzt nicht
	const right = await tabletA.request.post('/kiosk/session', {
		data: { memberId: me.id, pin: '1357' }
	});
	expect(((await right.json()) as { error: string }).error).toContain('gesperrt');
	await sql<
		Row[]
	>`update members set pin_failed_attempts = 0, pin_locked_until = null where id = ${me.id}`;
	const unlocked = await tabletA.request.post('/kiosk/session', {
		data: { memberId: me.id, pin: '1357' }
	});
	expect(((await unlocked.json()) as { ok: boolean }).ok).toBe(true);
	await tabletA.request.delete('/kiosk/session', { data: {} });

	// Abmelden, während das Tablet gerade „noch aktiv“ meldet: bleibt abgemeldet
	for (let i = 0; i < 8; i++) {
		const again = await tabletA.request.post('/kiosk/session', {
			data: { memberId: me.id, pin: '1357' }
		});
		expect(((await again.json()) as { ok: boolean }).ok).toBe(true);
		await Promise.all([
			tabletA.request.put('/kiosk/session', { data: {} }),
			tabletA.request.delete('/kiosk/session', { data: {} }),
			tabletA.request.put('/kiosk/session', { data: {} })
		]);
		const ping = await tabletA.request.put('/kiosk/session', { data: {} });
		expect(((await ping.json()) as { active: boolean }).active).toBe(false);
	}
});

test('Gespeichertes XSS: Pinnwand-Text wird nicht ausgeführt', async () => {
	const payload = '<img src=x onerror="window.__xss=1"><script>window.__xss=2</script>';
	await ok(await act(a, '/app/board', 'create', { text: payload }));
	for (const page of [a, tabletA]) {
		await page.goto(page === a ? '/app/board' : '/kiosk');
		await expect(page.getByText('<img src=x', { exact: false }).first()).toBeVisible();
		expect(
			await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)
		).toBeUndefined();
	}
});

test('Ohne Anmeldung, mit fremder Herkunft oder entkoppeltem Tablet geht nichts', async ({
	browser
}) => {
	const anon = await newPage(browser);
	expect((await anon.request.get('/app', { maxRedirects: 0 })).status()).toBe(303);
	expect((await anon.request.get('/events')).status()).toBe(401);
	const voice = await anon.request.post('/kiosk/voice', {
		data: { text: 'Hallo' },
		maxRedirects: 0
	});
	expect(voice.status()).toBeGreaterThanOrEqual(300);
	expect(voice.status()).toBeLessThan(500);

	// CSRF: Formular von einer fremden Seite
	const csrf = await a.request.post('/app/board?/create', {
		form: { text: 'CSRF' },
		headers: { origin: 'https://boese.example' }
	});
	expect(csrf.status()).toBe(403);

	// Offene Weiterleitung nach dem Login
	await anon.goto('/login?redirectTo=//boese.example/phish');
	await anon.getByLabel('E-Mail').fill(A.email);
	await anon.getByLabel('Passwort').fill(A.password);
	await anon.getByRole('button', { name: 'Anmelden' }).click();
	await expect(anon).toHaveURL(new RegExp(`^${origin}/`));

	// Sitzungs-Cookie nicht per JavaScript lesbar
	const cookies = await anon.context().cookies();
	const session = cookies.find((c) => /session/i.test(c.name));
	expect(session?.httpOnly).toBe(true);
	expect(session?.sameSite).toBe('Lax');
	await anon.context().close();
});

test('Content-Security-Policy blockiert nichts von FamHub selbst', async () => {
	const violations: string[] = [];
	const watch = (page: Page) =>
		page.on('console', (m) => {
			if (/Content.Security.Policy|Refused to/i.test(m.text())) violations.push(m.text());
		});
	watch(a);
	watch(tabletA);
	await sql<Row[]>`update families set voice_enabled = true where name = ${A.family}`;
	for (const path of [
		'/app',
		'/app/board',
		'/app/shopping',
		'/app/chores',
		'/app/chores/rewards',
		'/app/calendar',
		'/app/calendar/new',
		'/app/meals',
		'/app/waste',
		'/app/countdowns',
		'/app/members',
		'/app/settings',
		'/app/notifications',
		'/app/devices'
	]) {
		await a.goto(path);
		await a.waitForLoadState('load');
	}
	for (const path of [
		'/kiosk',
		'/kiosk/calendar',
		'/kiosk/chores',
		'/kiosk/shopping',
		'/kiosk/meals',
		'/kiosk/rewards'
	]) {
		await tabletA.goto(path);
		await tabletA.waitForLoadState('load');
	}
	// Ein Klick zwischen den Seiten (Client-Navigation, Service Worker, Live-Stream)
	await tabletA.getByRole('link', { name: /Einkauf/ }).click();
	await tabletA.waitForTimeout(1000);
	expect(violations).toEqual([]);
});

test('Sicherheits-Header', async () => {
	const res = await a.request.get('/app');
	const h = res.headers();
	expect(h['x-frame-options']).toBe('DENY');
	expect(h['x-content-type-options']).toBe('nosniff');
	expect(h['referrer-policy']).toBe('same-origin');
	expect(h['permissions-policy']).toContain('microphone=(self)');
	expect(h['permissions-policy']).toContain('camera=(self)');
	expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
	expect(h['content-security-policy']).toContain("object-src 'none'");
	expect(h['content-security-policy']).not.toContain("'unsafe-eval'");
	expect(h['content-security-policy']).toMatch(/script-src 'self' 'wasm-unsafe-eval' 'nonce-/);
	// Nur die Tablet-Seiten erlauben eval (Sprachmodell im Worker)
	const kiosk = (await tabletA.request.get('/kiosk')).headers()['content-security-policy'];
	expect(kiosk).toContain("script-src 'self' 'unsafe-eval'");
	expect(kiosk).toContain("frame-ancestors 'none'");
});

test('Entkoppeltes Tablet verliert sofort den Zugriff', async () => {
	const [device] = await sql<
		Row[]
	>`select d.id from devices d join families f on f.id = d.family_id where f.name = ${A.family}`;
	await ok(await act(a, '/app/devices', 'revoke', { id: device.id }));
	const res = await tabletA.request.post('/kiosk/voice', {
		data: { text: 'Hallo' },
		maxRedirects: 0
	});
	expect(res.status()).not.toBe(200);
	await tabletA.goto('/kiosk');
	await expect(tabletA).toHaveURL(/\/kiosk\/pair$/);
});
