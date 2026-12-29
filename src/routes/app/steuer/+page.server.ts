import type { Actions, PageServerLoad } from './$types';
import { error } from '@sveltejs/kit';
import { requireParent } from '#lib/server/auth.js';
import { addTaxDoc, removeTaxDoc, taxOverview, toggleSkip } from '#lib/server/tax-folder.js';
import { formFail, raw } from '#lib/server/validation.js';
import { todayFor } from '#lib/server/today.js';
import { liveKey } from '#lib/live-topics.js';
import { taxDeadline, taxYear } from '#lib/tax-folder.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireParent(event);
	event.depends(liveKey('orga'), liveKey('health'));
	const today = todayFor(family);
	const year = Number(event.url.searchParams.get('jahr') ?? taxYear(today));
	if (!Number.isInteger(year) || year < 2000 || year > 2100)
		error(404, 'Dieses Jahr gibt es nicht.');
	return { year, today, deadline: taxDeadline(year), ...(await taxOverview(family, year)) };
};

export const actions: Actions = {
	add: async (event) => {
		const { family, member } = requireParent(event);
		const form = await event.request.formData();
		try {
			await addTaxDoc(family.id, member.id, form);
			return { saved: 'Beleg liegt in der Mappe.' };
		} catch (e) {
			return formFail(e, { category: raw(form, 'category') });
		}
	},
	skip: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await toggleSkip(family.id, Number(raw(form, 'year')), raw(form, 'category'));
			return { saved: 'Gespeichert.' };
		} catch (e) {
			return formFail(e);
		}
	},
	remove: async (event) => {
		const { family } = requireParent(event);
		await removeTaxDoc(family.id, raw(await event.request.formData(), 'id'));
		return { saved: 'Beleg entfernt.' };
	}
};
