import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { todayFor } from '#lib/server/today.js';
import { formFail } from '#lib/server/validation.js';
import { addLearn, deleteLearn, learnFor, shareLearn } from '#lib/server/kids.js';
import { averages } from '#lib/learn.js';

/**
 * Lernheft (P18): Noten und Lernnotizen führt jede Person selbst. Eltern sehen nur, was ein Kind
 * geteilt hat. Nichts davon erscheint am Tablet oder im KI-Kontext.
 */
export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	const [{ mine, shared }, people] = await Promise.all([
		learnFor(family.id, member),
		listFamilyMembers(family.id)
	]);
	const name = (id: string) => people.find((p) => p.id === id)?.displayName ?? '';
	return {
		today: todayFor(family),
		mine,
		averages: averages(mine.filter((e) => e.kind === 'grade')),
		shared: shared.map((e) => ({ ...e, name: name(e.memberId) }))
	};
};

export const actions: Actions = {
	add: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			await addLearn(family, member, form);
			return { saved: 'Eingetragen.' };
		} catch (e) {
			return formFail(e, Object.fromEntries(form) as Record<string, string>);
		}
	},
	share: async (event) => {
		const { family, member } = requireFamilyMember(event);
		try {
			const shared = await shareLearn(family, member, await event.request.formData());
			return { saved: shared ? 'Geteilt.' : 'Nur noch für dich.' };
		} catch (e) {
			return formFail(e);
		}
	},
	delete: async (event) => {
		const { family, member } = requireFamilyMember(event);
		await deleteLearn(family, member, await event.request.formData());
		return { saved: 'Gelöscht.' };
	}
};
