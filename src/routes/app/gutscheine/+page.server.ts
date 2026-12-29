import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import {
	addVoucher,
	listVouchers,
	removeVoucher,
	toggleVoucherUsed
} from '#lib/server/vouchers.js';
import { todayFor } from '#lib/server/today.js';
import { FormError, formFail, raw } from '#lib/server/validation.js';
import { liveKey } from '#lib/live-topics.js';
import { leftLabel, sortVouchers, voucherState } from '#lib/vouchers.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireFamilyMember(event);
	event.depends(liveKey('together'));
	const today = todayFor(family);
	const [list, people] = await Promise.all([listVouchers(family.id), listFamilyMembers(family.id)]);
	const nameOf = new Map(people.map((p) => [p.id, p.displayName]));
	return {
		today,
		vouchers: sortVouchers(list, today).map((v) => ({
			id: v.id,
			title: v.title,
			fromName: v.fromName,
			note: v.note,
			expiresOn: v.expiresOn,
			forName: v.memberId ? (nameOf.get(v.memberId) ?? null) : null,
			state: voucherState(v, today),
			left: leftLabel(v, today),
			createdBy: v.createdBy
		})),
		people: people.map((p) => ({ id: p.id, name: p.displayName }))
	};
};

export const actions: Actions = {
	add: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			await addVoucher(family, member, form);
			return { saved: 'Gutschein gespeichert.' };
		} catch (e) {
			return formFail(e, {
				title: raw(form, 'title'),
				fromName: raw(form, 'fromName'),
				expiresOn: raw(form, 'expiresOn')
			});
		}
	},
	used: async (event) => {
		const { family } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			const used = await toggleVoucherUsed(family, raw(form, 'id'));
			return { saved: used ? 'Eingelöst – viel Spaß!' : 'Wieder offen.' };
		} catch (e) {
			return formFail(e);
		}
	},
	remove: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		const id = raw(form, 'id');
		const list = await listVouchers(family.id);
		const v = list.find((x) => x.id === id);
		if (v && member.role !== 'parent' && v.createdBy !== member.id) {
			return formFail(new FormError('Nur wer ihn eingetragen hat oder Eltern können löschen.'));
		}
		await removeVoucher(family.id, id);
		return { saved: 'Gelöscht.' };
	}
};
