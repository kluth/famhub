import type { RequestEvent } from '@sveltejs/kit';
import { FormError, formFail, raw } from './validation.js';
import {
	addPantryItem,
	lookupBarcode,
	pantryOverview,
	removePantryItem,
	setPantryDate
} from './pantry.js';
import { todayFor } from './today.js';
import { addStock, deleteStaple, saveStaple, setStapleLevel, stockOverview } from './staples.js';
import { addDays } from '#lib/chores/schedule.js';
import type { Family } from './db/schema.js';

/** So viele Packungen nimmt der Einräum-Modus auf einmal */
const MAX_BATCH = 40;
const text = (value: unknown) => (typeof value === 'string' ? value : '');

export type PantryActor = { family: Pick<Family, 'id' | 'timezone'>; memberId: string | null };

/** Gemeinsame Formular-Aktionen für den Vorrat in App und am Tablet */
export function pantryActions(actor: (event: RequestEvent) => Promise<PantryActor> | PantryActor) {
	async function run(
		event: RequestEvent,
		fn: (a: PantryActor, form: FormData) => Promise<Record<string, unknown> | void>
	) {
		const form = await event.request.formData();
		try {
			const a = await actor(event);
			return (await fn(a, form)) ?? { ok: true };
		} catch (e) {
			return formFail(e);
		}
	}

	return {
		add: (event: RequestEvent) =>
			run(event, async (a, form) => {
				const item = await addPantryItem({
					familyId: a.family.id,
					name: raw(form, 'name'),
					quantity: raw(form, 'quantity'),
					barcode: raw(form, 'barcode'),
					expiresOn: raw(form, 'expiresOn'),
					today: todayFor(a.family),
					memberId: a.memberId
				});
				return { added: item.name };
			}),

		lookup: (event: RequestEvent) =>
			run(event, async (a, form) => {
				const hit = await lookupBarcode(a.family.id, raw(form, 'barcode'));
				return hit
					? { name: hit.name, quantity: hit.quantity, source: hit.source }
					: { name: null };
			}),

		setDate: (event: RequestEvent) =>
			run(event, async (a, form) => {
				await setPantryDate(
					a.family.id,
					raw(form, 'id'),
					raw(form, 'expiresOn'),
					todayFor(a.family)
				);
			}),

		/** Einräum-Modus: viele gescannte Packungen auf einmal */
		addMany: (event: RequestEvent) =>
			run(event, async (a, form) => {
				let rows: unknown;
				try {
					rows = JSON.parse(raw(form, 'items') || '[]');
				} catch {
					throw new FormError('Das hat nicht geklappt – bitte noch einmal.');
				}
				if (!Array.isArray(rows) || rows.length === 0) throw new FormError('Nichts gescannt.');
				if (rows.length > MAX_BATCH) throw new FormError(`Höchstens ${MAX_BATCH} auf einmal.`);
				const today = todayFor(a.family);
				const added: string[] = [];
				for (const row of rows as Record<string, unknown>[]) {
					const days = Number(row.days);
					if (!Number.isInteger(days) || days < 0 || days > 3650) {
						throw new FormError('Bitte für jede Packung die Haltbarkeit wählen.');
					}
					const item = await addPantryItem({
						familyId: a.family.id,
						name: text(row.name),
						quantity: text(row.quantity),
						barcode: text(row.barcode),
						expiresOn: addDays(today, days),
						today,
						memberId: a.memberId
					});
					added.push(item.name);
				}
				return { addedMany: added.length };
			}),

		/** Reste oder Angebrochenes mit geschätzter Haltbarkeit */
		stock: (event: RequestEvent) =>
			run(event, async (a, form) => {
				const kind = raw(form, 'kind') === 'opened' ? 'opened' : 'leftover';
				const name = raw(form, 'name').trim();
				if (!name) throw new FormError('Was ist übrig oder offen?', 'stockName');
				if (name.length > 60) throw new FormError('Höchstens 60 Zeichen.', 'stockName');
				const item = await addStock(a.family, a.memberId, { name, kind });
				return { stocked: item.name, until: item.expiresOn };
			}),

		staple: (event: RequestEvent) =>
			run(event, async (a, form) => {
				const id = raw(form, 'id') || null;
				const saved = await saveStaple(a.family, a.memberId, id, {
					name: raw(form, 'name'),
					level: raw(form, 'level'),
					count: raw(form, 'count'),
					minCount: raw(form, 'minCount')
				});
				return { staple: saved.name, listed: saved.listed };
			}),

		stapleLevel: (event: RequestEvent) =>
			run(event, async (a, form) => {
				const saved = await setStapleLevel(
					a.family,
					a.memberId,
					raw(form, 'id'),
					raw(form, 'level')
				);
				return { staple: saved.name, listed: saved.listed };
			}),

		removeStaple: (event: RequestEvent) =>
			run(event, async (a, form) => {
				await deleteStaple(a.family.id, raw(form, 'id'));
			}),

		consume: (event: RequestEvent) =>
			run(event, async (a, form) => {
				return { consumed: await removePantryItem(a.family.id, raw(form, 'id')) };
			})
	};
}

export async function loadPantry(family: Pick<Family, 'id' | 'timezone'>) {
	const today = todayFor(family);
	const [{ items, recipes }, stock] = await Promise.all([
		pantryOverview(family.id, today),
		stockOverview(family)
	]);
	return { items, recipes, today, stock };
}
