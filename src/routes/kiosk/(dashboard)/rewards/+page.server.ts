import type { Actions, PageServerLoad } from './$types';
import { requireDevice } from '#lib/server/auth.js';
import { balances, listRedemptions, listRewards, redeemReward } from '#lib/server/chores.js';
import { requireKioskMember } from '#lib/server/kiosk.js';
import { formFail, raw } from '#lib/server/validation.js';
import { liveKey } from '#lib/live-topics.js';
import { openJar } from '#lib/server/jar.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { todayFor } from '#lib/server/today.js';
import { isPrivilege, rewardsFor } from '#lib/reward-rules.js';
import {
	mediaAccounts,
	savingGoals,
	setSavingGoal,
	startMedia,
	stopMedia
} from '#lib/server/little-ones.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireDevice(event);
	event.depends(liveKey('chores'));
	const [rewardList, points, redemptionList, jar, people, goals, media] = await Promise.all([
		listRewards(family.id),
		balances(family.id),
		listRedemptions(family.id, 20),
		openJar(family.id),
		listFamilyMembers(family.id),
		savingGoals(family.id),
		mediaAccounts(family)
	]);
	const today = todayFor(family);
	return {
		// Je Belohnung: für wen sie gilt (P18). Ohne Anmeldung nur die ohne Einschränkung.
		rewards: rewardList.map((r) => ({
			...r,
			privilege: isPrivilege(r),
			open: !r.memberIds.length && r.minAge === null,
			forIds: people.filter((m) => rewardsFor([r], m, today).length).map((m) => m.id)
		})),
		points,
		wishes: redemptionList.filter((r) => !r.fulfilledAt),
		pointsPrivate: family.pointsPrivate,
		jar,
		/** Sparziele der Kinder (P12) */
		goals,
		/** Medienzeit-Konten (P12, nur wenn eingeschaltet) */
		media
	};
};

export const actions: Actions = {
	redeem: async (event) => {
		const form = await event.request.formData();
		try {
			const { family, member } = await requireKioskMember(event);
			const reward = await redeemReward(family.id, raw(form, 'rewardId'), member);
			return { redeemed: reward.title, icon: reward.icon };
		} catch (e) {
			return formFail(e);
		}
	},

	savingGoal: async (event) => {
		const form = await event.request.formData();
		try {
			const { family, member } = await requireKioskMember(event);
			await setSavingGoal(family, member, member.id, raw(form, 'rewardId'));
			return { goal: true };
		} catch (e) {
			return formFail(e);
		}
	},

	mediaStart: async (event) => {
		const form = await event.request.formData();
		try {
			const { family, member } = await requireKioskMember(event);
			const r = await startMedia(family.id, member, member.id, Number(raw(form, 'minutes')));
			return { mediaStarted: r.minutes };
		} catch (e) {
			return formFail(e);
		}
	},

	mediaStop: async (event) => {
		try {
			const { family, member } = await requireKioskMember(event);
			return { mediaStopped: await stopMedia(family.id, member, member.id) };
		} catch (e) {
			return formFail(e);
		}
	}
};
