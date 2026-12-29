import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { sampleCounts } from '#lib/server/biometrics.js';
import { liveKey } from '#lib/live-topics.js';
import { formFail, raw } from '#lib/server/validation.js';
import { kidInbox, markKidMessagesRead, sendKidMessage } from '#lib/server/kids.js';
import {
	forgetMe,
	setAloneHome,
	setHardDay,
	setHidePoints,
	setRecognitionPaused
} from '#lib/server/child-self.js';
import { KUMMER, hardDayActive, trustedPeople } from '#lib/child-self.js';

/**
 * „Für mich“ (P18): was jede Person für sich selbst bestimmt – schwerer Tag, Erkennung am
 * Tablet, „Allein zu Hause“ und Punkte. Gilt immer nur für die angemeldete Person.
 */
export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('members'), liveKey('together'));
	const [people, counts] = await Promise.all([
		listFamilyMembers(family.id),
		sampleCounts(family.id)
	]);
	const mine = counts[member.id] ?? { face: 0, voice: 0 };
	const child = member.role === 'child';
	const inbox = child ? await kidInbox(family.id, member) : [];
	if (child) await markKidMessagesRead(family.id, member);
	const nameOf = (id: string) => people.find((p) => p.id === id)?.displayName ?? '';
	return {
		me: {
			name: member.displayName,
			child: member.role === 'child',
			hardDay: hardDayActive(member.hardDayUntil),
			paused: member.recognitionPaused,
			aloneHome: member.aloneHome,
			hidePoints: member.hidePoints,
			face: mine.face,
			voice: mine.voice
		},
		trusted: trustedPeople(people, member.id),
		/** Nachrichten von Kind zu Kind – nur Absender und Empfänger sehen sie */
		siblings: child
			? people
					.filter((p) => p.role === 'child' && p.id !== member.id)
					.map((p) => ({ id: p.id, name: p.displayName }))
			: [],
		messages: inbox.map((m) => ({
			id: m.id,
			mine: m.fromMemberId === member.id,
			other: nameOf(m.fromMemberId === member.id ? m.toMemberId : m.fromMemberId),
			text: m.text,
			unread: !m.readAt && m.toMemberId === member.id,
			at: m.createdAt.toISOString()
		})),
		kummer: KUMMER
	};
};

const on = (form: FormData) => raw(form, 'on') === '1';

export const actions: Actions = {
	hardDay: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		await setHardDay(family, member, on(form), raw(form, 'tell') === '1');
		return { saved: on(form) ? 'hardDay' : 'better' };
	},
	recognition: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const paused = on(await event.request.formData());
		await setRecognitionPaused(family, member, paused);
		return { saved: paused ? 'paused' : 'resumed' };
	},
	forget: async (event) => {
		const { family, member } = requireFamilyMember(event);
		await forgetMe(family, member);
		return { saved: 'forgotten' };
	},
	alone: async (event) => {
		const { family, member } = requireFamilyMember(event);
		await setAloneHome(family, member, on(await event.request.formData()));
		return { saved: 'alone' };
	},
	message: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			await sendKidMessage(family, member, form);
			return { saved: 'sent' };
		} catch (e) {
			return formFail(e, { text: String(raw(form, 'text')) });
		}
	},
	points: async (event) => {
		const { family, member } = requireFamilyMember(event);
		await setHidePoints(family, member, on(await event.request.formData()));
		return { saved: 'points' };
	}
};
