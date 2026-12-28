import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import { generateToken } from '#lib/server/crypto.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { getGoogleConfig } from '#lib/server/google/config.js';
import { authorizationUrl } from '#lib/server/google/oauth.js';
import { getJob } from '#lib/server/google/photos.js';
import { deletePhotosBefore, savePhotoMeta, setPhotoKeep, setVeto } from '#lib/server/memories.js';
import { keepLabel, parsePhotoKeep, PHOTO_KEEP_MONTHS } from '#lib/memories.js';
import {
	deleteAllPhotos,
	deletePhoto,
	listPhotos,
	parseScreensaverForm,
	saveScreensaver
} from '#lib/server/photos.js';
import { FormError, formFail, raw } from '#lib/server/validation.js';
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
			takenAt: p.takenAt?.toISOString() ?? null,
			createdAt: p.createdAt.toISOString(),
			canDelete: member.role === 'parent' || p.addedBy === member.id,
			by: familyMembers.find((m) => m.id === p.addedBy)?.displayName ?? null,
			names: p.people
				.map((id) => familyMembers.find((m) => m.id === id)?.displayName)
				.filter((n): n is string => !!n),
			onIt: p.people.includes(member.id),
			myVeto: p.veto.includes(member.id),
			shown: !p.hidden && p.veto.length === 0
		})),
		people: familyMembers.map((m) => ({ id: m.id, name: m.displayName })),
		keep: {
			months: family.photoKeepMonths,
			options: PHOTO_KEEP_MONTHS.map((m) => ({ value: m ?? '', label: keepLabel(m) }))
		},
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
			nightEnd: family.nightEnd,
			holidayNightEnd: family.holidayNightEnd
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

	meta: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			await savePhotoMeta(family.id, raw(form, 'id'), member, {
				people: form.getAll('people').map(String),
				keep: form.get('keep') === 'on',
				hidden: form.get('hidden') === 'on'
			});
			return { saved: 'Foto gespeichert.' };
		} catch (e) {
			return formFail(e);
		}
	},

	veto: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			const on = form.get('on') === 'true';
			await setVeto(family.id, raw(form, 'id'), member.id, on);
			return {
				saved: on ? 'Das Foto wird nicht mehr gezeigt.' : 'Das Foto darf wieder gezeigt werden.'
			};
		} catch (e) {
			return formFail(e);
		}
	},

	deleteBefore: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const day = raw(form, 'before');
			if (!/^\d{4}-\d{2}-\d{2}$/.test(day))
				throw new FormError('Bitte ein Datum wählen.', 'before');
			const n = await deletePhotosBefore(family, day);
			return { saved: n === 1 ? '1 Foto gelöscht.' : `${n} Fotos gelöscht.` };
		} catch (e) {
			return formFail(e);
		}
	},

	keep: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		const months = parsePhotoKeep(form.get('months'));
		if (months === undefined) return formFail(new FormError('Bitte auswählen.', 'months'));
		await setPhotoKeep(family.id, months);
		return { saved: 'Aufbewahrung gespeichert.' };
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
