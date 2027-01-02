/**
 * KI-Recherche zu Verträgen: aktuelle Listenpreise per Websuche (nur mit eigenem
 * Anthropic-Schlüssel). Von selbst etwa monatlich für Abos, Handy und Strom, sonst auf Knopfdruck.
 * Der gezahlte Beitrag ändert sich nur, wenn die Familie den Preis übernimmt.
 */
import { and, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import { db } from './db/index.js';
import { contracts, families, type Family } from './db/schema.js';
import { publish } from './events.js';
import { notify } from './notify.js';
import { aiConfig, searchWithClaude } from './voice/ai.js';
import { FormError } from './validation.js';
import {
	CONTRACT_RESEARCH_SYSTEM,
	RESEARCH_BATCH,
	parseResearch,
	researchDiff,
	researchDue,
	researchPrompt
} from '#lib/contract-research.js';

const UUID = /^[0-9a-f-]{36}$/i;
/** Laufende Recherchen je Familie (nicht doppelt starten) */
const running = new Set<string>();

export function researching(familyId: string) {
	return running.has(familyId);
}

const euro = (cents: number) =>
	(cents / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });

async function research(family: Family, list: (typeof contracts.$inferSelect)[]) {
	const config = await aiConfig(family);
	if (!config || !list.length) return 0;
	const batch = list.slice(0, RESEARCH_BATCH);
	const text = await searchWithClaude(
		config,
		CONTRACT_RESEARCH_SYSTEM,
		researchPrompt(batch),
		Math.min(10, batch.length * 2)
	).catch(() => null);
	const results = text
		? parseResearch(
				text,
				batch.map((c) => c.id)
			)
		: [];
	const now = new Date();
	for (const c of batch) {
		const r = results.find((x) => x.id === c.id);
		await db
			.update(contracts)
			.set(
				r
					? { researchCents: r.cents, researchNote: r.note, researchUrl: r.url, researchedAt: now }
					: { researchedAt: now }
			)
			.where(eq(contracts.id, c.id));
		// Neu teurer als gezahlt (und vorher nicht schon so gemeldet): Bescheid geben
		if (
			r?.cents != null &&
			researchDiff(c.amountCents, r.cents) === 'higher' &&
			r.cents !== c.researchCents
		) {
			notify(
				{ familyId: family.id, onlyParents: true },
				{
					title: `📑 ${c.name}: laut Recherche jetzt ${euro(r.cents)}`,
					body: `Ihr zahlt ${euro(c.amountCents)}.${r.note ? ` ${r.note}` : ''}`,
					url: '/app/vertraege',
					tag: `contract-research-${c.id}`,
					kind: 'orga'
				}
			);
		}
	}
	publish(family.id, 'orga');
	return results.length;
}

/** Auf Knopfdruck: alle laufenden Verträge (oder einen) im Hintergrund recherchieren */
export async function startResearch(family: Family, id?: string) {
	if (!(await aiConfig(family))) {
		throw new FormError(
			'Im Netz recherchiert die KI nur mit eigenem Anthropic-Schlüssel (Einstellungen → Verstehen).'
		);
	}
	if (id !== undefined && !UUID.test(id)) throw new FormError('Vertrag nicht gefunden.');
	const list = await db
		.select()
		.from(contracts)
		.where(
			and(
				eq(contracts.familyId, family.id),
				isNull(contracts.cancelledAt),
				...(id ? [eq(contracts.id, id)] : [])
			)
		);
	if (!list.length) throw new FormError('Es gibt keinen laufenden Vertrag zum Recherchieren.');
	if (running.has(family.id)) return;
	running.add(family.id);
	publish(family.id, 'orga');
	void (async () => {
		try {
			for (let i = 0; i < list.length; i += RESEARCH_BATCH) {
				await research(family, list.slice(i, i + RESEARCH_BATCH));
			}
		} finally {
			running.delete(family.id);
			publish(family.id, 'orga');
		}
	})();
}

/** Recherchierten Preis als neuen Beitrag übernehmen */
export async function applyResearch(familyId: string, id: string) {
	if (!UUID.test(id)) throw new FormError('Vertrag nicht gefunden.');
	const [c] = await db
		.select()
		.from(contracts)
		.where(and(eq(contracts.id, id), eq(contracts.familyId, familyId)));
	if (!c || c.researchCents === null)
		throw new FormError('Dazu gibt es keinen recherchierten Preis.');
	await db.update(contracts).set({ amountCents: c.researchCents }).where(eq(contracts.id, c.id));
	publish(familyId, 'orga');
}

/**
 * Stündlich: Familien mit Anthropic-Schlüssel, deren Abos, Handy- oder Stromverträge seit
 * 30 Tagen nicht recherchiert wurden – je Durchlauf höchstens zwei Familien.
 */
export async function researchTick(now = new Date()) {
	const rows = await db
		.select({ c: contracts })
		.from(contracts)
		.innerJoin(families, eq(families.id, contracts.familyId))
		.where(and(isNotNull(families.voiceAiKey), isNull(contracts.cancelledAt)));
	const due = rows.map((r) => r.c).filter((c) => researchDue(c, now));
	const familyIds = [...new Set(due.map((c) => c.familyId))]
		.filter((id) => !running.has(id))
		.slice(0, 2);
	if (!familyIds.length) return;
	const fams = await db.select().from(families).where(inArray(families.id, familyIds));
	for (const family of fams) {
		running.add(family.id);
		try {
			await research(
				family,
				due.filter((c) => c.familyId === family.id)
			);
		} finally {
			running.delete(family.id);
		}
	}
}
