import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import { generateToken } from '#lib/server/crypto.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { getGoogleConfig } from '#lib/server/google/config.js';
import { authorizationUrl } from '#lib/server/google/oauth.js';
import { getJob } from '#lib/server/google/photos.js';
import {
	deleteAllPhotos,
	deletePhoto,
	listPhotos,
	parseScreensaverForm,
	saveScreensaver
} from '#lib/server/photos.js';
import { formFail, raw } from '#lib/server/validation.js';
import { liveKey } from '#lib/live-topics.js';
import { MAX_PHOTOS } from '#lib/photos.js';
import { OAUTH_COOKIE, callbackUrl } from '../calendar/google/oauth-cookie.js';

export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('photos'), liveKey('family'), liveKey('members'));
	const [photos, familyMembers, google] = await Promise.all([
		listPhotos(family.id),
		listFamilyMembers(family.id),
		getGoogleConfig()
	]);
	const pickId = event.url.searchParams.get('pick');
	return {
		photos: photos.map((p) => ({
			...p,
			canDelete: member.role === 'parent' || p.addedBy === member.id,
			by: familyMembers.find((m) => m.id === p.addedBy)?.displayName ?? null
		})),
		max: MAX_PHOTOS,
		isParent: member.role === 'parent',
		google: google !== null,
		pick: pickId ? getJob(family.id, pickId) : null,
		oauthError: event.url.searchParams.get('error'),
		shared: event.url.searchParams.has('shared'),
		settings: {
			minutes: family.screensaverMinutes,
			seconds: family.slideSeconds,
			nightStart: family.nightStart,
			nightEnd: family.nightEnd
		}
	};
};

export const actions: Actions = {
	google: async (event) => {
		requireFamilyMember(event);
		const config = await getGoogleConfig();
		if (!config) return { error: 'Google ist auf diesem Server nicht eingerichtet.' };
		const state = generateToken();
		const verifier = generateToken() + generateToken();
		event.cookies.set(OAUTH_COOKIE, `${state}.${verifier}.photos`, {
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
			photos: true
		});
		redirect(303, target, { external: [new URL(target).origin] });
	},

	delete: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			await deletePhoto(family.id, raw(form, 'id'), member);
			return { saved: 'Foto gelöscht.' };
		} catch (e) {
			return formFail(e);
		}
	},

	deleteAll: async (event) => {
		const { family } = requireParent(event);
		await deleteAllPhotos(family.id);
		return { saved: 'Alle Fotos gelöscht.' };
	},

	settings: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await saveScreensaver(family.id, parseScreensaverForm(form));
			return { saved: 'Bildschirmschoner gespeichert.' };
		} catch (e) {
			return formFail(e);
		}
	}
};
