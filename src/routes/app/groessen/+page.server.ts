import type { Actions, PageServerLoad } from './$types';
import { fail } from '@sveltejs/kit';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import { FormError, raw } from '#lib/server/validation.js';
import { todayFor } from '#lib/server/today.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { addSizeForm, deleteSize, listSizes, sizeSavedText } from '#lib/server/sizes.js';
import { currentSizes } from '#lib/sizes.js';

export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	const [people, sizes] = await Promise.all([listFamilyMembers(family.id), listSizes(family.id)]);
	const kids = people.filter((p) => p.role === 'child');
	return {
		today: todayFor(family),
		canEdit: member.role === 'parent',
		kids: kids.map((k) => {
			const entries = sizes
				.filter((s) => s.memberId === k.id)
				.map((s) => ({ id: s.id, kind: s.kind, value: s.value, day: s.day }));
			return { id: k.id, displayName: k.displayName, current: currentSizes(entries), entries };
		})
	};
};

export const actions: Actions = {
	add: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		const at = raw(form, 'memberId');
		try {
			const saved = await addSizeForm(family, form);
			return { at, saved: sizeSavedText(saved.child.displayName, saved.kind, saved.value) };
		} catch (e) {
			if (e instanceof FormError) return fail(400, { at, error: e.message, field: e.field });
			throw e;
		}
	},
	remove: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await deleteSize(family.id, raw(form, 'id'));
		return { at: raw(form, 'memberId'), saved: 'Eintrag entfernt.' };
	}
};
