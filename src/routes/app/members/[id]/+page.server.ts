import { error, fail, redirect } from '@sveltejs/kit';
import { and, eq, sql } from 'drizzle-orm';
import type { Actions, PageServerLoad, RequestEvent } from './$types';
import { db } from '#lib/server/db/index.js';
import { members } from '#lib/server/db/schema.js';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import { hashSecret } from '#lib/server/crypto.js';
import { getFamilyMember } from '#lib/server/families.js';
import { publicMember } from '#lib/server/public.js';
import { FormError, formFail, str, raw } from '#lib/server/validation.js';
import { PIN_PATTERN, isValidAvatar, isValidColor } from '#lib/profile.js';
import { publish } from '#lib/server/events.js';
import { liveKey } from '#lib/live-topics.js';
import { parseBirthday } from '#lib/server/special-days.js';

async function loadTarget(event: RequestEvent, familyId: string) {
	const target = await getFamilyMember(familyId, event.params.id);
	if (!target) error(404, 'Mitglied nicht gefunden.');
	return target;
}

export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('members'));
	const target = await loadTarget(event, family.id);
	const isParent = member.role === 'parent';
	const isSelf = target.id === member.id;
	return {
		target: publicMember(target),
		pinLocked: !!target.pinLockedUntil && target.pinLockedUntil > new Date(),
		voiceByName: target.voiceByName,
		can: {
			edit: isParent,
			setPin: isParent && (isSelf || target.role === 'child'),
			clearPin: isParent && target.role === 'child' && !!target.pinHash,
			remove: isParent && !isSelf
		}
	};
};

export const actions: Actions = {
	update: async (event) => {
		const { family } = requireParent(event);
		const target = await loadTarget(event, family.id);
		const form = await event.request.formData();
		try {
			const displayName = str(form, 'displayName', { label: 'Name', max: 40 });
			const avatar = str(form, 'avatar', { label: 'Avatar' });
			const color = str(form, 'color', { label: 'Farbe' });
			if (!isValidAvatar(avatar)) throw new FormError('Bitte einen Avatar auswählen.');
			if (!isValidColor(color)) throw new FormError('Bitte eine Farbe auswählen.');
			const birthday = parseBirthday(form);
			await db
				.update(members)
				.set({ displayName, avatar, color, birthday })
				.where(eq(members.id, target.id));
			publish(family.id, 'members');
			return { saved: 'Profil gespeichert.' };
		} catch (e) {
			return formFail(e);
		}
	},

	setPin: async (event) => {
		const { family, member } = requireParent(event);
		const target = await loadTarget(event, family.id);
		if (target.id !== member.id && target.role !== 'child') {
			return fail(403, { error: 'Die PIN anderer Erwachsener kannst du nicht ändern.' });
		}
		const form = await event.request.formData();
		try {
			const pin = str(form, 'pin', { label: 'PIN', max: 6 });
			if (!PIN_PATTERN.test(pin)) throw new FormError('Die PIN muss aus 4–6 Ziffern bestehen.');
			if (pin !== raw(form, 'pinConfirm')) {
				throw new FormError('Die PINs stimmen nicht überein.');
			}
			await db
				.update(members)
				.set({ pinHash: await hashSecret(pin), pinFailedAttempts: 0, pinLockedUntil: null })
				.where(eq(members.id, target.id));
			publish(family.id, 'members');
			return { saved: 'PIN gespeichert.' };
		} catch (e) {
			return formFail(e);
		}
	},

	voice: async (event) => {
		const { family } = requireParent(event);
		const target = await loadTarget(event, family.id);
		const form = await event.request.formData();
		const voiceByName = form.get('voiceByName') === 'on';
		await db.update(members).set({ voiceByName }).where(eq(members.id, target.id));
		publish(family.id, 'members');
		return { saved: 'Sprachsteuerung gespeichert.' };
	},

	clearPin: async (event) => {
		const { family } = requireParent(event);
		const target = await loadTarget(event, family.id);
		if (target.role !== 'child') return fail(403, { error: 'Eltern brauchen eine PIN.' });
		await db
			.update(members)
			.set({ pinHash: null, pinFailedAttempts: 0, pinLockedUntil: null })
			.where(eq(members.id, target.id));
		publish(family.id, 'members');
		return { saved: 'PIN entfernt.' };
	},

	remove: async (event) => {
		const { family, member } = requireParent(event);
		const target = await loadTarget(event, family.id);
		if (target.id === member.id)
			return fail(400, { error: 'Du kannst dich nicht selbst entfernen.' });
		if (target.role === 'parent') {
			const [{ count }] = await db
				.select({ count: sql<number>`count(*)::int` })
				.from(members)
				.where(and(eq(members.familyId, family.id), eq(members.role, 'parent')));
			if (count <= 1) return fail(400, { error: 'Die Familie braucht mindestens ein Elternteil.' });
		}
		await db.delete(members).where(and(eq(members.id, target.id), eq(members.familyId, family.id)));
		publish(family.id, 'members');
		redirect(303, '/app/members');
	}
};
