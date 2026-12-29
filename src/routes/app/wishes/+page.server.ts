import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { publicMember } from '#lib/server/public.js';
import { todayFor } from '#lib/server/today.js';
import { FormError, formFail, raw } from '#lib/server/validation.js';
import {
	addGiftIdea,
	addWish,
	listGiftIdeas,
	listWishes,
	removeGiftIdea,
	removeWish,
	reserveWish,
	toggleFavorite,
	toggleGiftIdea
} from '#lib/server/together.js';
import { liveKey } from '#lib/live-topics.js';
import { giftIdeasFor, wishForViewer } from '#lib/together.js';
import { nextOccurrence } from '#lib/special-days.js';
import { dayNumber } from '#lib/chores/schedule.js';
import {
	addGreeting,
	markReceived,
	removeGreeting,
	thanksChore,
	toggleThanked,
	upcomingGreetings
} from '#lib/server/birthday.js';
import { thanksList } from '#lib/birthday.js';
import { localDate } from '#lib/time.js';

const daysUntil = (day: string | null, today: string) =>
	day ? dayNumber(day) - dayNumber(today) : null;

export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('together'), liveKey('members'));
	const today = todayFor(family);
	const [people, wishes, ideas] = await Promise.all([
		listFamilyMembers(family.id),
		listWishes(family.id),
		listGiftIdeas(family.id)
	]);
	// Glückwünsche zum nächsten Geburtstag – nie für die Person selbst (Überraschung)
	const greetings = Object.fromEntries(
		await Promise.all(
			people
				.filter((p) => p.id !== member.id && p.birthday)
				.map(async (p) => [p.id, await upcomingGreetings(family.id, p, today)] as const)
		)
	);
	const thanks = Object.fromEntries(
		people.map((p) => [p.id, thanksList(wishes.filter((w) => w.memberId === p.id))] as const)
	);
	return {
		greetings,
		thanks,
		people: people.map((p) => ({
			...publicMember(p),
			/** Tage bis zum nächsten Geburtstag */
			birthdayIn: p.birthday
				? daysUntil(nextOccurrence({ date: p.birthday, kind: 'birthday' }, today), today)
				: null
		})),
		wishes: wishes.map((w) => {
			const v = wishForViewer(w, member);
			return {
				id: v.id,
				memberId: v.memberId,
				title: v.title,
				url: v.url,
				note: v.note,
				favorite: v.favorite,
				reserved: v.reserved,
				reservedBy: v.reservedBy,
				reservedName: v.reservedName,
				mine: v.mine,
				receivedOn: w.receivedAt ? localDate(w.receivedAt, family.timezone) : null,
				receivedFrom: w.receivedFrom,
				thanked: !!w.thankedAt
			};
		}),
		ideas: giftIdeasFor(ideas, member).map(
			({ id, forMemberId, byMemberId, title, note, done }) => ({
				id,
				forMemberId,
				byMemberId,
				title,
				note,
				done
			})
		)
	};
};

export const actions: Actions = {
	wish: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			await addWish(family.id, member, form);
			return { saved: 'Wunsch notiert.' };
		} catch (e) {
			return formFail(e);
		}
	},
	removeWish: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			await removeWish(family.id, raw(form, 'id'), member);
			return { saved: 'Gelöscht.' };
		} catch (e) {
			return formFail(e);
		}
	},
	favorite: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		await toggleFavorite(family.id, raw(form, 'id'), member);
		return {};
	},
	reserve: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			const now = await reserveWish(family.id, raw(form, 'id'), member);
			return { saved: now ? 'Du besorgst das – bleibt geheim.' : 'Freigegeben.' };
		} catch (e) {
			return formFail(e);
		}
	},
	received: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			const now = await markReceived(family.id, raw(form, 'id'), member, raw(form, 'from'));
			return { saved: now ? 'Als bekommen markiert. 🎁' : 'Wieder offen.' };
		} catch (e) {
			return formFail(e);
		}
	},
	thanked: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			await toggleThanked(family.id, raw(form, 'id'), member);
			return {};
		} catch (e) {
			return formFail(e);
		}
	},
	thanksChore: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			const title = await thanksChore(family.id, raw(form, 'memberId'), member, todayFor(family));
			return { saved: `Aufgabe angelegt: ${title}` };
		} catch (e) {
			return formFail(e);
		}
	},
	greet: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			const people = await listFamilyMembers(family.id);
			const to = people.find((p) => p.id === raw(form, 'memberId'));
			if (!to || to.id === member.id) throw new FormError('Person nicht gefunden.');
			await addGreeting({
				family,
				member: to,
				fromName: member.displayName,
				fromMemberId: member.id,
				text: raw(form, 'text'),
				today: todayFor(family)
			});
			return {
				saved: `Glückwunsch gespeichert – ${to.displayName} sieht ihn am Geburtstag am Tablet.`
			};
		} catch (e) {
			return formFail(e);
		}
	},
	removeGreeting: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		await removeGreeting(family.id, raw(form, 'id'), member);
		return { saved: 'Gelöscht.' };
	},
	idea: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			await addGiftIdea(family.id, member, form);
			return { saved: 'Idee gespeichert – geheim.' };
		} catch (e) {
			return formFail(e);
		}
	},
	ideaDone: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		await toggleGiftIdea(family.id, raw(form, 'id'), member);
		return {};
	},
	removeIdea: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		await removeGiftIdea(family.id, raw(form, 'id'), member);
		return { saved: 'Gelöscht.' };
	}
};
