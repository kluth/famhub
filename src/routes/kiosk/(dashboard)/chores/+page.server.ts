import type { Actions, PageServerLoad } from './$types';
import { requireDevice, setKioskMember } from '#lib/server/auth.js';
import {
	balances,
	choreBoard,
	claimChore,
	completeChore,
	releaseChore,
	undoCompletion
} from '#lib/server/chores.js';
import { requireKioskMember } from '#lib/server/kiosk.js';
import { todayFor } from '#lib/server/today.js';
import { formFail, raw } from '#lib/server/validation.js';
import { liveKey } from '#lib/live-topics.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireDevice(event);
	event.depends(liveKey('chores'));
	const [board, points] = await Promise.all([
		choreBoard(family.id, todayFor(family)),
		balances(family.id)
	]);
	return { board, points, pointsPrivate: family.pointsPrivate };
};

export const actions: Actions = {
	complete: async (event) => {
		const form = await event.request.formData();
		try {
			const { device, family, member } = await requireKioskMember(event);
			const result = await completeChore({
				familyId: family.id,
				choreId: raw(form, 'choreId'),
				actor: member,
				forMemberId: raw(form, 'forMemberId') || null,
				date: todayFor(family),
				photo: form.get('photo')
			});
			await setKioskMember(device.id, member.id);
			return {
				completed: result.points,
				pending: result.pending,
				badge: result.badge ? `${result.badge.icon} ${result.badge.label}` : null,
				memberId: result.memberId,
				bloomed: result.bloomed,
				jarFull: result.jarFull,
				times: result.times
			};
		} catch (e) {
			return formFail(e);
		}
	},

	claim: async (event) => {
		const form = await event.request.formData();
		try {
			const { device, family, member } = await requireKioskMember(event);
			const r = await claimChore({
				familyId: family.id,
				choreId: raw(form, 'choreId'),
				actor: member,
				date: todayFor(family)
			});
			await setKioskMember(device.id, member.id);
			return { claimed: `${r.icon} ${member.displayName} macht „${r.title}“.` };
		} catch (e) {
			return formFail(e);
		}
	},

	release: async (event) => {
		const form = await event.request.formData();
		try {
			const { family, member } = await requireKioskMember(event);
			await releaseChore({
				familyId: family.id,
				choreId: raw(form, 'choreId'),
				actor: member,
				forMemberId: raw(form, 'forMemberId') || null,
				date: todayFor(family)
			});
			return { released: true };
		} catch (e) {
			return formFail(e);
		}
	},

	undo: async (event) => {
		const form = await event.request.formData();
		try {
			const { family, member } = await requireKioskMember(event);
			await undoCompletion(family.id, raw(form, 'completionId'), member, todayFor(family));
			return { undone: true };
		} catch (e) {
			return formFail(e);
		}
	}
};
