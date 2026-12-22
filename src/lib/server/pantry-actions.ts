import type { RequestEvent } from '@sveltejs/kit';
import { formFail, raw } from './validation.js';
import {
	addPantryItem,
	lookupBarcode,
	pantryOverview,
	removePantryItem,
	setPantryDate
} from './pantry.js';
import { todayFor } from './today.js';
import type { Family } from './db/schema.js';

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

		consume: (event: RequestEvent) =>
			run(event, async (a, form) => {
				return { consumed: await removePantryItem(a.family.id, raw(form, 'id')) };
			})
	};
}

export async function loadPantry(family: Pick<Family, 'id' | 'timezone'>) {
	const today = todayFor(family);
	const { items, recipes } = await pantryOverview(family.id, today);
	return { items, recipes, today };
}
