import { eq } from 'drizzle-orm';
import { db } from './db/index.js';
import { serverSettings } from './db/schema.js';

/** Serverweite Einstellungen (Schlüssel → Text), z. B. Google-Zugang oder VAPID-Schlüssel. */
export async function getSetting(key: string): Promise<string | null> {
	const [row] = await db
		.select({ value: serverSettings.value })
		.from(serverSettings)
		.where(eq(serverSettings.key, key));
	return row?.value ?? null;
}

export async function setSetting(key: string, value: string) {
	await db
		.insert(serverSettings)
		.values({ key, value })
		.onConflictDoUpdate({
			target: serverSettings.key,
			set: { value, updatedAt: new Date() }
		});
}

/** Legt den Wert nur an, wenn es ihn noch nicht gibt, und liefert den gespeicherten Wert. */
export async function initSetting(key: string, value: string): Promise<string> {
	await db.insert(serverSettings).values({ key, value }).onConflictDoNothing();
	const stored = await getSetting(key);
	if (stored === null) throw new Error(`Einstellung ${key} konnte nicht gespeichert werden`);
	return stored;
}
