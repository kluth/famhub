import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { publicMember } from '#lib/server/public.js';
import {
	adjustPoints,
	archiveReward,
	balances,
	cancelRedemption,
	createReward,
	fulfillRedemption,
	ledger,
	listRedemptions,
	listRewards,
	parseRewardForm,
	saveFairness,
	updateReward
} from '#lib/server/chores.js';
import { formFail, raw } from '#lib/server/validation.js';
import {
	addBonus,
	closeJar,
	openJar,
	parseJarForm,
	pastJars,
	startJar,
	updateJar
} from '#lib/server/jar.js';
import { liveKey } from '#lib/live-topics.js';
import { rewardsFor } from '#lib/reward-rules.js';
import { todayFor } from '#lib/server/today.js';

export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('chores'), liveKey('members'));
	const [familyMembers, rewardList, redemptionList, points, history, jar, jars] = await Promise.all(
		[
			listFamilyMembers(family.id),
			listRewards(family.id),
			listRedemptions(family.id),
			balances(family.id),
			ledger(family.id),
			openJar(family.id),
			pastJars(family.id)
		]
	);
	return {
		members: familyMembers.map(publicMember),
		// Kinder sehen nur, was für sie gilt (P18)
		rewards: rewardsFor(rewardList, member, todayFor(family)),
		redemptions: redemptionList,
		points,
		history,
		// Fairness (P12): nur für Eltern
		fairness:
			member.role === 'parent'
				? Object.fromEntries(
						familyMembers.map((m) => [m.id, { factor: m.pointsFactor, goal: m.weekGoal }])
					)
				: null,
		pointsPrivate: family.pointsPrivate,
		jar,
		jars: jars.map((j) => ({
			...j,
			filledAt: j.filledAt?.toISOString() ?? null,
			closedAt: j.closedAt?.toISOString() ?? null
		}))
	};
};

function parentAction(
	fn: (ctx: ReturnType<typeof requireParent>, form: FormData) => Promise<unknown>
) {
	return async (event: Parameters<typeof requireParent>[0]) => {
		const ctx = requireParent(event);
		const form = await event.request.formData();
		try {
			await fn(ctx, form);
			return { ok: true };
		} catch (e) {
			return formFail(e);
		}
	};
}

export const actions: Actions = {
	startJar: parentAction(({ family }, form) => startJar(family.id, parseJarForm(form))),
	updateJar: parentAction(({ family }, form) => updateJar(family.id, parseJarForm(form))),
	jarBonus: parentAction(({ family }, form) => addBonus(family.id, Number(raw(form, 'delta')))),
	closeJar: parentAction(({ family }) => closeJar(family.id)),
	createReward: parentAction(({ family }, form) => createReward(family.id, parseRewardForm(form))),
	updateReward: parentAction(({ family }, form) =>
		updateReward(family.id, raw(form, 'id'), parseRewardForm(form))
	),
	archiveReward: parentAction(({ family }, form) => archiveReward(family.id, raw(form, 'id'))),
	fulfill: parentAction(({ family }, form) => fulfillRedemption(family.id, raw(form, 'id'))),
	cancel: parentAction(({ family, member }, form) =>
		cancelRedemption(family.id, raw(form, 'id'), member)
	),
	fairness: parentAction(({ family }, form) => saveFairness(family.id, form)),
	adjust: parentAction(({ family, member }, form) =>
		adjustPoints(
			family.id,
			raw(form, 'memberId'),
			Number(raw(form, 'delta')),
			raw(form, 'reason'),
			member
		)
	)
};
