import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import {
	addParcel,
	listParcels,
	markDelivered,
	parseParcelForm,
	removeParcel,
	saveDhlKey
} from '#lib/server/parcels.js';
import { publicMember } from '#lib/server/public.js';
import { todayFor } from '#lib/server/today.js';
import { formFail, raw } from '#lib/server/validation.js';
import { addDays } from '#lib/chores/schedule.js';
import { liveKey } from '#lib/live-topics.js';
import { trackingUrl, isCarrier } from '#lib/parcels.js';

export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('travel'), liveKey('members'));
	const [list, people] = await Promise.all([listParcels(family.id), listFamilyMembers(family.id)]);
	const today = todayFor(family);
	return {
		today,
		tomorrow: addDays(today, 1),
		people: people.map(publicMember),
		hasDhlKey: !!family.dhlApiKey,
		// Geschenke für mich sehe ich nicht – sonst ist die Überraschung weg
		parcels: list
			.filter((p) => !(p.gift && p.memberId === member.id))
			.map((p) => ({
				id: p.id,
				carrier: p.carrier,
				number: p.number,
				label: p.label,
				memberId: p.memberId,
				gift: p.gift,
				status: p.status,
				statusText: p.statusText,
				location: p.location,
				expectedFrom: p.expectedFrom,
				expectedTo: p.expectedTo,
				deliveredAt: p.deliveredAt,
				checkedAt: p.checkedAt,
				lastError: p.lastError,
				url: isCarrier(p.carrier) ? trackingUrl(p.carrier, p.number) : null
			}))
	};
};

export const actions: Actions = {
	add: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			await addParcel(family.id, member.id, parseParcelForm(form));
			return { saved: 'Paket wird verfolgt.' };
		} catch (e) {
			return formFail(e);
		}
	},
	delivered: async (event) => {
		const { family } = requireFamilyMember(event);
		const form = await event.request.formData();
		await markDelivered(family.id, raw(form, 'id'));
		return { saved: 'Als angekommen markiert.' };
	},
	remove: async (event) => {
		const { family } = requireFamilyMember(event);
		const form = await event.request.formData();
		await removeParcel(family.id, raw(form, 'id'));
		return { saved: 'Entfernt.' };
	},
	dhlKey: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const key = raw(form, 'key');
			await saveDhlKey(family.id, form.has('clear') ? '' : key);
			return {
				saved: form.has('clear') ? 'DHL-Schlüssel entfernt.' : 'DHL-Schlüssel gespeichert.'
			};
		} catch (e) {
			return formFail(e);
		}
	}
};
