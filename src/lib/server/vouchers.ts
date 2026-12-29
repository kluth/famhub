/**
 * Geschenk-Gutscheine (P11): „Kino von Oma“ mit Ablaufdatum, Erinnerung 30 und 7 Tage vorher.
 */
import { and, asc, eq, isNull } from 'drizzle-orm';
import { db } from './db/index.js';
import { families, giftVouchers, type Family, type Member } from './db/schema.js';
import { FormError, raw, str } from './validation.js';
import { publish } from './events.js';
import { notify } from './notify.js';
import { todayFor } from './today.js';
import { listFamilyMembers } from './families.js';
import { isValidDate } from '#lib/special-days.js';
import {
	VOUCHER_FROM_MAX,
	VOUCHER_TITLE_MAX,
	daysLeft,
	reminderDue,
	voucherName,
	voucherSpeech
} from '#lib/vouchers.js';

const UUID = /^[0-9a-f-]{36}$/i;
const MAX_VOUCHERS = 100;

export function listVouchers(familyId: string) {
	return db
		.select()
		.from(giftVouchers)
		.where(eq(giftVouchers.familyId, familyId))
		.orderBy(asc(giftVouchers.createdAt));
}

export async function addVoucher(family: Pick<Family, 'id'>, by: Member, form: FormData) {
	const title = str(form, 'title', { label: 'Was', max: VOUCHER_TITLE_MAX });
	const fromName =
		str(form, 'fromName', { label: 'Von', max: VOUCHER_FROM_MAX, optional: true }) || null;
	const note = str(form, 'note', { label: 'Hinweis', max: 300, optional: true }) || null;
	const expiresOn = raw(form, 'expiresOn') || null;
	if (expiresOn && !isValidDate(expiresOn)) {
		throw new FormError('Bitte ein gültiges Datum.', 'expiresOn');
	}
	const memberId = raw(form, 'memberId') || null;
	if (memberId) {
		const people = await listFamilyMembers(family.id);
		if (!people.some((p) => p.id === memberId)) throw new FormError('Person nicht gefunden.');
	}
	const count = await db
		.select({ id: giftVouchers.id })
		.from(giftVouchers)
		.where(and(eq(giftVouchers.familyId, family.id), isNull(giftVouchers.usedOn)));
	if (count.length >= MAX_VOUCHERS) throw new FormError('Schon sehr viele offene Gutscheine.');
	await db.insert(giftVouchers).values({
		familyId: family.id,
		memberId,
		title,
		fromName,
		note,
		expiresOn,
		createdBy: by.id
	});
	publish(family.id, 'together');
}

async function getVoucher(familyId: string, id: string) {
	if (!UUID.test(id)) return null;
	const [v] = await db
		.select()
		.from(giftVouchers)
		.where(and(eq(giftVouchers.id, id), eq(giftVouchers.familyId, familyId)));
	return v ?? null;
}

/** Eingelöst / doch nicht */
export async function toggleVoucherUsed(family: Pick<Family, 'id' | 'timezone'>, id: string) {
	const v = await getVoucher(family.id, id);
	if (!v) throw new FormError('Gutschein nicht gefunden.');
	await db
		.update(giftVouchers)
		.set({ usedOn: v.usedOn ? null : todayFor(family) })
		.where(eq(giftVouchers.id, v.id));
	publish(family.id, 'together');
	return !v.usedOn;
}

export async function removeVoucher(familyId: string, id: string) {
	const v = await getVoucher(familyId, id);
	if (!v) return;
	await db.delete(giftVouchers).where(eq(giftVouchers.id, v.id));
	publish(familyId, 'together');
}

export async function voucherVoice(family: Pick<Family, 'id' | 'timezone'>) {
	return voucherSpeech(await listVouchers(family.id), todayFor(family));
}

/** Stündlich: 30 und 7 Tage vor Ablauf einmal an die Eltern erinnern */
export async function voucherTick(now = new Date()) {
	const open = await db
		.select({ v: giftVouchers, timezone: families.timezone })
		.from(giftVouchers)
		.innerJoin(families, eq(families.id, giftVouchers.familyId))
		.where(isNull(giftVouchers.usedOn));
	for (const { v, timezone } of open) {
		const today = todayFor({ timezone }, now);
		const stage = reminderDue(v, today);
		if (stage === null) continue;
		const [claimed] = await db
			.update(giftVouchers)
			.set({ remindedDays: stage })
			.where(and(eq(giftVouchers.id, v.id), isNull(giftVouchers.usedOn)))
			.returning({ id: giftVouchers.id });
		if (!claimed) continue;
		const left = daysLeft(v, today) ?? 0;
		notify(
			{ familyId: v.familyId, onlyParents: true },
			{
				kind: 'family',
				title: `🎟️ ${voucherName(v)}`,
				body: `${left === 0 ? 'Heute letzter Tag' : left === 1 ? 'Nur noch bis morgen gültig' : `Noch ${left} Tage gültig`} – jetzt einlösen?`,
				url: '/app/gutscheine',
				tag: `voucher-${v.id}`
			}
		);
	}
}
