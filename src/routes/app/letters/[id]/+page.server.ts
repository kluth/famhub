import { error, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireParent } from '#lib/server/auth.js';
import { applyScan, deleteScan, getScan } from '#lib/server/letters.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { publicMember } from '#lib/server/public.js';
import { todayFor } from '#lib/server/today.js';
import { formFail } from '#lib/server/validation.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireParent(event);
	const scan = await getScan(family.id, event.params.id);
	if (!scan) error(404, 'Brief nicht gefunden.');
	const people = await listFamilyMembers(family.id);
	return {
		today: todayFor(family),
		people: people.map(publicMember),
		scan: {
			id: scan.id,
			title: scan.title,
			summary: scan.summary,
			proposals: scan.proposals,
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
			const { events, items, deadlines, specials, bills } = await applyScan(
				family,
				event.params.id,
				form
			);
			const parts = [
				events && `${events} ${events === 1 ? 'Termin' : 'Termine'}`,
				items && `${items} Mitbringsel`,
				deadlines && `${deadlines} ${deadlines === 1 ? 'Frist' : 'Fristen'}`,
				specials && `${specials} ${specials === 1 ? 'Sondertag' : 'Sondertage'}`,
				bills && `${bills} ${bills === 1 ? 'Rechnung' : 'Rechnungen'} (Haushaltsbuch)`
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
