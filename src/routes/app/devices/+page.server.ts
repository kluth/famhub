import { fail } from '@sveltejs/kit';
import { and, desc, eq, isNull } from 'drizzle-orm';
import type { Actions, PageServerLoad } from './$types';
import { db } from '#lib/server/db/index.js';
import { devices, families } from '#lib/server/db/schema.js';
import { parseLocalUrl } from '#lib/local-url.js';
import { forgetLocalOrigins } from '#lib/server/local-url.js';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import { approvePairing } from '#lib/server/pairing.js';
import { pairingLimiter } from '#lib/server/rate-limit.js';
import { FormError, formFail, str, raw } from '#lib/server/validation.js';
import { publish } from '#lib/server/events.js';
import { liveKey } from '#lib/live-topics.js';
import { deviceOverview } from '#lib/server/device-health.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { normalizeProfile, profileFromForm } from '#lib/device-profile.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireFamilyMember(event);
	event.depends(liveKey('devices'));
	const rows = await db
		.select({
			id: devices.id,
			name: devices.name,
			createdAt: devices.createdAt,
			lastSeenAt: devices.lastSeenAt,
			profile: devices.profile
		})
		.from(devices)
		.where(and(eq(devices.familyId, family.id), isNull(devices.revokedAt)))
		.orderBy(desc(devices.createdAt));
	const health = await deviceOverview(family.id, family.timezone);
	const people = await listFamilyMembers(family.id);
	return {
		localUrl: family.localUrl ?? '',
		members: people.map((m) => ({ id: m.id, name: m.displayName })),
		devices: rows.map((d) => {
			const h = health.find((x) => x.id === d.id);
			return {
				...d,
				profile: normalizeProfile(d.profile),
				battery: h?.battery ?? null,
				checks: h?.checks ?? {},
				statusAt: h?.statusAt ?? null,
				warnings: h?.warnings ?? []
			};
		})
	};
};

export const actions: Actions = {
	pair: async (event) => {
		const { family, user } = requireParent(event);
		const form = await event.request.formData();
		try {
			if (!pairingLimiter.consume(`pair:${user.id}`)) {
				throw new FormError('Zu viele Versuche. Bitte in einigen Minuten erneut versuchen.');
			}
			const code = str(form, 'code', { label: 'Code', max: 12 });
			const replaces = raw(form, 'replaces');
			const [old] = replaces
				? await db
						.select({ id: devices.id, name: devices.name })
						.from(devices)
						.where(
							and(
								eq(devices.id, replaces),
								eq(devices.familyId, family.id),
								isNull(devices.revokedAt)
							)
						)
				: [];
			if (replaces && !old) throw new FormError('Das zu ersetzende Tablet gibt es nicht mehr.');
			const deviceName =
				str(form, 'name', { label: 'Gerätename', max: 40, optional: true }) ||
				old?.name ||
				'Tablet';
			const ok = await approvePairing({
				code,
				familyId: family.id,
				userId: user.id,
				deviceName,
				replacesDeviceId: old?.id ?? null
			});
			if (!ok)
				throw new FormError('Code unbekannt oder abgelaufen. Bitte den Code am Tablet prüfen.');
			publish(family.id, 'devices');
			return { paired: deviceName };
		} catch (e) {
			return formFail(e, { code: raw(form, 'code'), name: raw(form, 'name') });
		}
	},

	localUrl: async (event) => {
		const { family } = requireParent(event);
		const input = raw(await event.request.formData(), 'localUrl');
		const localUrl = input.trim() ? parseLocalUrl(input) : null;
		if (input.trim() && !localUrl)
			return fail(400, {
				error:
					'Bitte eine Adresse im Heimnetz angeben, z. B. http://192.168.1.10:3000 oder http://famhub.local.',
				localUrlInput: input
			});
		await db.update(families).set({ localUrl }).where(eq(families.id, family.id));
		forgetLocalOrigins();
		publish(family.id, 'devices');
		return { localUrlSaved: localUrl ? 'Gespeichert.' : 'Ausweichadresse entfernt.' };
	},

	profile: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		const people = await listFamilyMembers(family.id);
		const profile = profileFromForm(
			form,
			people.map((m) => m.id)
		);
		const updated = await db
			.update(devices)
			.set({ profile })
			.where(
				and(
					eq(devices.id, raw(form, 'id')),
					eq(devices.familyId, family.id),
					isNull(devices.revokedAt)
				)
			)
			.returning({ id: devices.id });
		if (!updated.length) return fail(404, { error: 'Gerät nicht gefunden.' });
		publish(family.id, 'devices');
		return { profileSaved: true };
	},

	revoke: async (event) => {
		const { family } = requireParent(event);
		const id = raw(await event.request.formData(), 'id');
		const updated = await db
			.update(devices)
			.set({ revokedAt: new Date(), activeMemberId: null, activeMemberExpiresAt: null })
			.where(and(eq(devices.id, id), eq(devices.familyId, family.id)))
			.returning({ id: devices.id });
		if (!updated.length) return fail(404, { error: 'Gerät nicht gefunden.' });
		publish(family.id, 'devices');
		return { revoked: true };
	}
};
