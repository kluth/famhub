import type { Actions, PageServerLoad } from './$types';
import { requireParent } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { createLink, listLinks, sitterLog, stopLink } from '#lib/server/handover.js';
import { todayFor } from '#lib/server/today.js';
import { formFail, raw } from '#lib/server/validation.js';

/** Übergabe-Briefing und Haussitter (P16): Links ohne Konto mit Zeitfenster */
export const load: PageServerLoad = async (event) => {
	const { family } = requireParent(event);
	const [people, links, log] = await Promise.all([
		listFamilyMembers(family.id),
		listLinks(family.id),
		sitterLog(family.id)
	]);
	return {
		today: todayFor(family),
		children: people
			.filter((p) => p.role === 'child')
			.map((p) => ({ id: p.id, displayName: p.displayName })),
		links: links.map((l) => ({ ...l, expiresAt: l.expiresAt.toISOString() })),
		log: log
			.filter((c) => links.some((l) => l.id === c.linkId))
			.map((c) => ({
				id: c.id,
				linkId: c.linkId,
				day: c.day,
				task: c.task,
				photo: !!c.photo
			}))
	};
};

export const actions: Actions = {
	handover: async (event) => {
		const { family, member } = requireParent(event);
		const form = await event.request.formData();
		try {
			const token = await createLink(family, member, 'handover', form);
			return { saved: 'Link erstellt.', link: `/uebergabe/${token}` };
		} catch (e) {
			return formFail(e);
		}
	},
	sitter: async (event) => {
		const { family, member } = requireParent(event);
		const form = await event.request.formData();
		try {
			const token = await createLink(family, member, 'sitter', form);
			return { saved: 'Link erstellt.', link: `/haus/${token}` };
		} catch (e) {
			return formFail(e);
		}
	},
	stop: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await stopLink(family.id, raw(form, 'id'));
		return { saved: 'Link beendet.' };
	}
};
