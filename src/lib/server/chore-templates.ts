/** Aufgaben-Vorlagen und Auswahllisten speichern (Start-Vorlagen beim ersten Aufruf). */
import { and, asc, eq } from 'drizzle-orm';
import { db } from './db/index.js';
import { choreLists, choreTemplates, families } from './db/schema.js';
import { publish } from './events.js';
import { FormError, raw } from './validation.js';
import { CHORE_ICONS, CHORE_TEMPLATES } from '#lib/chores/icons.js';
import {
	DEFAULT_LISTS,
	DEFAULT_TEMPLATES,
	ITEM_MAX,
	LIST_NAME_MAX,
	MAX_ITEMS,
	MAX_LISTS,
	MAX_TEMPLATES,
	listFor,
	splitItems,
	templateProblem,
	type ChoreList,
	type ChoreTemplate
} from '#lib/chores/templates.js';

const UUID = /^[0-9a-f-]{36}$/i;

/** Einmalig je Familie: Platzhalter-Vorlagen, die bisherigen festen Vorlagen und zwei Listen */
async function seed(familyId: string) {
	await db.transaction(async (tx) => {
		const [fam] = await tx
			.update(families)
			.set({ choreTemplatesSeeded: true })
			.where(and(eq(families.id, familyId), eq(families.choreTemplatesSeeded, false)))
			.returning({ id: families.id });
		if (!fam) return;
		// Aufsteigende Zeitstempel: die Reihenfolge bleibt wie vorgegeben
		const base = Date.now();
		const at = (i: number) => new Date(base + i);
		await tx
			.insert(choreLists)
			.values(DEFAULT_LISTS.map((l, i) => ({ familyId, ...l, createdAt: at(i) })))
			.onConflictDoNothing();
		await tx
			.insert(choreTemplates)
			.values(
				[
					...DEFAULT_TEMPLATES,
					...CHORE_TEMPLATES.map((t) => ({ title: t.title, icon: t.icon, points: 5 }))
				].map((t, i) => ({ familyId, ...t, createdAt: at(i) }))
			);
	});
}

export async function loadTemplates(
	familyId: string
): Promise<{ templates: ChoreTemplate[]; lists: ChoreList[] }> {
	const [fam] = await db
		.select({ seeded: families.choreTemplatesSeeded })
		.from(families)
		.where(eq(families.id, familyId));
	if (fam && !fam.seeded) await seed(familyId);
	const [templates, lists] = await Promise.all([
		db
			.select({
				id: choreTemplates.id,
				title: choreTemplates.title,
				icon: choreTemplates.icon,
				points: choreTemplates.points
			})
			.from(choreTemplates)
			.where(eq(choreTemplates.familyId, familyId))
			.orderBy(asc(choreTemplates.createdAt), asc(choreTemplates.title)),
		db
			.select({ id: choreLists.id, name: choreLists.name, items: choreLists.items })
			.from(choreLists)
			.where(eq(choreLists.familyId, familyId))
			.orderBy(asc(choreLists.createdAt), asc(choreLists.name))
	]);
	return { templates, lists };
}

function parsePoints(text: string): number {
	const points = text.trim() === '' ? 5 : Number(text);
	if (!Number.isInteger(points) || points < 0 || points > 1000) {
		throw new FormError('Punkte: eine ganze Zahl von 0 bis 1000.', 'points');
	}
	return points;
}

export async function addTemplate(familyId: string, form: FormData) {
	const { templates, lists } = await loadTemplates(familyId);
	if (templates.length >= MAX_TEMPLATES) {
		throw new FormError(`Höchstens ${MAX_TEMPLATES} Vorlagen.`);
	}
	const title = raw(form, 'title').replace(/\s+/g, ' ').trim();
	const problem = templateProblem(
		title,
		lists.map((l) => l.name)
	);
	if (problem) throw new FormError(problem, 'title');
	// Platzhalter so schreiben wie die Liste heißt
	const fixed = title.replace(
		/\{([^{}]+)\}/g,
		(_, n: string) => `{${listFor(n, lists)?.name ?? n}}`
	);
	const icon = raw(form, 'icon');
	await db.insert(choreTemplates).values({
		familyId,
		title: fixed,
		icon: CHORE_ICONS.includes(icon) ? icon : '⭐',
		points: parsePoints(raw(form, 'points'))
	});
	publish(familyId, 'chores');
	return fixed;
}

export async function deleteTemplate(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	await db
		.delete(choreTemplates)
		.where(and(eq(choreTemplates.familyId, familyId), eq(choreTemplates.id, id)));
	publish(familyId, 'chores');
}

function listName(text: string): string {
	const name = text.replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
	if (!name || name.length > LIST_NAME_MAX) {
		throw new FormError(`Bitte einen Namen (höchstens ${LIST_NAME_MAX} Zeichen).`, 'name');
	}
	return name[0].toLocaleUpperCase('de-DE') + name.slice(1);
}

export async function addList(familyId: string, form: FormData) {
	const { lists } = await loadTemplates(familyId);
	if (lists.length >= MAX_LISTS) throw new FormError(`Höchstens ${MAX_LISTS} Listen.`);
	const name = listName(raw(form, 'name'));
	if (listFor(name, lists)) throw new FormError(`Die Liste „${name}“ gibt es schon.`, 'name');
	const items = splitItems(raw(form, 'items')).slice(0, MAX_ITEMS);
	await db.insert(choreLists).values({ familyId, name, items });
	publish(familyId, 'chores');
	return name;
}

export async function deleteList(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	await db.delete(choreLists).where(and(eq(choreLists.familyId, familyId), eq(choreLists.id, id)));
	publish(familyId, 'chores');
}

async function getList(familyId: string, id: string) {
	if (!UUID.test(id)) throw new FormError('Liste nicht gefunden.');
	const [list] = await db
		.select()
		.from(choreLists)
		.where(and(eq(choreLists.familyId, familyId), eq(choreLists.id, id)));
	if (!list) throw new FormError('Liste nicht gefunden.');
	return list;
}

/** Einträge hinzufügen („Dachboden“ oder „Dachboden, Balkon“) */
export async function addItems(familyId: string, id: string, text: string) {
	const list = await getList(familyId, id);
	const fresh = splitItems(text).filter(
		(i) => !list.items.some((x) => x.toLocaleLowerCase('de-DE') === i.toLocaleLowerCase('de-DE'))
	);
	if (!fresh.length) {
		throw new FormError(
			text.trim()
				? 'Das steht schon in der Liste.'
				: `Bitte einen Eintrag (höchstens ${ITEM_MAX} Zeichen).`,
			'item'
		);
	}
	if (list.items.length + fresh.length > MAX_ITEMS) {
		throw new FormError(`Höchstens ${MAX_ITEMS} Einträge je Liste.`, 'item');
	}
	await db
		.update(choreLists)
		.set({ items: [...list.items, ...fresh] })
		.where(eq(choreLists.id, list.id));
	publish(familyId, 'chores');
	return { list: list.name, added: fresh };
}

export async function removeItem(familyId: string, id: string, item: string) {
	const list = await getList(familyId, id);
	await db
		.update(choreLists)
		.set({ items: list.items.filter((x) => x !== item) })
		.where(eq(choreLists.id, list.id));
	publish(familyId, 'chores');
}
