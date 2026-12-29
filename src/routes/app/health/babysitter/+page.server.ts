import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { publicMember } from '#lib/server/public.js';
import { formFail, raw } from '#lib/server/validation.js';
import {
	addContact,
	listContacts,
	removeContact,
	saveBabysitterInfo,
	saveChildInfo,
	startBabysitter,
	stopBabysitter
} from '#lib/server/health.js';
import { liveKey } from '#lib/live-topics.js';
import { endShift, startShift } from '#lib/server/sitter-hours.js';
import { POISON_CENTRES, babysitterActive, poisonCentreFor } from '#lib/health.js';
import { localTime } from '#lib/time.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireFamilyMember(event);
	event.depends(liveKey('health'), liveKey('members'), liveKey('family'));
	const [people, contacts] = await Promise.all([
		listFamilyMembers(family.id),
		listContacts(family.id)
	]);
	const active = babysitterActive(family.babysitterUntil);
	return {
		people: people.map((p) => ({
			...publicMember(p),
			healthNotes: p.healthNotes,
			bedtime: p.bedtime
		})),
		contacts,
		poisonCentre: family.poisonCentre,
		suggested: poisonCentreFor(null, family.state),
		centres: POISON_CENTRES,
		note: family.babysitterNote,
		until:
			active && family.babysitterUntil ? localTime(family.babysitterUntil, family.timezone) : null
	};
};

export const actions: Actions = {
	start: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const end = await startBabysitter(family, raw(form, 'until'));
			await startShift(family.id, raw(form, 'sitter'), raw(form, 'rate'), end);
			return { saved: `Babysitter-Modus läuft bis ${localTime(end, family.timezone)} Uhr.` };
		} catch (e) {
			return formFail(e);
		}
	},
	stop: async (event) => {
		const { family } = requireParent(event);
		await stopBabysitter(family.id);
		await endShift(family.id);
		return { saved: 'Babysitter-Modus beendet.' };
	},
	info: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await saveBabysitterInfo(family.id, form);
			return { saved: 'Gespeichert.' };
		} catch (e) {
			return formFail(e);
		}
	},
	child: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await saveChildInfo(family.id, form);
			return { saved: 'Gespeichert.' };
		} catch (e) {
			return formFail(e);
		}
	},
	addContact: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await addContact(family.id, form);
			return { saved: 'Nummer gespeichert.' };
		} catch (e) {
			return formFail(e);
		}
	},
	removeContact: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await removeContact(family.id, raw(form, 'id'));
		return { saved: 'Gelöscht.' };
	}
};
