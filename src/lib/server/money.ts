/**
 * Haushaltsbuch (P9): Ausgaben ohne Bankanbindung, Monatsbudget, Rechnungen (Fälligkeit als
 * Frist, „bezahlt“ per Knopf oder Eltern-Daumen) und die Geräte-Akte (Garantie als Frist).
 * Alles nur für Eltern.
 */
import { and, asc, desc, eq, isNull, like } from 'drizzle-orm';
import { db } from './db/index.js';
import { appliances, bills, expenses, families, type Family } from './db/schema.js';
import { publish } from './events.js';
import { FormError } from './validation.js';
import { todayFor } from './today.js';
import { completeDeadline, createDeadline, deleteDeadline, updateDeadline } from './deadlines.js';
import {
	MAX_EXPENSE_CENTS,
	STORE_MAX,
	guessExpenseCategory,
	isExpenseCategory,
	monthSummary,
	type ExpenseCategory
} from '#lib/money.js';

const UUID = /^[0-9a-f-]{36}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** Höchstens so viele Einträge im Monat (Schutz gegen Endlosschleifen) */
const MAX_PER_MONTH = 2000;
const MAX_BILLS = 300;
const MAX_APPLIANCES = 200;

function validDate(v: string | null | undefined): v is string {
	return !!v && DATE.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
}

export type ExpenseInput = {
	day: string;
	amountCents: number;
	store: string;
	category?: ExpenseCategory | null;
	source: 'manual' | 'voice' | 'picnic' | 'bill';
	note?: string | null;
};

export async function addExpense(family: Family, memberId: string | null, input: ExpenseInput) {
	if (!validDate(input.day)) throw new FormError('Bitte ein gültiges Datum angeben.', 'day');
	if (
		!Number.isInteger(input.amountCents) ||
		input.amountCents <= 0 ||
		input.amountCents > MAX_EXPENSE_CENTS
	) {
		throw new FormError('Bitte einen Betrag angeben.', 'amount');
	}
	const store = input.store.replace(/\s+/g, ' ').trim().slice(0, STORE_MAX);
	if (!store) throw new FormError('Wo wurde gekauft?', 'store');
	const month = input.day.slice(0, 7);
	const count = await db
		.select({ id: expenses.id })
		.from(expenses)
		.where(and(eq(expenses.familyId, family.id), like(expenses.day, `${month}-%`)));
	if (count.length >= MAX_PER_MONTH)
		throw new FormError('Für diesen Monat sind es zu viele Einträge.');
	const [row] = await db
		.insert(expenses)
		.values({
			familyId: family.id,
			day: input.day,
			amountCents: input.amountCents,
			store,
			category: input.category ?? guessExpenseCategory(store),
			source: input.source,
			note: input.note?.slice(0, 200) || null,
			createdBy: memberId
		})
		.returning({ id: expenses.id });
	publish(family.id, 'money');
	return row.id;
}

export async function deleteExpense(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	await db.delete(expenses).where(and(eq(expenses.id, id), eq(expenses.familyId, familyId)));
	publish(familyId, 'money');
}

export function listExpenses(familyId: string, month: string) {
	return db
		.select()
		.from(expenses)
		.where(and(eq(expenses.familyId, familyId), like(expenses.day, `${month}-%`)))
		.orderBy(desc(expenses.day), desc(expenses.createdAt));
}

export async function summaryFor(family: Family, month = todayFor(family).slice(0, 7)) {
	const rows = await listExpenses(family.id, month);
	return monthSummary(rows, month, family.budgetCents ?? null, todayFor(family));
}

export async function setBudget(familyId: string, cents: number | null) {
	if (
		cents !== null &&
		(!Number.isInteger(cents) || cents <= 0 || cents > MAX_EXPENSE_CENTS * 10)
	) {
		throw new FormError('Bitte ein Budget in Euro angeben oder leer lassen.', 'budget');
	}
	await db.update(families).set({ budgetCents: cents }).where(eq(families.id, familyId));
	publish(familyId, 'money');
}

