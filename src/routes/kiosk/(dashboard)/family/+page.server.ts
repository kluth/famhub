import { FACE_ONLY_TEXT, parentMayAct } from '#lib/roles.js';
import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getKioskMember, requireDevice } from '#lib/server/auth.js';
import { todayFor } from '#lib/server/today.js';
import { formFail, raw } from '#lib/server/validation.js';
import { OTHER_MEMBER, kioskActor } from '#lib/server/kiosk.js';
import {
	addWish,
	listGiftIdeas,
	listOutings,
	listPolls,
	listWishes,
	reserveWish,
	toggleFan,
	voiceForDevice,
	vote,
	weekendTip
} from '#lib/server/together.js';
import { liveKey } from '#lib/live-topics.js';
import { addAbsenceDays, endAbsence, listAbsences } from '#lib/server/escort.js';
import { isAbsenceReason } from '#lib/escort.js';
import { addDays } from '#lib/chores/schedule.js';

const PARENTS_ONLY = 'Das tragen Mama oder Papa ein.';
import { listFamilyMembers } from '#lib/server/families.js';
import { giftIdeasFor, isOver, shieldKidVotes, tally, wishForViewer } from '#lib/together.js';

export const load: PageServerLoad = async (event) => {
	const { family, device } = requireDevice(event);
	event.depends(liveKey('together'), liveKey('members'), liveKey('morning'));
	const today = todayFor(family);
	const [viewer, polls, outings, wishes, ideas, messages, away] = await Promise.all([
		getKioskMember(device),
		listPolls(family.id),
		listOutings(family.id),
		listWishes(family.id),
		listGiftIdeas(family.id),
		voiceForDevice(family.id),
		listAbsences(family.id, today, addDays(today, 60))
	]);
	const tip = await weekendTip(family, today, outings);
	const kidIds = (await listFamilyMembers(family.id))
		.filter((m) => m.role === 'child')
		.map((m) => m.id);
	return {
		today,
		/** Wer fällt ab heute aus (je Kind der nächste Eintrag) */
		absences: away.map(({ id, memberId, fromDay, toDay, reason }) => ({
			id,
			memberId,
			fromDay,
			toDay,
			reason
		})),
		polls: polls.map((p) => ({
			id: p.id,
			question: p.question,
			options: p.options,
			open: p.open,
			...shieldKidVotes(p.votes, kidIds, viewer?.id ?? null),
			tally: tally(p.options, p.votes)
		})),
		outings: outings
			.filter((o) => !isOver(o, today))
			.map(({ id, title, place, setting, startOn, endOn, fans }) => ({
				id,
				title,
				place,
				setting,
				startOn,
				endOn,
				fans
			})),
		tip: tip ? { id: tip.outing.id, weather: tip.weather } : null,
		/** Ohne Anmeldung: keine Reservierungen; angemeldet: wie in der App */
		// Bekommene Wünsche stehen nicht mehr auf dem Zettel (Verlauf: in der App)
		wishes: wishes
			.filter((w) => !w.receivedAt)
			.map((w) => {
				const v = wishForViewer(w, viewer ?? null);
				return {
					id: v.id,
					memberId: v.memberId,
					title: v.title,
					note: v.note,
					favorite: v.favorite,
					reserved: v.reserved,
					mine: v.mine
				};
			}),
		ideas: giftIdeasFor(ideas, viewer ?? null).map(({ id, forMemberId, title, done }) => ({
			id,
			forMemberId,
			title,
			done
		})),
		messages: messages.map((m) => ({
			...m,
			listenedAt: m.listenedAt?.toISOString() ?? null,
			createdAt: m.createdAt.toISOString()
		}))
	};
};

/** Wer handelt – null, wenn niemand oder inzwischen jemand anderes angemeldet ist */
async function actor(event: Parameters<Actions[string]>[0]) {
	const { device, family, member, mismatch } = await kioskActor(event);
	return {
		device,
		family,
		member,
		error: mismatch ? OTHER_MEMBER : 'Bitte erst antippen, wer du bist.'
	};
}

export const actions: Actions = {
	vote: async (event) => {
		const { family, member, error } = await actor(event);
		if (!member) return fail(401, { error });
		const form = await event.request.formData();
		const result = await vote(family, raw(form, 'pollId'), member.id, Number(raw(form, 'choice')));
		if (result === 'closed') return fail(400, { error: 'Die Abstimmung ist schon vorbei.' });
		if (result !== 'ok') return fail(400, { error: 'Abstimmung nicht gefunden.' });
		return { voted: true };
	},
	fan: async (event) => {
		const { family, member, error } = await actor(event);
		if (!member) return fail(401, { error });
		const form = await event.request.formData();
		await toggleFan(family.id, raw(form, 'id'), member.id);
		return {};
	},
	reserve: async (event) => {
		const { family, member, error } = await actor(event);
		if (!member) return fail(401, { error });
		const form = await event.request.formData();
		try {
			await reserveWish(family.id, raw(form, 'id'), member);
			return {};
		} catch (e) {
			return formFail(e);
		}
	},
	/** Fällt aus: Kind, Grund, bis zu wie vielen Tagen ab heute (nur Eltern) */
	absence: async (event) => {
		const { device, family, member, error } = await actor(event);
		if (!member) return fail(401, { error });
		if (member.role !== 'parent') return fail(403, { error: PARENTS_ONLY });
		if (!parentMayAct(member, device.activeMemberVia)) return fail(403, { error: FACE_ONLY_TEXT });
		const form = await event.request.formData();
		const reason = raw(form, 'reason');
		const to = Number(raw(form, 'to'));
		if (!isAbsenceReason(reason) || !Number.isInteger(to) || to < 0 || to > 13) {
			return fail(400, { error: 'Bitte Grund und Dauer wählen.' });
		}
		try {
			await addAbsenceDays(family, member, raw(form, 'memberId'), reason, 0, to);
			return { absent: true };
		} catch (e) {
			return formFail(e);
		}
	},
	/** Wieder da */
	present: async (event) => {
		const { device, family, member, error } = await actor(event);
		if (!member) return fail(401, { error });
		if (member.role !== 'parent') return fail(403, { error: PARENTS_ONLY });
		if (!parentMayAct(member, device.activeMemberVia)) return fail(403, { error: FACE_ONLY_TEXT });
		const form = await event.request.formData();
		await endAbsence(family, raw(form, 'memberId'));
		return { present: true };
	},
	wish: async (event) => {
		const { family, member, error } = await actor(event);
		if (!member) return fail(401, { error });
		const form = await event.request.formData();
		form.set('memberId', member.id);
		try {
			await addWish(family.id, member, form);
			return { wished: true };
		} catch (e) {
			return formFail(e);
		}
	}
};
