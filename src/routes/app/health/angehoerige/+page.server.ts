import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import { formFail, raw } from '#lib/server/validation.js';
import { todayFor } from '#lib/server/today.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { publicMember } from '#lib/server/public.js';
import {
	addCareEntry,
	addRelative,
	careOverview,
	claimRide,
	doneCareEntry,
	removeCareEntry,
	removeRelative,
	updateRelative
} from '#lib/server/care.js';
import { liveKey } from '#lib/live-topics.js';
import { CARE_DEADLINE_TEMPLATES } from '#lib/care.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireFamilyMember(event);
	event.depends(liveKey('health'), liveKey('members'));
	const [overview, people] = await Promise.all([
		careOverview(family),
		listFamilyMembers(family.id)
	]);
	return {
		...overview,
		people: people.map(publicMember),
		templates: CARE_DEADLINE_TEMPLATES
	};
};

type Event = Parameters<Actions[string]>[0];
const wrap = (fn: (event: Event) => Promise<object>) => async (event: Event) => {
	try {
		return await fn(event);
	} catch (e) {
		return formFail(e);
	}
};

export const actions: Actions = {
	add: wrap(async (event) => {
		const { family } = requireParent(event);
		const name = await addRelative(family.id, await event.request.formData());
		return { saved: `${name} eingetragen.`, at: 'new' };
	}),
	update: wrap(async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await updateRelative(family.id, form);
		return { saved: 'Gespeichert.', at: raw(form, 'id') };
	}),
	remove: wrap(async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await removeRelative(family.id, raw(form, 'id'));
		return { saved: 'Gelöscht.', at: 'new' };
	}),
	entry: wrap(async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		const r = await addCareEntry(family.id, form, member.id, todayFor(family));
		const text = {
			ride: 'Fahrt eingetragen – am Abend vorher erinnert FamHub.',
			deadline: 'Frist eingetragen – FamHub erinnert eine Woche vorher und am Tag.',
			diary: 'Ins Pflegetagebuch geschrieben.'
		}[r.kind];
		return { saved: text, at: raw(form, 'relativeId') };
	}),
	claim: wrap(async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		await claimRide(family.id, raw(form, 'id'), form.get('release') ? null : member.id);
		return {
			saved: form.get('release') ? 'Abgegeben.' : 'Danke – du fährst.',
			at: raw(form, 'relativeId')
		};
	}),
	done: wrap(async (event) => {
		const { family } = requireFamilyMember(event);
		const form = await event.request.formData();
		await doneCareEntry(family.id, raw(form, 'id'));
		return { saved: 'Erledigt.', at: raw(form, 'relativeId') };
	}),
	removeEntry: wrap(async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await removeCareEntry(family.id, raw(form, 'id'));
		return { saved: 'Gelöscht.', at: raw(form, 'relativeId') };
	})
};
