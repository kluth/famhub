/** Kleidergrößen je Kind mit Verlauf (P21c) – Eltern tragen ein, alle (auch Gäste) lesen */
import { and, desc, eq } from 'drizzle-orm';
import { db } from './db/index.js';
import { childSizes, members, type Family } from './db/schema.js';
import { FormError, raw, str } from './validation.js';
import { todayFor } from './today.js';
import { isSizeKind, SIZE_KINDS, SIZE_VALUE_MAX, type SizeKind } from '#lib/sizes.js';

export async function listSizes(familyId: string) {
	return db
		.select()
		.from(childSizes)
		.where(eq(childSizes.familyId, familyId))
		.orderBy(desc(childSizes.day), desc(childSizes.createdAt));
}

export async function addSize(
	family: Pick<Family, 'id' | 'timezone'>,
	memberId: string,
	kind: string,
	value: string,
	day?: string
) {
	const [child] = await db
		.select({ id: members.id, displayName: members.displayName, role: members.role })
		.from(members)
		.where(and(eq(members.id, memberId), eq(members.familyId, family.id)));
	if (!child || child.role !== 'child') throw new FormError('Bitte ein Kind wählen.', 'memberId');
	if (!isSizeKind(kind)) throw new FormError('Bitte eine Größen-Art wählen.', 'kind');
	const v = value.trim();
	if (!v || v.length > SIZE_VALUE_MAX) throw new FormError('Bitte eine Größe angeben.', 'value');
	await db.insert(childSizes).values({
		familyId: family.id,
		memberId: child.id,
		kind,
		value: v,
		day: day || todayFor(family)
	});
	return { child, kind, value: v };
}

export async function addSizeForm(family: Pick<Family, 'id' | 'timezone'>, form: FormData) {
	const day = raw(form, 'day');
	if (day && !/^\d{4}-\d{2}-\d{2}$/.test(day))
		throw new FormError('Bitte ein Datum wählen.', 'day');
	return addSize(
		family,
		raw(form, 'memberId'),
		raw(form, 'kind'),
		str(form, 'value', { max: SIZE_VALUE_MAX, label: 'Größe' }),
		day
	);
}

export async function deleteSize(familyId: string, id: string) {
	await db.delete(childSizes).where(and(eq(childSizes.id, id), eq(childSizes.familyId, familyId)));
}

export const sizeSavedText = (name: string, kind: SizeKind, value: string) =>
	`Notiert: ${name} hat jetzt ${SIZE_KINDS[kind].label} ${value}.`;
