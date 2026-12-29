import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { publicMember } from '#lib/server/public.js';
import { todayFor } from '#lib/server/today.js';
import { formFail, raw } from '#lib/server/validation.js';
import {
	addOuting,
	closePoll,
	createPoll,
	deletePoll,
	listOutings,
	listPolls,
	outingDone,
	planOuting,
	removeOuting,
	toggleFan,
	vote,
	weekendTip
} from '#lib/server/together.js';
import { liveKey } from '#lib/live-topics.js';
import { isOver, shieldKidVotes, tally, weekendOf } from '#lib/together.js';

export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('together'), liveKey('members'));
	const today = todayFor(family);
	const [people, polls, outings] = await Promise.all([
		listFamilyMembers(family.id),
		listPolls(family.id),
		listOutings(family.id)
	]);
	const tip = await weekendTip(family, today, outings);
	const kidIds = people.filter((m) => m.role === 'child').map((m) => m.id);
	return {
		today,
		people: people.map(publicMember),
		polls: polls.map((p) => ({
			id: p.id,
			question: p.question,
			options: p.options,
			createdBy: p.createdBy,
			closesAt: p.closesAt?.toISOString() ?? null,
			open: p.open,
			// Was Kinder gewählt haben, sieht nur das Kind selbst (P18)
			...shieldKidVotes(p.votes, kidIds, member.id),
			tally: tally(p.options, p.votes)
		})),
		outings: outings.filter((o) => !isOver(o, today)),
		weekend: weekendOf(today),
		tip: tip ? { id: tip.outing.id, weather: tip.weather } : null
	};
};

export const actions: Actions = {
	poll: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			await createPoll(family, member, form);
			return { saved: 'Abstimmung gestartet.' };
		} catch (e) {
			return formFail(e, { question: raw(form, 'question'), options: raw(form, 'options') });
		}
	},
	vote: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		const result = await vote(family, raw(form, 'pollId'), member.id, Number(raw(form, 'choice')));
		if (result === 'closed') return fail(400, { error: 'Die Abstimmung ist schon vorbei.' });
		if (result !== 'ok') return fail(400, { error: 'Abstimmung nicht gefunden.' });
		return { saved: 'Abgestimmt.' };
	},
	closePoll: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			await closePoll(family, raw(form, 'pollId'), member);
			return { saved: 'Abstimmung beendet.' };
		} catch (e) {
			return formFail(e);
		}
	},
	deletePoll: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			await deletePoll(family, raw(form, 'pollId'), member);
			return { saved: 'Gelöscht.' };
		} catch (e) {
			return formFail(e);
		}
	},
	outing: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			await addOuting(family.id, member, form);
			return { saved: 'Idee gespeichert.' };
		} catch (e) {
			return formFail(e);
		}
	},
	fan: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		await toggleFan(family.id, raw(form, 'id'), member.id);
		return {};
	},
	plan: async (event) => {
		const { family } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			await planOuting(family, raw(form, 'id'), raw(form, 'date'));
			return { saved: 'Im Kalender eingetragen.' };
		} catch (e) {
			return formFail(e);
		}
	},
	done: async (event) => {
		const { family } = requireFamilyMember(event);
		const form = await event.request.formData();
		await outingDone(family.id, raw(form, 'id'), todayFor(family));
		return { saved: 'Schön! Als gemacht vermerkt.' };
	},
	removeOuting: async (event) => {
		const { family } = requireFamilyMember(event);
		const form = await event.request.formData();
		await removeOuting(family.id, raw(form, 'id'));
		return { saved: 'Gelöscht.' };
	}
};
