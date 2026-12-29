import { error, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireParent } from '#lib/server/auth.js';
import { applyScan, deleteScan, getScan, withConflicts } from '#lib/server/letters.js';
import { listLists } from '#lib/server/shopping.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { publicMember } from '#lib/server/public.js';
import { todayFor } from '#lib/server/today.js';
import { formFail } from '#lib/server/validation.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireParent(event);
	const scan = await getScan(family.id, event.params.id);
	if (!scan) error(404, 'Brief nicht gefunden.');
	const [people, lists, proposals] = await Promise.all([
		listFamilyMembers(family.id),
		listLists(family.id),
		scan.status === 'done' ? scan.proposals : withConflicts(family, scan.proposals)
	]);
	return {
		today: todayFor(family),
		people: people.map(publicMember),
		lists: lists.map((l) => ({ id: l.id, name: l.name, icon: l.icon })),
		scan: {
			id: scan.id,
			title: scan.title,
			summary: scan.summary,
			proposals,
			sensitive: scan.sensitive,
			source: scan.source,
			done: scan.status === 'done',
			createdAt: scan.createdAt.toISOString()
		}
	};
};

export const actions: Actions = {
	apply: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const { events, items, deadlines, specials, bills, buys } = await applyScan(
				family,
				event.params.id,
				form
			);
			const parts = [
				events && `${events} ${events === 1 ? 'Termin' : 'Termine'}`,
				items && `${items} Mitbringsel`,
				deadlines && `${deadlines} ${deadlines === 1 ? 'Frist' : 'Fristen'}`,
				specials && `${specials} ${specials === 1 ? 'Sondertag' : 'Sondertage'}`,
				bills && `${bills} ${bills === 1 ? 'Rechnung' : 'Rechnungen'} (Haushaltsbuch)`,
				buys && `${buys} auf die Einkaufsliste`
			].filter(Boolean);
			return { saved: `Übernommen: ${parts.join(', ')}.` };
		} catch (e) {
			return formFail(e);
		}
	},
	remove: async (event) => {
		const { family } = requireParent(event);
		await deleteScan(family.id, event.params.id);
		redirect(303, '/app/letters');
	}
};
