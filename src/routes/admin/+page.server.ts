import { fail, redirect } from '@sveltejs/kit';
import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import type { Actions, PageServerLoad } from './$types';
import { db } from '#lib/server/db/index.js';
import { devices, families, invites, members } from '#lib/server/db/schema.js';
import { requireServerAdmin } from '#lib/server/auth.js';
import { createInvite } from '#lib/server/families.js';
import { FormError, formFail, str, raw } from '#lib/server/validation.js';
import { publish } from '#lib/server/events.js';
import {
	googleOverview,
	removeCredentials,
	saveCredentials,
	saveOptions
} from '#lib/server/google/admin.js';
import { callbackUrl } from '../app/calendar/google/oauth-cookie.js';
import { adminCandidates, opsState, setServerAdmin } from '#lib/server/ops.js';
import { currentVersion, lastUpdate, listBackups, newestDailyBackup } from '#lib/server/update.js';
import { opsLevel } from '#lib/ops.js';
import { getSetting } from '#lib/server/settings.js';
import { saveMapConfig } from '#lib/server/maps.js';
import { DEFAULT_ATTRIBUTION, DEFAULT_GEOCODER, DEFAULT_TILES } from '#lib/maps.js';

export const load: PageServerLoad = async (event) => {
	requireServerAdmin(event);

	const familyRows = await db
		.select({
			id: families.id,
			name: families.name,
			createdAt: families.createdAt,
			disabledAt: families.disabledAt,
			memberCount: sql<number>`(select count(*)::int from ${members} where ${members.familyId} = ${families.id})`,
			deviceCount: sql<number>`(select count(*)::int from ${devices} where ${devices.familyId} = ${families.id} and ${devices.revokedAt} is null)`
		})
		.from(families)
		.orderBy(desc(families.createdAt));

	const openInvites = await db
		.select({
			id: invites.id,
			label: invites.label,
			expiresAt: invites.expiresAt,
			createdAt: invites.createdAt
		})
		.from(invites)
		.where(
			and(eq(invites.kind, 'family'), isNull(invites.usedAt), gt(invites.expiresAt, new Date()))
		)
		.orderBy(desc(invites.createdAt));

	const ops = await opsState();
	const daily = await newestDailyBackup();
	return {
		families: familyRows,
		invites: openInvites,
		google: await googleOverview(callbackUrl(event.url)),
		ops: {
			level: opsLevel(ops),
			items: ops.map(({ key, level, title, detail }) => ({ key, level, title, detail })),
			version: currentVersion(),
			update: await lastUpdate(),
			backups: (await listBackups()).map((b) => ({ ...b, at: b.at.toISOString() })),
			daily: daily && daily !== 'none' ? { name: daily.name, at: daily.at.toISOString() } : daily
		},
		admins: await adminCandidates(),
		maps: {
			tiles: (await getSetting('maps.tiles')) ?? '',
			geocoder: (await getSetting('maps.geocoder')) ?? '',
			attribution: (await getSetting('maps.attribution')) ?? '',
			defaults: {
				tiles: DEFAULT_TILES,
				geocoder: DEFAULT_GEOCODER,
				attribution: DEFAULT_ATTRIBUTION
			}
		}
	};
};

/** Fehler im Google-Abschnitt dort anzeigen, nicht oben bei den Einladungen */
function googleFail(e: unknown) {
	if (e instanceof FormError) return fail(400, { googleError: e.message, field: e.field });
	throw e;
}

export const actions: Actions = {
	createInvite: async (event) => {
		const { user } = requireServerAdmin(event);
		const form = await event.request.formData();
		try {
			const label = str(form, 'label', { label: 'Notiz', max: 80, optional: true });
			const { token } = await createInvite({
				kind: 'family',
				familyId: null,
				createdByUserId: user.id,
				label
			});
			return { inviteUrl: `${event.url.origin}/invite/${token}` };
		} catch (e) {
			return formFail(e);
		}
	},

	revokeInvite: async (event) => {
		requireServerAdmin(event);
		const id = raw(await event.request.formData(), 'id');
		await db
			.delete(invites)
			.where(and(eq(invites.id, id), eq(invites.kind, 'family'), isNull(invites.usedAt)));
		return { revoked: true };
	},

	saveGoogle: async (event) => {
		requireServerAdmin(event);
		try {
			const result = await saveCredentials(await event.request.formData(), callbackUrl(event.url));
			return {
				googleSaved: true,
				googleWarnings: result.warnings,
				changedClient: result.changedClient
			};
		} catch (e) {
			return googleFail(e);
		}
	},

	saveGoogleOptions: async (event) => {
		requireServerAdmin(event);
		try {
			await saveOptions(await event.request.formData());
			return { googleOptionsSaved: true };
		} catch (e) {
			return googleFail(e);
		}
	},

	saveMaps: async (event) => {
		requireServerAdmin(event);
		try {
			await saveMapConfig(await event.request.formData());
		} catch (e) {
			if (e instanceof FormError) return fail(400, { mapsError: e.message });
			throw e;
		}
		return { mapsSaved: 'Kartendienste gespeichert.' };
	},

	removeGoogle: async (event) => {
		requireServerAdmin(event);
		await removeCredentials();
		return { googleRemoved: true };
	},

	setAdmin: async (event) => {
		const { user } = requireServerAdmin(event);
		const form = await event.request.formData();
		const id = raw(form, 'id');
		const admin = raw(form, 'admin') === 'true';
		const candidates = await adminCandidates();
		const target = candidates.find((c) => c.id === id);
		if (!target) return fail(404, { adminError: 'Konto nicht gefunden.' });
		if (!(await setServerAdmin(id, admin))) {
			return fail(400, { adminError: 'Der letzte Admin bleibt Admin.' });
		}
		// Eigene Rechte abgegeben: diese Seite ist ab jetzt zu
		if (!admin && id === user.id) redirect(303, '/app');
		return {
			adminSaved: admin
				? `${target.displayName} ist jetzt Server-Admin.`
				: `${target.displayName} ist kein Server-Admin mehr.`
		};
	},

	toggleFamily: async (event) => {
		requireServerAdmin(event);
		const id = raw(await event.request.formData(), 'id');
		const [family] = await db.select().from(families).where(eq(families.id, id));
		if (!family) return fail(404, { error: 'Familie nicht gefunden.' });
		await db
			.update(families)
			.set({ disabledAt: family.disabledAt ? null : new Date() })
			.where(eq(families.id, id));
		publish(id, 'devices');
		publish(id, 'family');
		return { toggled: true };
	}
};
