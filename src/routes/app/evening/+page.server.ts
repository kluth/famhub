import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { publicMember } from '#lib/server/public.js';
import { formFail } from '#lib/server/validation.js';
import { defaultEveningSteps, listEveningPlans, saveEveningPlan } from '#lib/server/together.js';
import { liveKey } from '#lib/live-topics.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireFamilyMember(event);
	event.depends(liveKey('together'), liveKey('members'));
	const [people, plans] = await Promise.all([
		listFamilyMembers(family.id),
		listEveningPlans(family.id)
	]);
	const fallback = defaultEveningSteps();
	return {
		children: people
			.filter((p) => p.role === 'child')
			.map((p) => {
				const plan = plans.find((x) => x.memberId === p.id);
				return {
					...publicMember(p),
					bedtime: p.bedtime ?? '',
					configured: !!plan,
					steps: plan ? plan.steps.map((s) => `${s.icon} ${s.label}`).join('\n') : fallback,
					leadMinutes: plan?.leadMinutes ?? 45,
					yellowMinutes: plan?.yellowMinutes ?? 15,
					points: plan?.points ?? 10,
					wakeTimes: plan?.wakeTimes ?? Array(7).fill('')
				};
			})
	};
};

export const actions: Actions = {
	save: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await saveEveningPlan(family.id, form);
			return { saved: 'Abendroutine gespeichert.' };
		} catch (e) {
			return formFail(e);
		}
	}
};
