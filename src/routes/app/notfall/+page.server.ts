import type { Actions, PageServerLoad } from './$types';
import { requireParent } from '#lib/server/auth.js';
import {
	cancelEmergency,
	createEmergency,
	listEmergencies,
	whenLabel
} from '#lib/server/emergency.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { listContacts } from '#lib/server/health.js';
import { todayFor } from '#lib/server/today.js';
import { formFail, raw } from '#lib/server/validation.js';
import { liveKey } from '#lib/live-topics.js';

/** Notfall-Betreuung (P16) */
export const load: PageServerLoad = async (event) => {
	const { family } = requireParent(event);
	event.depends(liveKey('family'), liveKey('health'));
	const today = todayFor(family);
	const [people, contacts, requests] = await Promise.all([
		listFamilyMembers(family.id),
		listContacts(family.id),
		listEmergencies(family.id)
	]);
	const nameOf = (id: string) => people.find((p) => p.id === id)?.displayName ?? '?';
	return {
		today,
		familyName: family.name,
		children: people
			.filter((p) => p.role === 'child')
			.map((p) => ({ id: p.id, displayName: p.displayName })),
		contacts: contacts
			.filter((c) => c.kind !== 'doctor')
			.map((c) => ({ id: c.id, name: c.name, phone: c.phone })),
		requests: requests.map((r) => ({
			id: r.id,
			when: whenLabel(r.day, today),
			fromTime: r.fromTime,
			toTime: r.toTime,
			message: r.message,
			children: r.childIds.map(nameOf),
			takenBy: r.recipients.find((x) => x.id === r.takenBy)?.name ?? null,
			recipients: r.recipients.map((x) => ({
				id: x.id,
				name: x.name,
				phone: x.phone,
				token: x.token,
				answer: x.answer
			}))
		}))
	};
};

export const actions: Actions = {
	ask: async (event) => {
		const { family, member } = requireParent(event);
		const form = await event.request.formData();
		try {
			await createEmergency(family, member, form);
			return { saved: 'Anfrage erstellt – jetzt die Links verschicken.' };
		} catch (e) {
			return formFail(e);
		}
	},
	cancel: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await cancelEmergency(family.id, raw(form, 'id'));
		return { saved: 'Anfrage zurückgezogen.' };
	}
};
