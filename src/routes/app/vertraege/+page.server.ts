import type { Actions, PageServerLoad } from './$types';
import { requireParent } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import {
	addContract,
	cancelContract,
	listContracts,
	removeContract
} from '#lib/server/contracts.js';
import { formFail, raw } from '#lib/server/validation.js';
import { todayFor } from '#lib/server/today.js';
import { liveKey } from '#lib/live-topics.js';
import { cancelBy, contractTotals, currentEnd } from '#lib/contracts.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireParent(event);
	event.depends(liveKey('orga'));
	const today = todayFor(family);
	const [list, people] = await Promise.all([
		listContracts(family.id),
		listFamilyMembers(family.id)
	]);
	const active = list.filter((c) => !c.cancelledAt || (currentEnd(c, today) ?? today) >= today);
	return {
		today,
		contracts: active.map((c) => ({
			...c,
			end: currentEnd(c, today),
			cancelBy: c.cancelledAt ? null : cancelBy(c, today)
		})),
		totals: contractTotals(active.filter((c) => !c.cancelledAt)),
		people: people.filter((p) => p.role !== 'guest').map((p) => ({ id: p.id, name: p.displayName }))
	};
};

export const actions: Actions = {
	add: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await addContract(family.id, form, todayFor(family));
			return { saved: 'Vertrag eingetragen.' };
		} catch (e) {
			return formFail(e, { name: raw(form, 'name') });
		}
	},
	cancel: async (event) => {
		const { family } = requireParent(event);
		try {
			await cancelContract(family.id, raw(await event.request.formData(), 'id'));
			return { saved: 'Als gekündigt vermerkt.' };
		} catch (e) {
			return formFail(e);
		}
	},
	remove: async (event) => {
		const { family } = requireParent(event);
		await removeContract(family.id, raw(await event.request.formData(), 'id'));
		return { saved: 'Vertrag entfernt.' };
	}
};
