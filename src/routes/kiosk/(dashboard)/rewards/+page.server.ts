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

export const load: PageServerLoad = async (event) => {
	const { family } = requireDevice(event);
	event.depends(liveKey('chores'));
	const [rewardList, points, redemptionList, jar, people] = await Promise.all([
		listRewards(family.id),
		balances(family.id),
		listRedemptions(family.id, 20),
		openJar(family.id),
		listFamilyMembers(family.id)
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
		jar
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
	}
};
