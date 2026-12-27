import { eq } from 'drizzle-orm';
import type { Actions, PageServerLoad } from './$types';
import { db } from '#lib/server/db/index.js';
import { members } from '#lib/server/db/schema.js';
import { requireFamilyMember } from '#lib/server/auth.js';
import {
	getVapidKeys,
	listSubscriptions,
	removeSubscription,
	sendToUsers
} from '#lib/server/push/index.js';
import { formFail, FormError, raw } from '#lib/server/validation.js';
import { statsFor } from '#lib/server/push/stats.js';

export const load: PageServerLoad = async (event) => {
	const { user, member } = requireFamilyMember(event);
	const [keys, subscriptions, stats] = await Promise.all([
		getVapidKeys(),
		listSubscriptions(user.id),
		statsFor(member.id)
	]);
	return {
		stats,
		vapidPublicKey: keys.publicKey,
		subscriptions,
		prefs: {
			calendar: member.notifyCalendar,
			chores: member.notifyChores,
			board: member.notifyBoard,
			waste: member.notifyWaste,
			orga: member.notifyOrga,
			travel: member.notifyTravel,
			health: member.notifyHealth,
			family: member.notifyFamily
		}
	};
};

export const actions: Actions = {
	prefs: async (event) => {
		const { member } = requireFamilyMember(event);
		const form = await event.request.formData();
		await db
			.update(members)
			.set({
				notifyCalendar: form.has('calendar'),
				notifyChores: form.has('chores'),
				notifyBoard: form.has('board'),
				notifyWaste: form.has('waste'),
				notifyOrga: form.has('orga'),
				notifyTravel: form.has('travel'),
				notifyHealth: form.has('health'),
				notifyFamily: form.has('family')
			})
			.where(eq(members.id, member.id));
		return { saved: 'Gespeichert.' };
	},
	test: async (event) => {
		const { user } = requireFamilyMember(event);
		try {
			const sent = await sendToUsers([user.id], {
				title: '🔔 Test von FamHub',
				body: 'So sehen Benachrichtigungen aus.',
				url: '/app/notifications',
				tag: 'test'
			});
			if (sent === 0) throw new FormError('Kein Gerät hat die Nachricht angenommen.');
			return { saved: sent === 1 ? 'Testnachricht gesendet.' : `An ${sent} Geräte gesendet.` };
		} catch (e) {
			return formFail(e);
		}
	},
	removeDevice: async (event) => {
		const { user } = requireFamilyMember(event);
		const form = await event.request.formData();
		await removeSubscription(user.id, { id: raw(form, 'id') });
		return { saved: 'Gerät entfernt.' };
	}
};
