import { fail } from '@sveltejs/kit';
import type { Actions, RequestEvent } from './$types';
import { getKioskMember, requireDevice, setKioskMember } from '#lib/server/auth.js';
import { getFamilyMember } from '#lib/server/families.js';
import { checkMemberPin } from '#lib/server/pin.js';
import { RateLimiter } from '#lib/server/rate-limit.js';
import { FormError, formFail, raw } from '#lib/server/validation.js';
import { createPost, deletePost, parsePostForm, setPinned } from '#lib/server/posts.js';

/** Zusätzlich zur Sperre pro Mitglied: max. 30 PIN-Versuche je Tablet in 15 Minuten. */
const devicePinLimiter = new RateLimiter(30, 15 * 60 * 1000);

/** Schreibende Aktionen am Tablet brauchen ein per Avatar/PIN angemeldetes Mitglied. */
async function requireKioskMember(event: RequestEvent) {
	const { device, family } = requireDevice(event);
	const member = await getKioskMember(device);
	if (!member) throw new FormError('Bitte zuerst unten auf dein Bild tippen und anmelden.');
	return { device, family, member };
}

const timeFmt = new Intl.DateTimeFormat('de-DE', { timeStyle: 'short' });

export const actions: Actions = {
	signIn: async (event) => {
		const { device, family } = requireDevice(event);
		const form = await event.request.formData();
		const memberId = raw(form, 'memberId');
		const pin = raw(form, 'pin');

		const member = await getFamilyMember(family.id, memberId);
		if (!member) return fail(404, { memberId, error: 'Profil nicht gefunden.' });

		if (!member.pinHash) {
			if (member.role === 'parent') {
				return fail(400, { memberId, error: 'Bitte lege zuerst in der App eine PIN fest.' });
			}
			await setKioskMember(device.id, member.id);
			return { signedIn: member.id };
		}

		if (!devicePinLimiter.consume(device.id)) {
			return fail(429, { memberId, error: 'Zu viele Versuche. Bitte später erneut versuchen.' });
		}
		const result = await checkMemberPin(member, pin);
		if (!result.ok) {
			const error =
				result.reason === 'locked'
					? `Zu viele Fehlversuche – gesperrt bis ${timeFmt.format(result.retryAt)} Uhr.`
					: 'Falsche PIN.';
			return fail(400, { memberId, error, wrongPin: result.reason === 'wrong' });
		}
		await setKioskMember(device.id, member.id);
		return { signedIn: member.id };
	},

	signOut: async (event) => {
		const { device } = requireDevice(event);
		await setKioskMember(device.id, null);
		return { signedOut: true };
	},

	createPost: async (event) => {
		const form = await event.request.formData();
		try {
			const { device, family, member } = await requireKioskMember(event);
			const input = parsePostForm(form, family.timezone);
			await createPost({ familyId: family.id, authorMemberId: member.id, ...input });
			await setKioskMember(device.id, member.id);
			return { posted: true };
		} catch (e) {
			return formFail(e);
		}
	},

	deletePost: async (event) => {
		const form = await event.request.formData();
		try {
			const { family, member } = await requireKioskMember(event);
			if (!(await deletePost(family.id, raw(form, 'id'), member))) {
				return fail(404, { error: 'Nachricht nicht gefunden.' });
			}
			return { deleted: true };
		} catch (e) {
			return formFail(e);
		}
	},

	pinPost: async (event) => {
		const form = await event.request.formData();
		try {
			const { family, member } = await requireKioskMember(event);
			await setPinned(family.id, raw(form, 'id'), raw(form, 'pinned') === 'true', member);
			return { pinned: true };
		} catch (e) {
			return formFail(e);
		}
	},

	/** Hält die PIN-Anmeldung aktiv, solange am Tablet etwas passiert. */
	ping: async (event) => {
		const { device } = requireDevice(event);
		const member = await getKioskMember(device);
		if (member) await setKioskMember(device.id, member.id);
		return { active: !!member };
	}
};
