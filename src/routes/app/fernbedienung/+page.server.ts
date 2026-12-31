import { fail } from '@sveltejs/kit';
import { and, desc, eq, gt, isNull, or } from 'drizzle-orm';
import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import { db } from '#lib/server/db/index.js';
import { devices } from '#lib/server/db/schema.js';
import { liveKey } from '#lib/live-topics.js';
import { normalizeProfile } from '#lib/device-profile.js';
import { parseRemote } from '#lib/tv.js';
import { sendRemote } from '#lib/server/remote.js';
import { raw } from '#lib/server/validation.js';

async function familyDevices(familyId: string) {
	const rows = await db
		.select({ id: devices.id, name: devices.name, profile: devices.profile })
		.from(devices)
		.where(
			and(
				eq(devices.familyId, familyId),
				isNull(devices.revokedAt),
				or(isNull(devices.expiresAt), gt(devices.expiresAt, new Date()))
			)
		)
		.orderBy(desc(devices.createdAt));
	return rows.map((d) => ({ id: d.id, name: d.name, kind: normalizeProfile(d.profile).kind }));
}

export const load: PageServerLoad = async (event) => {
	const { family } = requireFamilyMember(event);
	event.depends(liveKey('devices'));
	const list = await familyDevices(family.id);
	const wanted = event.url.searchParams.get('d');
	// Ohne Wahl: der Fernseher zuerst, sonst das neueste Gerät
	const chosen =
		list.find((d) => d.id === wanted) ?? list.find((d) => d.kind === 'tv') ?? list[0] ?? null;
	return { devices: list, chosen: chosen?.id ?? null };
};

export const actions: Actions = {
	send: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		const list = await familyDevices(family.id);
		const device = list.find((d) => d.id === raw(form, 'deviceId'));
		if (!device) return fail(404, { error: 'Dieses Gerät ist nicht (mehr) gekoppelt.' });
		const cmd = parseRemote(raw(form, 'cmd'), raw(form, 'text'));
		if (!cmd) return fail(400, { error: 'Was soll der Fernseher tun?' });
		const ok = sendRemote(family.id, device.id, cmd, {
			id: member.id,
			name: member.displayName
		});
		if (!ok) return fail(429, { error: 'Zu schnell hintereinander – kurz warten.' });
		return {
			sent: cmd.kind === 'say' ? `An „${device.name}“: „${cmd.text}“` : null,
			deviceId: device.id
		};
	}
};
