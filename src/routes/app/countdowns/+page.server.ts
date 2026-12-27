import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import {
	createCountdown,
	deleteCountdown,
	parseCountdownForm,
	upcomingFor
} from '#lib/server/special-days.js';
import { todayFor } from '#lib/server/today.js';
import { formFail, raw } from '#lib/server/validation.js';
import { liveKey } from '#lib/live-topics.js';
import { memberViewer } from '#lib/calendar/filters.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { publicMember } from '#lib/server/public.js';
import { parseSecret } from '#lib/server/secrets.js';

export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('calendar'), liveKey('members'));
	// Alles im nächsten Jahr – jährliche Tage kommen darin genau einmal vor
	const [days, familyMembers] = await Promise.all([
		upcomingFor(family, 366, memberViewer(member.id)),
		listFamilyMembers(family.id)
	]);
	return {
		days,
		today: todayFor(family),
		me: member.id,
		members: familyMembers.map(publicMember)
	};
};

export const actions: Actions = {
	create: async (event) => {
		const { family, member } = requireParent(event);
		const form = await event.request.formData();
		try {
			const memberIds = (await listFamilyMembers(family.id)).map((m) => m.id);
			const { hiddenFrom } = parseSecret(form, { me: member, memberIds, family });
			await createCountdown(family.id, { ...parseCountdownForm(form), hiddenFrom });
			return { saved: 'Gespeichert.' };
		} catch (e) {
			return formFail(e);
		}
	},
	remove: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await deleteCountdown(family.id, raw(form, 'id'));
		return { saved: 'Gelöscht.' };
	}
};
