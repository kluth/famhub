import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireDevice } from '#lib/server/auth.js';
import { kioskActor, requireKioskMember } from '#lib/server/kiosk.js';
import { quietState, sendQuietPing, stopQuiet } from '#lib/server/quiet.js';
import { formFail, raw } from '#lib/server/validation.js';
import { liveKey } from '#lib/live-topics.js';
import { QUIET_PINGS, isQuietPing } from '#lib/quiet.js';

/** Leise-Modus am Tablet (P14): wer telefoniert, bis wann – und stille Nachrichten statt Rufen */
export const load: PageServerLoad = async (event) => {
	const { family } = requireDevice(event);
	event.depends(liveKey('family'));
	return {
		quiet: await quietState(family),
		pings: Object.entries(QUIET_PINGS).map(([key, p]) => ({ key, icon: p.icon, label: p.label }))
	};
};

export const actions: Actions = {
	ping: async (event) => {
		const form = await event.request.formData();
		const kind = raw(form, 'kind');
		if (!isQuietPing(kind)) return fail(400, { error: 'Unbekannte Nachricht.' });
		const { device, family, member } = await kioskActor(event);
		const sent = await sendQuietPing(family, device.id, member, kind);
		if (sent === null) {
			return fail(429, { error: 'Gerade ist schon eine Nachricht unterwegs – kurz warten.' });
		}
		if (!sent) {
			return fail(409, {
				error: 'Niemand hat Benachrichtigungen auf dem Handy an. Bitte leise hingehen.'
			});
		}
		return { pinged: kind };
	},
	stop: async (event) => {
		try {
			const { family, member } = await requireKioskMember(event);
			if (member.role === 'child') {
				return fail(403, { error: 'Den Leise-Modus beenden Mama oder Papa.' });
			}
			await stopQuiet(family.id);
			return { stopped: true };
		} catch (e) {
			return formFail(e);
		}
	}
};