export function parseCategory(v: string): ExpenseCategory | null {
	return isExpenseCategory(v) ? v : null;
}

/* ---------- Rechnungen ---------- */

export type BillInput = {
	payee: string;
	amountCents: number;
	dueOn: string | null;
	note?: string | null;
};

export function listBills(familyId: string) {
	return db
		.select()
		.from(bills)
		.where(eq(bills.familyId, familyId))
		.orderBy(asc(bills.paidAt), asc(bills.dueOn), desc(bills.createdAt));
}

export async function openBills(familyId: string) {
	return db
		.select()
		.from(bills)
		.where(and(eq(bills.familyId, familyId), isNull(bills.paidAt)))
		.orderBy(asc(bills.dueOn), asc(bills.createdAt));
}

export async function addBill(family: Family, input: BillInput) {
	const payee = input.payee.replace(/\s+/g, ' ').trim().slice(0, 60);
	if (!payee) throw new FormError('Von wem ist die Rechnung?', 'payee');
	if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
		throw new FormError('Bitte einen Betrag angeben.', 'amount');
	}
	if (input.dueOn !== null && !validDate(input.dueOn)) {
		throw new FormError('Bitte ein gültiges Datum angeben.', 'dueOn');
	}
	const existing = await db
		.select({ id: bills.id })
		.from(bills)
		.where(eq(bills.familyId, family.id));
	if (existing.length >= MAX_BILLS) throw new FormError('Es sind schon sehr viele Rechnungen da.');
	const deadlineId = input.dueOn
		? await createDeadline(family.id, {
				title: `Rechnung ${payee} bezahlen`,
				icon: '💶',
				due: input.dueOn,
				memberId: null,
				note: `${(input.amountCents / 100).toLocaleString('de-DE', { minimumFractionDigits: 2 })} € – im Haushaltsbuch`,
				leadDays: [7, 1],
				repeatMonths: null
			})
		: null;
	const [row] = await db
		.insert(bills)
		.values({
			familyId: family.id,
			payee,
			amountCents: input.amountCents,
			dueOn: input.dueOn,
			note: input.note?.slice(0, 200) || null,
			deadlineId
		})
		.returning({ id: bills.id });
	publish(family.id, 'money');
	return row.id;
}

/** Bezahlt: Frist erledigt, Betrag ins Haushaltsbuch */
export async function markBillPaid(family: Family, memberId: string, id: string) {
	if (!UUID.test(id)) throw new FormError('Rechnung nicht gefunden.');
	const [bill] = await db
		.update(bills)
		.set({ paidAt: new Date(), paidBy: memberId })
		.where(and(eq(bills.id, id), eq(bills.familyId, family.id), isNull(bills.paidAt)))
		.returning();
	if (!bill) throw new FormError('Diese Rechnung ist schon bezahlt.');
	if (bill.deadlineId) await completeDeadline(family.id, bill.deadlineId);
	await addExpense(family, memberId, {
		day: todayFor(family),
		amountCents: bill.amountCents,
		store: bill.payee,
		category: 'rechnung',
		source: 'bill'
	});
	return bill;
}

export async function deleteBill(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	const [bill] = await db
		.delete(bills)
		.where(and(eq(bills.id, id), eq(bills.familyId, familyId)))
		.returning();
	if (bill?.deadlineId && !bill.paidAt) await deleteDeadline(familyId, bill.deadlineId);
	publish(familyId, 'money');
}

/* ---------- Geräte-Akte ---------- */

export type ApplianceInput = {
	name: string;
	model: string | null;
	boughtOn: string | null;
	warrantyUntil: string | null;
	service: string | null;
	note: string | null;
};

export function listAppliances(familyId: string) {
	return db
		.select()
		.from(appliances)
		.where(eq(appliances.familyId, familyId))
		.orderBy(asc(appliances.name));
}

