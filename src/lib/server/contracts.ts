/** Verträge und Mitgliedschaften (AS-18) mit „Kündigen bis …“ im Fristenwächter */
import { and, asc, eq } from 'drizzle-orm';
import { db } from './db/index.js';
import { contracts, members } from './db/schema.js';
import { createDeadline, deleteDeadline } from './deadlines.js';
import { publish } from './events.js';
import { parseAmount } from '#lib/money.js';
import { FormError, raw, str } from './validation.js';
import {
	CONTRACT_KINDS,
	NOTICE_PRESETS,
	PAY_EVERY,
	RENEW_PRESETS,
	cancelBy,
	currentEnd
} from '#lib/contracts.js';

const UUID = /^[0-9a-f-]{36}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const MAX_CONTRACTS = 80;

export async function listContracts(familyId: string) {
	return db
		.select()
		.from(contracts)
		.where(eq(contracts.familyId, familyId))
		.orderBy(asc(contracts.name));
}

export async function addContract(familyId: string, form: FormData, today: string) {
	const name = str(form, 'name', { label: 'Name', max: 60 });
	const kind = raw(form, 'kind');
	if (!CONTRACT_KINDS.some((k) => k.value === kind))
		throw new FormError('Bitte eine Art wählen.', 'kind');
	const amountCents = parseAmount(raw(form, 'amount'));
	if (amountCents === null || amountCents < 0 || amountCents > 1_000_000) {
		throw new FormError('Bitte einen Betrag angeben, z. B. 12,99.', 'amount');
	}
	const everyMonths = Number(raw(form, 'everyMonths'));
	if (!PAY_EVERY.some((p) => p.months === everyMonths))
		throw new FormError('Bitte wählen, wie oft.', 'everyMonths');
	const endsOn = raw(form, 'endsOn') || null;
	if (endsOn && !DATE.test(endsOn))
		throw new FormError('Bitte ein gültiges Laufzeitende.', 'endsOn');
	const noticeDays = Number(raw(form, 'noticeDays') || '0');
	if (!NOTICE_PRESETS.some((p) => p.days === noticeDays))
		throw new FormError('Bitte eine Frist wählen.', 'noticeDays');
	const renewMonths = Number(raw(form, 'renewMonths') || '0');
	if (!RENEW_PRESETS.some((p) => p.months === renewMonths))
		throw new FormError('Bitte wählen, wie er sich verlängert.', 'renewMonths');
	const memberRaw = raw(form, 'memberId');
	let memberId: string | null = null;
	if (memberRaw) {
		const [m] = await db
			.select({ id: members.id })
			.from(members)
			.where(and(eq(members.familyId, familyId), eq(members.id, memberRaw)))
			.catch(() => []);
		if (!m) throw new FormError('Diese Person gibt es nicht.', 'memberId');
		memberId = m.id;
	}
	if ((await listContracts(familyId)).length >= MAX_CONTRACTS) {
		throw new FormError('Es sind schon sehr viele Verträge eingetragen.');
	}
	const note = raw(form, 'note').trim().slice(0, 200) || null;
	const c = { amountCents, everyMonths, endsOn, noticeDays, renewMonths };
	const by = cancelBy(c, today);
	// Erledigt = „läuft weiter“: dann kommt die Erinnerung zur nächsten Laufzeit wieder
	const deadlineId =
		by && by >= today
			? await createDeadline(familyId, {
					title: `Kündigen bis heute oder weiterlaufen lassen: ${name}`.slice(0, 80),
					icon: '✍️',
					due: by,
					memberId: null,
					note: `Laufzeit bis ${currentEnd(c, today)}`,
					leadDays: [30, 7, 1],
					repeatMonths: renewMonths > 0 ? renewMonths : null
				}).catch(() => null)
			: null;
	await db.insert(contracts).values({
		familyId,
		name,
		kind,
		memberId,
		amountCents,
		everyMonths,
		endsOn,
		noticeDays,
		renewMonths,
		note,
		deadlineId
	});
	publish(familyId, 'orga');
}

async function getContract(familyId: string, id: string) {
	if (!UUID.test(id)) return null;
	const [c] = await db
		.select()
		.from(contracts)
		.where(and(eq(contracts.id, id), eq(contracts.familyId, familyId)));
	return c ?? null;
}

/** Gekündigt: Erinnerung weg, der Vertrag läuft bis zum Laufzeitende aus */
export async function cancelContract(familyId: string, id: string) {
	const c = await getContract(familyId, id);
	if (!c) throw new FormError('Vertrag nicht gefunden.');
	await db
		.update(contracts)
		.set({ cancelledAt: new Date(), deadlineId: null })
		.where(eq(contracts.id, c.id));
	if (c.deadlineId) await deleteDeadline(familyId, c.deadlineId).catch(() => null);
	publish(familyId, 'orga');
}

export async function removeContract(familyId: string, id: string) {
	const c = await getContract(familyId, id);
	if (!c) return;
	await db.delete(contracts).where(eq(contracts.id, c.id));
	if (c.deadlineId) await deleteDeadline(familyId, c.deadlineId).catch(() => null);
	publish(familyId, 'orga');
}
