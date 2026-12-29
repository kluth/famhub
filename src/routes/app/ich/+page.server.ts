import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { sampleCounts } from '#lib/server/biometrics.js';
import { liveKey } from '#lib/live-topics.js';
import { formFail, raw } from '#lib/server/validation.js';
import { kidInbox, markKidMessagesRead, sendKidMessage } from '#lib/server/kids.js';
import {
	forgetMe,
	setA11y,
	setAloneHome,
	setHardDay,
	setHidePoints,
	setRecognitionPaused
} from '#lib/server/child-self.js';
import { KUMMER, hardDayActive, trustedPeople } from '#lib/child-self.js';
import { quietState, startQuiet, stopQuiet } from '#lib/server/quiet.js';
import { quietEnd } from '#lib/quiet.js';
import { fail } from '@sveltejs/kit';
import { endOtherSessions, endOwnSession, listOwnSessions } from '#lib/server/sessions.js';
import { localDate, localTime } from '#lib/time.js';
import { parseA11y } from '#lib/a11y.js';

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
		kummer: KUMMER,
		/** Leise-/Call-Modus (P14), nur für Erwachsene */
		quiet: child ? null : await quietState(family),
		a11y: {
			textScale: member.textScale,
			slowSpeech: member.slowSpeech,
			loudSpeech: member.loudSpeech
		},
		/** Wo bin ich angemeldet? (P14, „Handy verloren“) */
		sessions: (await listOwnSessions(member.userId ?? '', event.locals.session?.id ?? null)).map(
			(s) => ({
				id: s.id,
				label: s.label || 'Unbekanntes Gerät',
				since: stamp(s.createdAt, family.timezone),
				seen: s.lastSeenAt ? stamp(s.lastSeenAt, family.timezone) : null,
				current: s.current
			})
		)
	};
};

const on = (form: FormData) => raw(form, 'on') === '1';

function stamp(d: Date, tz: string) {
	const [, m, day] = localDate(d, tz).split('-');
	return `${Number(day)}.${Number(m)}., ${localTime(d, tz)}`;
}

export const actions: Actions = {
	a11y: async (event) => {
		const { family, member } = requireFamilyMember(event);
		await setA11y(family, member, parseA11y(await event.request.formData()));
		return { saved: 'a11y' };
	},
	endSession: async (event) => {
		const { member } = requireFamilyMember(event);
		const current = event.locals.session?.id ?? '';
		const form = await event.request.formData();
		if (!member.userId) return fail(400, { error: 'Kein Konto.' });
		if (raw(form, 'all') === '1') {
			const n = await endOtherSessions(member.userId, current);
			return { saved: 'endedAll', count: n };
		}
		const n = await endOwnSession(member.userId, raw(form, 'id'), current);
		if (!n) return fail(404, { error: 'Diese Anmeldung gibt es nicht mehr.' });
		return { saved: 'ended' };
	},
	quiet: async (event) => {
		const { family, member } = requireFamilyMember(event);
		if (member.role === 'child')
			return fail(403, { error: 'Den Leise-Modus schalten Erwachsene ein.' });
		const form = await event.request.formData();
		if (raw(form, 'off') === '1') {
			await stopQuiet(family.id);
			return { saved: 'loud' };
		}
		const minutes = Number(raw(form, 'minutes'));
		const until = quietEnd(new Date(), family.timezone, {
			time: raw(form, 'until') || null,
			amount: raw(form, 'minutes') ? minutes : null
		});
		if (!until) {
			return fail(400, {
				error: 'Bitte eine Uhrzeit heute (höchstens 8 Stunden ab jetzt) oder eine Dauer wählen.'
			});
		}
		await startQuiet(family.id, member.id, until);
		return { saved: 'quiet' };
	},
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
