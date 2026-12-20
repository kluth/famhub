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

export const load: PageServerLoad = async (event) => {
	const { family } = requireFamilyMember(event);
	event.depends(liveKey('calendar'), liveKey('members'));
	// Alles im nächsten Jahr – jährliche Tage kommen darin genau einmal vor
	const days = await upcomingFor(family, 366);
	return { days, today: todayFor(family) };
};

export const actions: Actions = {
	create: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await createCountdown(family.id, parseCountdownForm(form));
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
