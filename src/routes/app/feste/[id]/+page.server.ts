import { error, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireParent } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import {
	addGuests,
	deleteParty,
	getParty,
	parsePartyForm,
	partyList,
	purgeGuests,
	removeGuest,
	saveParty,
	updateGuest
} from '#lib/server/parties.js';
import { todayFor } from '#lib/server/today.js';
import { formFail, raw } from '#lib/server/validation.js';
import { liveKey } from '#lib/live-topics.js';
import { dayLabel } from '#lib/knowledge.js';
import {
	favorsCount,
	parseSchedule,
	partySummary,
	PARTY_CLEANUP_DAYS,
	RSVP,
	isRsvp
} from '#lib/party.js';
import { addDays } from '#lib/chores/schedule.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireParent(event);
	event.depends(liveKey('family'), liveKey('shopping'));
	const found = await getParty(family.id, event.params.id);
	if (!found) error(404, 'Fest nicht gefunden.');
	const today = todayFor(family);
	const people = await listFamilyMembers(family.id);
	const { party, guests } = found;
	return {
		today,
		party: {
			...party,
			label: dayLabel(party.day, today),
			cleanupOn: dayLabel(addDays(party.day, PARTY_CLEANUP_DAYS + 1), today)
		},
		steps: parseSchedule(party.schedule),
		summary: partySummary(guests),
		favors: party.favors ? `${favorsCount(guests)}× ${party.favors}` : null,
		guests: guests.map((g) => ({
			...g,
			status: RSVP[isRsvp(g.rsvp) ? g.rsvp : 'open'],
			link: `${event.url.origin}/einladung/${g.token}`
		})),
		children: people
			.filter((p) => p.role === 'child')
			.map((p) => ({ id: p.id, name: p.displayName }))
	};
};

export const actions: Actions = {
	save: async (event) => {
		const { family, member } = requireParent(event);
		const form = await event.request.formData();
		try {
			await saveParty(
				family.id,
				event.params.id,
				parsePartyForm(form, await listFamilyMembers(family.id)),
				member
			);
			return { saved: 'Gespeichert.' };
		} catch (e) {
			return formFail(e);
		}
	},
	guests: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const n = await addGuests(family.id, event.params.id, raw(form, 'names'));
			return { saved: `${n} ${n === 1 ? 'Gast' : 'Gäste'} eingetragen.` };
		} catch (e) {
			return formFail(e);
		}
	},
	guest: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			return { saved: `${await updateGuest(family.id, form)} gespeichert.` };
		} catch (e) {
			return formFail(e);
		}
	},
	removeGuest: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await removeGuest(family.id, raw(form, 'guestId'));
		return { saved: 'Gast entfernt.' };
	},
	list: async (event) => {
		const { family, member } = requireParent(event);
		let listId: string;
		try {
			listId = await partyList(family.id, event.params.id, member);
		} catch (e) {
			return formFail(e);
		}
		redirect(303, `/app/shopping/${listId}`);
	},
	purge: async (event) => {
		const { family } = requireParent(event);
		await purgeGuests(family.id, event.params.id);
		return { saved: 'Gastdaten gelöscht.' };
	},
	delete: async (event) => {
		const { family } = requireParent(event);
		await deleteParty(family.id, event.params.id);
		redirect(303, '/app/feste');
	}
};
