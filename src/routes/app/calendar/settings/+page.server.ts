import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import { listCalendars } from '#lib/server/calendar.js';
import { listFamilyMembers } from '#lib/server/families.js';
import {
	disconnectAccount,
	listAccounts,
	syncNow,
	updateCalendarSettings
} from '#lib/server/google-accounts.js';
import { authorizationUrl, googleConfigured } from '#lib/server/google/oauth.js';
import { generateToken } from '#lib/server/crypto.js';
import { publicMember } from '#lib/server/public.js';
import { formFail, raw } from '#lib/server/validation.js';
import { COLORS, isValidColor } from '#lib/profile.js';
import { liveKey } from '#lib/live-topics.js';
import { OAUTH_COOKIE, callbackUrl } from '../google/oauth-cookie.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireFamilyMember(event);
	event.depends(liveKey('calendar'), liveKey('members'));
	const [calendars, accounts, familyMembers] = await Promise.all([
		listCalendars(family.id),
		listAccounts(family.id),
		listFamilyMembers(family.id)
	]);
	return {
		googleConfigured: googleConfigured(),
		redirectUri: callbackUrl(event.url),
		calendars,
		accounts,
		members: familyMembers.map(publicMember),
		colors: COLORS,
		connected: event.url.searchParams.get('connected'),
		oauthError: event.url.searchParams.get('error')
	};
};

export const actions: Actions = {
	connect: (event) => {
		requireParent(event);
		if (!googleConfigured()) return { error: 'Google ist auf diesem Server nicht eingerichtet.' };
		const state = generateToken();
		const verifier = generateToken() + generateToken();
		event.cookies.set(OAUTH_COOKIE, `${state}.${verifier}`, {
			path: '/app/calendar/google',
			httpOnly: true,
			sameSite: 'lax',
			secure: event.url.protocol === 'https:',
			maxAge: 600
		});
		const target = authorizationUrl({ state, verifier, redirectUri: callbackUrl(event.url) });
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
