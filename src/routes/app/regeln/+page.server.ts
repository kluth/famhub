import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import {
	addRule,
	approveRule,
	dropProposal,
	listRules,
	parseRuleForm,
	removeTally,
	retireRule,
	reviewedRule,
	talliesThisWeek
} from '#lib/server/rules.js';
import { todayFor } from '#lib/server/today.js';
import { formFail, raw, str } from '#lib/server/validation.js';
import { liveKey } from '#lib/live-topics.js';
import { canApprove, conflicting, RULE_TOPICS, topicLabel } from '#lib/rules.js';

export const load: PageServerLoad = async (event) => {
	event.depends(liveKey('rules'), liveKey('members'));
	const { family, member } = requireFamilyMember(event);
	const today = todayFor(family);
	const [rules, people, tallies] = await Promise.all([
		listRules(family.id),
		listFamilyMembers(family.id),
		talliesThisWeek(family.id, today)
	]);
	const name = (id: string | null) => people.find((p) => p.id === id)?.displayName ?? null;
	const children = people.filter((p) => p.role === 'child');
	const view = (r: (typeof rules)[number]) => ({
		id: r.id,
		topic: r.topic,
		topicLabel: topicLabel(r.topic),
		text: r.text,
		who: r.memberIds.map(name).filter((n): n is string => !!n),
		author: name(r.authorId),
		approvedBy: name(r.approvedBy),
		validFrom: r.validFrom,
		reviewOn: r.reviewOn,
		future: !!r.validFrom && r.validFrom > today,
		reviewDue: !!r.reviewOn && r.reviewOn <= today,
		waitingFor: name(r.waitingFor),
		canApprove: canApprove(r, member),
		canDrop: r.status === 'proposed' && (member.role === 'parent' || r.authorId === member.id),
		conflicts: r.status === 'proposed' ? conflicting(r, rules).map((c) => c.text) : []
	});
	return {
		isParent: member.role === 'parent',
		topics: RULE_TOPICS.map((t) => ({ key: t.key, label: t.label })),
		children: children.map((c) => ({ id: c.id, name: c.displayName })),
		active: rules.filter((r) => r.status === 'active').map(view),
		proposed: rules.filter((r) => r.status === 'proposed').map(view),
		retired: rules
			.filter((r) => r.status === 'retired')
			.slice(0, 20)
			.map(view),
		tallies: children
			.map((c) => {
				const mine = tallies.filter((t) => t.memberId === c.id);
				const labels = [...new Set(mine.map((t) => t.label))];
				return {
					name: c.displayName,
					items: labels.map((label) => ({
						label,
						entries: mine.filter((t) => t.label === label).map((t) => ({ id: t.id, day: t.day }))
					}))
				};
			})
			.filter((c) => c.items.length)
	};
};

export const actions: Actions = {
	add: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			const people = await listFamilyMembers(family.id);
			const childIds = people.filter((p) => p.role === 'child').map((p) => p.id);
			const { rule, conflicts } = await addRule(family.id, member, parseRuleForm(form, childIds));
			if (rule.status === 'active') return { saved: 'Regel gilt ab sofort.' };
			if (conflicts.length) {
				return {
					saved: `Widerspricht vielleicht „${conflicts[0].text}“ – die Regel gilt, sobald der andere Elternteil zustimmt.`
				};
			}
			return { saved: 'Vorschlag ist bei Mama und Papa.' };
		} catch (e) {
			return formFail(e);
		}
	},
	approve: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			await approveRule(family.id, raw(form, 'id'), member);
			return { saved: 'Regel gilt jetzt.' };
		} catch (e) {
			return formFail(e);
		}
	},
	drop: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			await dropProposal(family.id, raw(form, 'id'), member);
			return { saved: 'Vorschlag entfernt.' };
		} catch (e) {
			return formFail(e);
		}
	},
	retire: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await retireRule(family.id, raw(form, 'id'));
		return { saved: 'Regel gilt nicht mehr.' };
	},
	reviewed: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		const next = str(form, 'next', { optional: true });
		await reviewedRule(family.id, raw(form, 'id'), /^\d{4}-\d{2}-\d{2}$/.test(next) ? next : null);
		return { saved: 'Geprüft.' };
	},
	untally: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await removeTally(family.id, raw(form, 'id'));
		return { saved: 'Strich entfernt.' };
	}
};
