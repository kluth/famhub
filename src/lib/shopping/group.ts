import { categoryInfo, normalizeOrder } from './categories';

/** Gruppiert offene Artikel nach Kategorie in Gang-Reihenfolge; abgehakte separat (neueste zuerst). */
export function groupItems<
	T extends { category: string; checked: boolean; checkedAt: Date | null; name: string }
>(items: T[], order: string[] | null | undefined) {
	const keys = normalizeOrder(order);
	const groups = keys
		.map((key) => ({
			...categoryInfo(key),
			items: items
				.filter(
					(i) =>
						!i.checked &&
						(i.category === key || (key === 'sonstiges' && !keys.includes(i.category as never)))
				)
				.sort((a, b) => a.name.localeCompare(b.name, 'de'))
		}))
		.filter((g) => g.items.length > 0);
	const checked = items
		.filter((i) => i.checked)
		.sort((a, b) => (b.checkedAt?.getTime() ?? 0) - (a.checkedAt?.getTime() ?? 0));
	return { groups, checked };
}
