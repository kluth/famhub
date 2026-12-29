import { childPhoneLink, childPhones, disconnectChildPhone } from '#lib/server/child-phone.js';
import { addGuest, endGuestNow, extendGuest, guestLink, listGuests } from '#lib/server/guests.js';
import { ALL_BELIEFS } from '#lib/surprises.js';
import { and, desc, eq, gt, isNull } from 'drizzle-orm';
import type { Actions, PageServerLoad } from './$types';
import { db } from '#lib/server/db/index.js';
import { invites, members } from '#lib/server/db/schema.js';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import { hashSecret } from '#lib/server/crypto.js';
import { createInvite, listFamilyMembers } from '#lib/server/families.js';
import { publicMember } from '#lib/server/public.js';
import { FormError, formFail, str, raw } from '#lib/server/validation.js';
import { PIN_PATTERN, isValidAvatar, isValidColor, suggestProfile } from '#lib/profile.js';
import { publish } from '#lib/server/events.js';
import { liveKey } from '#lib/live-topics.js';

export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('members'));
	const now = new Date();
	const guests =
		member.role === 'parent'
			? (await listGuests(family.id, now)).map((g) => ({
					id: g.id,
					name: g.displayName,
					avatar: g.avatar,
					until: g.guestUntil
						? new Intl.DateTimeFormat('de-DE', {
								dateStyle: 'medium',
								timeZone: family.timezone
							}).format(g.guestUntil)
						: '',
					untilDay: g.guestUntil ? g.guestUntil.toISOString().slice(0, 10) : '',
					active: !!g.guestUntil && g.guestUntil > now,
					onPhone: !!g.userId
				}))
			: [];
	const phones = member.role === 'parent' ? await childPhones(family.id) : [];
	const [familyMembers, openInvites] = await Promise.all([
		listFamilyMembers(family.id),
		db
			.select({ id: invites.id, label: invites.label, expiresAt: invites.expiresAt })
			.from(invites)
			.where(
				and(
					eq(invites.familyId, family.id),
					eq(invites.kind, 'member'),
					isNull(invites.usedAt),
					gt(invites.expiresAt, new Date())
				)
			)
			.orderBy(desc(invites.createdAt))
	]);
	return {
		childPhones: phones,
		members: familyMembers.map(publicMember),
		guests,
		invites: openInvites,
		suggested: suggestProfile(familyMembers)
	};
};

export const actions: Actions = {
	addChild: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const displayName = str(form, 'displayName', { label: 'Name', max: 40 });
			const avatar = str(form, 'avatar', { label: 'Avatar' });
			const color = str(form, 'color', { label: 'Farbe' });
			if (!isValidAvatar(avatar)) throw new FormError('Bitte einen Avatar auswählen.');
			if (!isValidColor(color)) throw new FormError('Bitte eine Farbe auswählen.');
			const pin = str(form, 'pin', { label: 'PIN', optional: true, max: 6 });
			if (pin && !PIN_PATTERN.test(pin))
				throw new FormError('Die PIN muss aus 4–6 Ziffern bestehen.');
			await db.insert(members).values({
				familyId: family.id,
				role: 'child',
				// Im Zweifel glaubt ein Kind noch – abwählen geht unter „Kinderglaube“
				beliefs: ALL_BELIEFS,
				displayName,
				avatar,
				color,
				pinHash: pin ? await hashSecret(pin) : null
			});
			publish(family.id, 'members');
			return { added: displayName };
		} catch (e) {
			return formFail(e);
		}
	},

	addGuest: async (event) => {
		const { family } = requireParent(event);
		try {
			const guest = await addGuest(family, await event.request.formData());
			return { added: guest.displayName, guestId: guest.id };
		} catch (e) {
			return formFail(e);
		}
	},

	guestQr: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const link = await guestLink(family.id, raw(form, 'id'), event.url.origin);
			return { guestQr: { id: raw(form, 'id'), ...link } };
		} catch (e) {
			return formFail(e);
		}
	},

	/** Kinderkonto aufs eigene Handy (P18) */
	childQr: async (event) => {
		const { family } = requireParent(event);
		try {
			const link = await childPhoneLink(
				family.id,
				await event.request.formData(),
				event.url.origin
			);
			return { childQr: link };
		} catch (e) {
			return formFail(e);
		}
	},

	childDisconnect: async (event) => {
		const { family } = requireParent(event);
		try {
			const name = await disconnectChildPhone(family.id, await event.request.formData());
			return { childSaved: `${name}s Handy ist getrennt.` };
		} catch (e) {
			return formFail(e);
		}
	},

	extendGuest: async (event) => {
		const { family } = requireParent(event);
		try {
			await extendGuest(family, await event.request.formData());
			return { guestSaved: 'Verlängert.' };
		} catch (e) {
			return formFail(e);
		}
	},

	endGuest: async (event) => {
		const { family } = requireParent(event);
		try {
			await endGuestNow(family.id, await event.request.formData());
			return { guestSaved: 'Gastzugang beendet – Gesicht, Stimme und Handy-Zugang sind gelöscht.' };
		} catch (e) {
			return formFail(e);
		}
	},

	inviteAdult: async (event) => {
		const { family, user } = requireParent(event);
		const form = await event.request.formData();
		try {
			const label = str(form, 'label', { label: 'Notiz', max: 80, optional: true });
			const { token } = await createInvite({
				kind: 'member',
				familyId: family.id,
				createdByUserId: user.id,
				label
			});
			return { inviteUrl: `${event.url.origin}/invite/${token}` };
		} catch (e) {
			return formFail(e);
		}
	},

	revokeInvite: async (event) => {
		const { family } = requireParent(event);
		const id = raw(await event.request.formData(), 'id');
		await db
			.delete(invites)
			.where(and(eq(invites.id, id), eq(invites.familyId, family.id), isNull(invites.usedAt)));
		return { revoked: true };
	}
};
