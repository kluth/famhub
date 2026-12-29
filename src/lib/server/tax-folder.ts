/** Steuer-Mappe (FM-17): Belege je Steuerjahr, „fehlt noch“, Frist 31.7. – nur für Eltern */
import { and, asc, eq, sql } from 'drizzle-orm';
import { db } from './db/index.js';
import { deadlines, taxDocs, taxSkips, type Family } from './db/schema.js';
import { publish } from './events.js';
import { createDeadline } from './deadlines.js';
import { FormError, raw, str } from './validation.js';
import { paidInYear } from './sitter-hours.js';
import { isTaxCategory, missing, taxDeadline } from '#lib/tax-folder.js';

const UUID = /^[0-9a-f-]{36}$/i;
export const TAX_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_TAX_BYTES = 10 * 1024 * 1024;
export const MAX_TAX_DOCS = 300;

function validYear(year: number) {
	if (!Number.isInteger(year) || year < 2000 || year > 2100)
		throw new FormError('Ungültiges Jahr.');
}

export async function taxOverview(family: Pick<Family, 'id' | 'timezone'>, year: number) {
	validYear(year);
	const [docs, skips, childcare] = await Promise.all([
		db
			.select({
				id: taxDocs.id,
				category: taxDocs.category,
				title: taxDocs.title,
				mime: taxDocs.mime,
				size: taxDocs.size
			})
			.from(taxDocs)
			.where(and(eq(taxDocs.familyId, family.id), eq(taxDocs.year, year)))
			.orderBy(asc(taxDocs.category), asc(taxDocs.createdAt)),
		db
			.select({ category: taxSkips.category })
			.from(taxSkips)
			.where(and(eq(taxSkips.familyId, family.id), eq(taxSkips.year, year))),
		paidInYear(family, year)
	]);
	const skipped = skips.map((s) => s.category);
	return {
		docs,
		skipped,
		childcareCents: childcare,
		missing: missing(docs, skipped, { childcare })
	};
}

/** Frist „Steuererklärung {Jahr} abgeben“ (31.7. des Folgejahres) – einmal je Jahr */
async function ensureDeadline(familyId: string, year: number) {
	const title = `Steuererklärung ${year} abgeben`;
	const [has] = await db
		.select({ id: deadlines.id })
		.from(deadlines)
		.where(and(eq(deadlines.familyId, familyId), eq(deadlines.title, title)))
		.limit(1);
	if (has) return;
	await createDeadline(familyId, {
		title,
		icon: '🧾',
		due: taxDeadline(year),
		memberId: null,
		note: 'Belege liegen in der Steuer-Mappe.',
		leadDays: [30, 7, 1],
		repeatMonths: null
	});
}

export async function addTaxDoc(familyId: string, memberId: string, form: FormData) {
	const year = Number(raw(form, 'year'));
	validYear(year);
	const category = raw(form, 'category');
	if (!isTaxCategory(category)) throw new FormError('Bitte eine Kategorie wählen.', 'category');
	const file = form.get('file');
	if (!(file instanceof File) || file.size === 0)
		throw new FormError('Bitte eine Datei wählen.', 'file');
	if (!(TAX_TYPES as readonly string[]).includes(file.type)) {
		throw new FormError('Bitte ein PDF oder Foto (JPEG, PNG, WebP) hochladen.', 'file');
	}
	if (file.size > MAX_TAX_BYTES) throw new FormError('Die Datei ist größer als 10 MB.', 'file');
	const title =
		str(form, 'title', { label: 'Bezeichnung', max: 80, optional: true }) ||
		file.name.replace(/\.[a-z0-9]+$/i, '').slice(0, 80) ||
		'Beleg';
	const [{ count }] = await db
		.select({ count: sql<number>`count(*)::int` })
		.from(taxDocs)
		.where(eq(taxDocs.familyId, familyId));
	if (count >= MAX_TAX_DOCS)
		throw new FormError('Die Steuer-Mappe ist voll. Bitte alte Jahre aufräumen.');
	await db.insert(taxDocs).values({
		familyId,
		year,
		category,
		title,
		mime: file.type,
		size: file.size,
		data: Buffer.from(await file.arrayBuffer()),
		addedBy: memberId
	});
	await ensureDeadline(familyId, year);
	publish(familyId, 'orga');
}

export async function toggleSkip(familyId: string, year: number, category: string) {
	validYear(year);
	if (!isTaxCategory(category)) throw new FormError('Unbekannte Kategorie.');
	const gone = await db
		.delete(taxSkips)
		.where(
			and(eq(taxSkips.familyId, familyId), eq(taxSkips.year, year), eq(taxSkips.category, category))
		)
		.returning();
	if (!gone.length) await db.insert(taxSkips).values({ familyId, year, category });
	publish(familyId, 'orga');
}

export async function removeTaxDoc(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	await db.delete(taxDocs).where(and(eq(taxDocs.id, id), eq(taxDocs.familyId, familyId)));
	publish(familyId, 'orga');
}

export async function getTaxFile(familyId: string, id: string) {
	if (!UUID.test(id)) return null;
	const [f] = await db
		.select({ data: taxDocs.data, mime: taxDocs.mime, title: taxDocs.title })
		.from(taxDocs)
		.where(and(eq(taxDocs.id, id), eq(taxDocs.familyId, familyId)));
	return f ?? null;
}
