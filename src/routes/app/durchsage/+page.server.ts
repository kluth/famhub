import type { Actions, PageServerLoad } from './$types';
import { and, eq, isNull } from 'drizzle-orm';
import { requireFamilyMember } from '#lib/server/auth.js';
import { db } from '#lib/server/db/index.js';
import { devices } from '#lib/server/db/schema.js';
import { announce } from '#lib/server/announce.js';
import { setCandles } from '#lib/server/candles.js';
import { FormError, formFail, raw } from '#lib/server/validation.js';
import { liveKey } from '#lib/live-topics.js';
import { localTime } from '#lib/time.js';
import { ANNOUNCE_PRESETS } from '#lib/candles.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireFamilyMember(event);
	event.depends(liveKey('presence'));
	const tablets = await db
		.select({ id: devices.id, name: devices.name })
		.from(devices)
		.where(and(eq(devices.familyId, family.id), isNull(devices.revokedAt)));
	return {
		tablets,
		presets: ANNOUNCE_PRESETS,
		candlesSince: family.candlesSince ? localTime(family.candlesSince, family.timezone) : null
	};
};

export const actions: Actions = {
	send: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		const deviceId = raw(form, 'deviceId') || null;
		try {
			if (deviceId) {
				const [d] = await db
					.select({ id: devices.id })
					.from(devices)
					.where(and(eq(devices.id, deviceId), eq(devices.familyId, family.id)));
				if (!d) throw new FormError('Unbekanntes Tablet.');
			}
			const a = announce(family.id, {
				text: raw(form, 'text'),
				from: member.displayName,
				fromId: member.id,
				deviceId,
				gong: raw(form, 'gong') === 'on'
			});
			return { sent: a.text ? `Durchgesagt: „${a.text}“` : 'Gong ist raus.' };
		} catch (e) {
			return formFail(e, { text: raw(form, 'text') });
		}
	},
	candlesOn: async (event) => {
		const { family } = requireFamilyMember(event);
		await setCandles(family.id, true);
		return { sent: 'Kerzen-Wächter ist an.' };
	},
	candlesOff: async (event) => {
		const { family } = requireFamilyMember(event);
		await setCandles(family.id, false);
		return { sent: 'Kerzen-Wächter ist aus.' };
	}
};
