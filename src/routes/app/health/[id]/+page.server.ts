import { error } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import { getFamilyMember } from '#lib/server/families.js';
import { publicMember } from '#lib/server/public.js';
import { todayFor } from '#lib/server/today.js';
import { formFail, raw } from '#lib/server/validation.js';
import {
	addVaccination,
	listCheckups,
	listVaccinations,
	removeVaccination,
	setCheckup,
	vaccinationDone
} from '#lib/server/health.js';
import { liveKey } from '#lib/live-topics.js';
import { VACCINE_SUGGESTIONS, checkupPlan } from '#lib/health.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireFamilyMember(event);
	event.depends(liveKey('health'), liveKey('members'));
	const target = await getFamilyMember(family.id, event.params.id);
	if (!target) error(404, 'Person nicht gefunden.');
	const today = todayFor(family);
	const [done, vacc] = await Promise.all([listCheckups(family.id), listVaccinations(family.id)]);
	const mine = Object.fromEntries(
		done.filter((c) => c.memberId === target.id).map((c) => [c.code, c.doneOn])
	);
	return {
		today,
		target: publicMember(target),
		plan:
			target.role === 'child' && target.birthday ? checkupPlan(target.birthday, mine, today) : null,
		vaccinations: vacc.filter((v) => v.memberId === target.id),
		suggestions: VACCINE_SUGGESTIONS
	};
};

export const actions: Actions = {
	checkup: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await setCheckup(
				family.id,
				event.params.id,
				raw(form, 'code'),
				form.get('done') === 'true',
				raw(form, 'doneOn') || null
			);
			return { saved: 'Gespeichert.' };
		} catch (e) {
			return formFail(e);
		}
	},
	vaccination: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		form.set('memberId', event.params.id);
		try {
			await addVaccination(family.id, form);
			return { saved: 'Impfung eingetragen.' };
		} catch (e) {
			return formFail(e);
		}
	},
	vaccinationDone: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await vaccinationDone(family.id, raw(form, 'id'), todayFor(family));
		return { saved: 'Als geimpft eingetragen.' };
	},
	removeVaccination: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await removeVaccination(family.id, raw(form, 'id'));
		return { saved: 'Gelöscht.' };
	}
};
