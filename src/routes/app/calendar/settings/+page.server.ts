import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import { filterPreview, listCalendars } from '#lib/server/calendar.js';
import { createFilter, deleteFilter, listOwnFilters } from '#lib/server/calendar-filters.js';
import { listFamilyMembers } from '#lib/server/families.js';
import {
	disconnectAccount,
	listAccounts,
	syncNow,
	updateCalendarSettings
} from '#lib/server/google-accounts.js';
import { authorizationUrl } from '#lib/server/google/oauth.js';
import { getGoogleConfig } from '#lib/server/google/config.js';
import { generateToken } from '#lib/server/crypto.js';
import { publicMember } from '#lib/server/public.js';
import { formFail, raw } from '#lib/server/validation.js';
import { COLORS, isValidColor } from '#lib/profile.js';
import { liveKey } from '#lib/live-topics.js';
import { db } from '#lib/server/db/index.js';
import { families } from '#lib/server/db/schema.js';
import { publish } from '#lib/server/events.js';
import { eq } from 'drizzle-orm';
import { OAUTH_COOKIE, callbackUrl } from '../google/oauth-cookie.js';

export const load: PageServerLoad = async (event) => {
	const { family, user, member } = requireFamilyMember(event);
	event.depends(liveKey('calendar'), liveKey('members'));
	const [calendars, accounts, familyMembers, google, ownFilters] = await Promise.all([
		listCalendars(family.id),
		listAccounts(family.id),
		listFamilyMembers(family.id),
		getGoogleConfig(),
		listOwnFilters(family.id, member.id)
	]);
	const preview = await filterPreview(
		family.id,
		ownFilters.map((f) => ({ ...f, memberId: member.id }))
	);
	return {
		filters: ownFilters.map((f, i) => ({ ...f, ...preview[i] })),
		googleConfigured: google !== null,
		googlePublished: google?.published ?? false,
		syncMinutes: google?.syncMinutes ?? null,
		isServerAdmin: user.isServerAdmin,
		mapsEnabled: family.mapsEnabled,
		// Abos haben ihre eigene Seite (/app/calendar/abos)
		calendars: calendars.filter((c) => !c.isFeed),
		accounts,
		members: familyMembers.map(publicMember),
		colors: COLORS,
		connected: event.url.searchParams.get('connected'),
		oauthError: event.url.searchParams.get('error')
	};
};

export const actions: Actions = {
	/** Orte von Terminen auf der Karte zeigen (Eltern) */
	maps: async (event) => {
		const { family } = requireParent(event);
		const on = raw(await event.request.formData(), 'maps') === 'on';
		await db.update(families).set({ mapsEnabled: on }).where(eq(families.id, family.id));
		publish(family.id, 'calendar');
		return { mapsSaved: on ? 'Karte ist an.' : 'Karte ist aus.' };
	},

	connect: async (event) => {
		const { family } = requireParent(event);
		const config = await getGoogleConfig();
		if (!config) return { error: 'Google ist auf diesem Server nicht eingerichtet.' };
		// „Neu verbinden“: dasselbe Google-Konto bei Google vorschlagen
		const accountId = raw(await event.request.formData(), 'accountId');
		const loginHint = accountId
			? (await listAccounts(family.id)).find((a) => a.id === accountId)?.email
			: undefined;
		const state = generateToken();
		const verifier = generateToken() + generateToken();
		event.cookies.set(OAUTH_COOKIE, `${state}.${verifier}`, {
			path: '/app/calendar/google',
			httpOnly: true,
			sameSite: 'lax',
			secure: event.url.protocol === 'https:',
			maxAge: 600
		});
		const target = authorizationUrl(config, {
			state,
			verifier,
			redirectUri: callbackUrl(event.url),
			loginHint
		});
		// Nur genau zum Google-Anmeldeserver weiterleiten
		redirect(303, target, { external: [new URL(target).origin] });
	},

	sync: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await syncNow(family.id, raw(form, 'accountId'));
			return { synced: true };
		} catch (e) {
			return formFail(e);
		}
	},

	disconnect: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await disconnectAccount(family.id, raw(form, 'accountId'));
			return { disconnected: true };
		} catch (e) {
			return formFail(e);
		}
	},

	addFilter: async (event) => {
		const { family, member } = requireParent(event);
		const form = await event.request.formData();
		try {
			await createFilter(family.id, member.id, {
				pattern: raw(form, 'pattern'),
				scope: raw(form, 'scope')
			});
			return { filterAdded: true };
		} catch (e) {
			return formFail(e);
		}
	},

	deleteFilter: async (event) => {
		const { family, member } = requireParent(event);
		const form = await event.request.formData();
		try {
			await deleteFilter(family.id, member.id, raw(form, 'filterId'));
			return { filterDeleted: true };
		} catch (e) {
			return formFail(e);
		}
	},

	updateCalendar: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const memberIds = (await listFamilyMembers(family.id)).map((m) => m.id);
			const memberId = raw(form, 'memberId');
			const color = raw(form, 'color');
			const calendarId = raw(form, 'calendarId');
			await updateCalendarSettings(family.id, calendarId, {
				syncEnabled: raw(form, 'syncEnabled') === 'on',
				memberId: memberIds.includes(memberId) ? memberId : null,
				isDefault: raw(form, 'isDefault') === 'on',
				color: isValidColor(color) ? color : null
			});
			return { saved: calendarId };
		} catch (e) {
			return formFail(e);
		}
	}
};
