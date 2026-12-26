/**
 * Andere Namen für Artikel der Einkaufsliste speichern und von der KI ergänzen lassen –
 * damit Picnic und die Angebotssuche finden, was gemeint ist. Die KI fragt nur, wer eine KI
 * eingerichtet und Picnic oder die Angebote eingeschaltet hat, und nur nach Artikeln, zu
 * denen noch nichts gespeichert ist.
 */
import { and, eq, inArray } from 'drizzle-orm';
import { db } from './db/index.js';
import { families, picnicAccounts, shoppingAliases, shoppingItems } from './db/schema.js';
import { aiAccess, aiConfigured, aiJson } from './ai/access.js';
import { itemKey } from '#lib/shopping/parse.js';
import {
	ALIAS_SCHEMA,
	aliasPrompt,
	aliasSystem,
	offerAliases,
	parseAliasAnswer,
	parseTerms
} from '#lib/shopping/aliases.js';

export type StoredAliases = { terms: string[]; source: 'ai' | 'manual' };

/** Höchstens so viele Artikel in einer Anfrage an die KI */
const AI_BATCH = 30;
/** Höchstens so viele Artikel auf einmal ergänzen */
const AI_MAX_ITEMS = 90;
/** Nach einer ausgebliebenen Antwort so lange nicht neu fragen */
const AI_RETRY_MS = 10 * 60 * 1000;

const running = new Map<string, Promise<void>>();
const failedAt = new Map<string, number>();

/** Gespeicherte Begriffe zu Artikelnamen (Schlüssel: itemKey) */
export async function aliasesFor(
	familyId: string,
	names: string[]
): Promise<Map<string, StoredAliases & { country: string }>> {
	const keys = [...new Set(names.map(itemKey))];
	if (!keys.length) return new Map();
	const rows = await db
		.select()
		.from(shoppingAliases)
		.where(and(eq(shoppingAliases.familyId, familyId), inArray(shoppingAliases.key, keys)));
	return new Map(
		rows.map((r) => [
			r.key,
			{ terms: r.terms, source: r.source === 'manual' ? 'manual' : 'ai', country: r.country }
		])
	);
}

/**
 * Andere Namen je Artikelname für die Angebotssuche (marktguru sucht nur auf Deutsch:
 * gespeicherte Begriffe für ein anderes Picnic-Land zählen nicht).
 */
export async function offerAliasesFor(
	familyId: string,
	names: string[]
): Promise<Map<string, string[]>> {
	const stored = await aliasesFor(familyId, names);
	const out = new Map<string, string[]>();
	for (const name of names) {
		const s = stored.get(itemKey(name));
		const terms = offerAliases(name, s && s.country === 'DE' ? s.terms : null);
		if (terms.length) out.set(name, terms);
	}
	return out;
}

/**
 * Von Hand eingetragen (Artikel bearbeiten). Leer: zurück auf automatisch (die KI darf neu
 * vorschlagen). Unverändert übernommene KI-Begriffe bleiben KI-Begriffe.
 */
export async function setManualAliases(
	familyId: string,
	name: string,
	text: string,
	country: string
) {
	const key = itemKey(name);
	const terms = parseTerms(text, name);
	const [current] = await db
		.select()
		.from(shoppingAliases)
		.where(and(eq(shoppingAliases.familyId, familyId), eq(shoppingAliases.key, key)));
	if (!terms.length) {
		if (current) {
			await db
				.delete(shoppingAliases)
				.where(and(eq(shoppingAliases.familyId, familyId), eq(shoppingAliases.key, key)));
		}
		return;
	}
	if (current && current.terms.join('\n') === terms.join('\n')) return;
	const values = { terms, source: 'manual', country, updatedAt: new Date() };
	await db
		.insert(shoppingAliases)
		.values({ familyId, key, ...values })
		.onConflictDoUpdate({ target: [shoppingAliases.familyId, shoppingAliases.key], set: values });
}

async function askAi(familyId: string, country: string, names: string[]) {
	const [family] = await db.select().from(families).where(eq(families.id, familyId));
	if (!family) return;
	const access = await aiAccess(family);
	if (!access) return;
	for (let i = 0; i < names.length; i += AI_BATCH) {
		const batch = names.slice(i, i + AI_BATCH);
		const raw = await aiJson(access, aliasSystem(country), ALIAS_SCHEMA, aliasPrompt(batch));
		const answer = parseAliasAnswer(raw, batch);
		if (!answer) {
			failedAt.set(familyId, Date.now());
			return;
		}
		for (const [key, terms] of answer) {
			const values = { terms, source: 'ai', country, updatedAt: new Date() };
			// Von Hand Eingetragenes nie überschreiben
			await db
				.insert(shoppingAliases)
				.values({ familyId, key, ...values })
				.onConflictDoUpdate({
					target: [shoppingAliases.familyId, shoppingAliases.key],
					set: values,
					setWhere: eq(shoppingAliases.source, 'ai')
				});
		}
	}
}

/**
 * Fehlende Begriffe für diese Namen von der KI ergänzen. Läuft je Familie nur einmal
 * gleichzeitig; `waitMs`: so lange höchstens warten, die Arbeit geht danach weiter.
 */
export async function fillAliases(
	familyId: string,
	country: string,
	names: string[],
	waitMs = 0
): Promise<void> {
	const last = failedAt.get(familyId);
	if (last && Date.now() - last < AI_RETRY_MS) return;
	let job = running.get(familyId);
	if (!job) {
		const known = await aliasesFor(familyId, names);
		const missing = [...new Map(names.map((n) => [itemKey(n), n.trim()])).entries()]
			.filter(([key]) => known.get(key)?.country !== country)
			.map(([, name]) => name)
			.filter(Boolean)
			.slice(0, AI_MAX_ITEMS);
		if (!missing.length) return;
		job = askAi(familyId, country, missing)
			.catch((e: unknown) => {
				failedAt.set(familyId, Date.now());
				console.warn('Suchbegriffe: KI hat nicht geklappt', e);
			})
			.finally(() => running.delete(familyId));
		running.set(familyId, job);
	}
	if (waitMs > 0) {
		await Promise.race([job, new Promise((resolve) => setTimeout(resolve, waitMs))]);
	}
}

/**
 * Im Hintergrund: offene Artikel der Familie ergänzen, wenn eine KI eingerichtet ist und
 * Picnic bereit oder die Angebotssuche eingeschaltet ist. Wartet auf nichts.
 */
export function queueAliases(familyId: string): void {
	void (async () => {
		const [family] = await db.select().from(families).where(eq(families.id, familyId));
		if (!family || !aiConfigured(family)) return;
		const [account] = await db
			.select({
				country: picnicAccounts.country,
				pending: picnicAccounts.pending2fa,
				error: picnicAccounts.lastError
			})
			.from(picnicAccounts)
			.where(eq(picnicAccounts.familyId, familyId));
		const picnic = !!account && !account.pending && !account.error;
		if (!picnic && !family.offersZip) return;
		const open = await db
			.selectDistinct({ name: shoppingItems.name })
			.from(shoppingItems)
			.where(and(eq(shoppingItems.familyId, familyId), eq(shoppingItems.checked, false)))
			.limit(AI_MAX_ITEMS);
		await fillAliases(
			familyId,
			picnic ? account.country : 'DE',
			open.map((o) => o.name)
		);
	})().catch((e: unknown) => console.warn('Suchbegriffe: Hintergrund', e));
}

/** Für Tests: auf laufende Ergänzungen warten und Sperren vergessen */
export async function settleAliases(familyId: string) {
	await running.get(familyId);
	failedAt.delete(familyId);
}