function checkAppliance(input: ApplianceInput) {
	const name = input.name.replace(/\s+/g, ' ').trim().slice(0, 60);
	if (!name) throw new FormError('Welches Gerät?', 'name');
	for (const [key, v] of [
		['boughtOn', input.boughtOn],
		['warrantyUntil', input.warrantyUntil]
	] as const) {
		if (v !== null && !validDate(v)) throw new FormError('Bitte ein gültiges Datum angeben.', key);
	}
	const cut = (v: string | null, max: number) => v?.trim().slice(0, max) || null;
	return {
		name,
		model: cut(input.model, 80),
		boughtOn: input.boughtOn,
		warrantyUntil: input.warrantyUntil,
		service: cut(input.service, 300),
		note: cut(input.note, 500)
	};
}

function warrantyDeadline(name: string, until: string) {
	return {
		title: `Garantie ${name} endet`,
		icon: '🛡️',
		due: until,
		memberId: null,
		note: 'Aus der Geräte-Akte – Mängel vorher melden',
		leadDays: [30, 7, 1],
		repeatMonths: null
	};
}

export async function saveAppliance(family: Family, id: string | null, input: ApplianceInput) {
	const values = checkAppliance(input);
	if (!id) {
		const existing = await db
			.select({ id: appliances.id })
			.from(appliances)
			.where(eq(appliances.familyId, family.id));
		if (existing.length >= MAX_APPLIANCES)
			throw new FormError('Es sind schon sehr viele Geräte da.');
		const deadlineId =
			values.warrantyUntil && values.warrantyUntil >= todayFor(family)
				? await createDeadline(family.id, warrantyDeadline(values.name, values.warrantyUntil))
				: null;
		const [row] = await db
			.insert(appliances)
			.values({ familyId: family.id, ...values, deadlineId })
			.returning({ id: appliances.id });
		publish(family.id, 'money');
		return row.id;
	}
	if (!UUID.test(id)) throw new FormError('Gerät nicht gefunden.');
	const [old] = await db
		.select()
		.from(appliances)
		.where(and(eq(appliances.id, id), eq(appliances.familyId, family.id)));
	if (!old) throw new FormError('Gerät nicht gefunden.');
	let deadlineId = old.deadlineId;
	if (values.warrantyUntil) {
		const d = warrantyDeadline(values.name, values.warrantyUntil);
		if (deadlineId) await updateDeadline(family.id, deadlineId, d).catch(() => (deadlineId = null));
		if (!deadlineId && values.warrantyUntil >= todayFor(family)) {
			deadlineId = await createDeadline(family.id, d);
		}
	} else if (deadlineId) {
		await deleteDeadline(family.id, deadlineId);
		deadlineId = null;
	}
	await db
		.update(appliances)
		.set({ ...values, deadlineId })
		.where(eq(appliances.id, id));
	publish(family.id, 'money');
	return id;
}

export async function deleteAppliance(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	const [row] = await db
		.delete(appliances)
		.where(and(eq(appliances.id, id), eq(appliances.familyId, familyId)))
		.returning();
	if (row?.deadlineId) await deleteDeadline(familyId, row.deadlineId);
	publish(familyId, 'money');
}

/** Für das Familienwissen (KI): Geräte mit Modell, damit Fehlercodes erklärt werden können */
export async function applianceLines(familyId: string, today: string): Promise<string[]> {
	const rows = await listAppliances(familyId);
	return rows.map((a) => {
		const parts = [a.name];
		if (a.model) parts.push(`Modell ${a.model}`);
		if (a.boughtOn) parts.push(`gekauft ${a.boughtOn}`);
		if (a.warrantyUntil) {
			parts.push(
				a.warrantyUntil >= today ? `Garantie bis ${a.warrantyUntil}` : 'Garantie abgelaufen'
			);
		}
		if (a.service) parts.push(`Kundendienst: ${a.service}`);
		return parts.join(', ');
	});
}
