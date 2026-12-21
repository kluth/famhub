import { beforeEach, describe, expect, it, vi } from 'vitest';

const env = vi.hoisted(() => ({
	GOOGLE_CLIENT_ID: undefined as string | undefined,
	GOOGLE_CLIENT_SECRET: undefined as string | undefined
}));
const store = vi.hoisted(() => new Map<string, string>());

vi.mock('$app/env/private', () => env);
vi.mock('../settings.js', () => ({
	getSetting: vi.fn((key: string) => Promise.resolve(store.get(key) ?? null)),
	setSetting: vi.fn((key: string, value: string) => {
		store.set(key, value);
		return Promise.resolve();
	})
}));

async function fresh() {
	vi.resetModules();
	return import('./config.js');
}

describe('Google-Zugang', () => {
	beforeEach(() => {
		store.clear();
		env.GOOGLE_CLIENT_ID = undefined;
		env.GOOGLE_CLIENT_SECRET = undefined;
		vi.spyOn(console, 'log').mockImplementation(() => {});
	});

	it('ohne Eintrag nicht eingerichtet', async () => {
		const config = await fresh();
		expect(await config.googleConfigured()).toBe(false);
	});

	it('übernimmt einen alten Zugang aus der .env einmalig in die Datenbank', async () => {
		env.GOOGLE_CLIENT_ID = 'alt-id';
		env.GOOGLE_CLIENT_SECRET = 'alt-secret';
		const config = await fresh();
		expect(await config.getGoogleConfig()).toEqual({
			clientId: 'alt-id',
			clientSecret: 'alt-secret',
			published: false,
			syncMinutes: 5
		});
		expect(JSON.parse(store.get('google')!)).toMatchObject({ clientId: 'alt-id' });
	});

	it('was in der Oberfläche steht, gewinnt gegen die .env', async () => {
		env.GOOGLE_CLIENT_ID = 'alt-id';
		env.GOOGLE_CLIENT_SECRET = 'alt-secret';
		store.set(
			'google',
			JSON.stringify({ clientId: 'neu', clientSecret: 's', published: true, syncMinutes: 15 })
		);
		const config = await fresh();
		expect(await config.getGoogleConfig()).toMatchObject({ clientId: 'neu', syncMinutes: 15 });
	});

	it('entfernt bleibt entfernt – auch wenn die .env noch Werte hat', async () => {
		env.GOOGLE_CLIENT_ID = 'alt-id';
		env.GOOGLE_CLIENT_SECRET = 'alt-secret';
		const config = await fresh();
		await config.removeGoogleConfig();
		const again = await fresh();
		expect(await again.getGoogleConfig()).toBeNull();
	});

	it('ungültiger Abstand fällt auf 5 Minuten zurück', async () => {
		store.set('google', JSON.stringify({ clientId: 'a', clientSecret: 'b', syncMinutes: 7 }));
		const config = await fresh();
		expect((await config.getGoogleConfig())?.syncMinutes).toBe(5);
	});

	it('Speichern wirkt sofort, ohne Neustart', async () => {
		const config = await fresh();
		await config.saveGoogleConfig({
			clientId: 'x',
			clientSecret: 'y',
			published: false,
			syncMinutes: 2
		});
		expect(await config.googleConfigured()).toBe(true);
	});
});
