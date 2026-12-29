import type { Actions, PageServerLoad } from './$types';
import { requireParent } from '#lib/server/auth.js';
import {
	addBill,
	addExpense,
	deleteAppliance,
	deleteBill,
	deleteExpense,
	listAppliances,
	listBills,
	listExpenses,
	markBillPaid,
	parseCategory,
	saveAppliance,
	setBudget
} from '#lib/server/money.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { todayFor } from '#lib/server/today.js';
import { FormError, formFail, raw } from '#lib/server/validation.js';
import { liveKey } from '#lib/live-topics.js';
import { monthSummary, parseAmount } from '#lib/money.js';

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

function amountFrom(form: FormData, name = 'amount') {
	const cents = parseAmount(raw(form, name));
	if (!cents) throw new FormError('Bitte einen Betrag angeben, z. B. 34,20.', name);
	return cents;
}

const dateOrNull = (form: FormData, name: string) => raw(form, name).trim() || null;

export const load: PageServerLoad = async (event) => {
	const { family } = requireParent(event);
	event.depends(liveKey('money'), liveKey('orga'));
	const today = todayFor(family);
	const asked = event.url.searchParams.get('monat') ?? '';
	const month = MONTH.test(asked) && asked <= today.slice(0, 7) ? asked : today.slice(0, 7);
	const [rows, billRows, devices, people] = await Promise.all([
		listExpenses(family.id, month),
		listBills(family.id),
		listAppliances(family.id),
		listFamilyMembers(family.id)
	]);
	const nameOf = (id: string | null) =>
		id ? (people.find((p) => p.id === id)?.displayName ?? null) : null;
	return {
		today,
		month,
		budgetCents: family.budgetCents ?? null,
		summary: monthSummary(rows, month, family.budgetCents ?? null, today),
		expenses: rows.map((r) => ({
			id: r.id,
			day: r.day,
			amountCents: r.amountCents,
			store: r.store,
			category: r.category,
			source: r.source,
			note: r.note,
			by: nameOf(r.createdBy)
		})),
		bills: billRows.map((b) => ({
			id: b.id,
			payee: b.payee,
			amountCents: b.amountCents,
			dueOn: b.dueOn,
			note: b.note,
			paidAt: b.paidAt?.toISOString() ?? null,
			paidBy: nameOf(b.paidBy)
		})),
		appliances: devices.map((a) => ({
			id: a.id,
			name: a.name,
			model: a.model,
			boughtOn: a.boughtOn,
			warrantyUntil: a.warrantyUntil,
			service: a.service,
			note: a.note
		}))
	};
};

export const actions: Actions = {
	expense: async (event) => {
		const { family, member } = requireParent(event);
		const form = await event.request.formData();
		try {
			await addExpense(family, member.id, {
				day: raw(form, 'day') || todayFor(family),
				amountCents: amountFrom(form),
				store: raw(form, 'store'),
				category: parseCategory(raw(form, 'category')),
				source: 'manual',
				note: raw(form, 'note').trim() || null
			});
			return { saved: 'Ausgabe eingetragen.' };
		} catch (e) {
			return formFail(e);
		}
	},
	removeExpense: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await deleteExpense(family.id, raw(form, 'id'));
		return { saved: 'Gelöscht.' };
	},
	budget: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const text = raw(form, 'budget').trim();
			const cents = text ? parseAmount(text) : null;
			if (text && !cents) throw new FormError('Bitte ein Budget in Euro angeben.', 'budget');
			await setBudget(family.id, cents);
			return { saved: cents ? 'Budget gespeichert.' : 'Budget entfernt.' };
		} catch (e) {
			return formFail(e);
		}
	},
	bill: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await addBill(family, {
				payee: raw(form, 'payee'),
				amountCents: amountFrom(form),
				dueOn: dateOrNull(form, 'dueOn'),
				note: raw(form, 'note').trim() || null
			});
			return { saved: 'Rechnung eingetragen – die Fälligkeit steht bei den Fristen.' };
		} catch (e) {
			return formFail(e);
		}
	},
	paid: async (event) => {
		const { family, member } = requireParent(event);
		const form = await event.request.formData();
		try {
			const bill = await markBillPaid(family, member.id, raw(form, 'id'));
			return { saved: `${bill.payee} ist bezahlt und im Haushaltsbuch.` };
		} catch (e) {
			return formFail(e);
		}
	},
	removeBill: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await deleteBill(family.id, raw(form, 'id'));
		return { saved: 'Rechnung gelöscht.' };
	},
	appliance: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		const id = raw(form, 'id') || null;
		try {
			await saveAppliance(family, id, {
				name: raw(form, 'name'),
				model: raw(form, 'model') || null,
				boughtOn: dateOrNull(form, 'boughtOn'),
				warrantyUntil: dateOrNull(form, 'warrantyUntil'),
				service: raw(form, 'service') || null,
				note: raw(form, 'note') || null
			});
			return { saved: 'Gerät gespeichert.' };
		} catch (e) {
			return formFail(e);
		}
	},
	removeAppliance: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await deleteAppliance(family.id, raw(form, 'id'));
		return { saved: 'Gerät gelöscht.' };
	}
};
