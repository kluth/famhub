/**
 * Kleidergrößen je Kind mit Verlauf (P21c): „Ben hat jetzt Schuhgröße 32“ – auch Oma (Gast)
 * kann nachsehen, bevor sie etwas kauft.
 */

export const SIZE_KINDS = {
	clothes: {
		label: 'Kleidung',
		icon: '👕',
		words: ['kleidergroesse', 'kleidung', 'konfektion', 'groesse']
	},
	shoes: { label: 'Schuhe', icon: '👟', words: ['schuhgroesse', 'schuhe', 'schuh'] },
	pants: { label: 'Hose', icon: '👖', words: ['hosengroesse', 'hose', 'hosen'] },
	head: { label: 'Kopf (Mütze/Helm)', icon: '🧢', words: ['kopfumfang', 'muetze', 'helm', 'kopf'] },
	height: {
		label: 'Körpergröße',
		icon: '📏',
		words: ['koerpergroesse', 'gross', 'zentimeter', 'cm']
	}
} as const;
export type SizeKind = keyof typeof SIZE_KINDS;
export const SIZE_VALUE_MAX = 20;

export function isSizeKind(v: string): v is SizeKind {
	return Object.hasOwn(SIZE_KINDS, v);
}

/** Welche Größe ist gemeint? Spezifischere Wörter gewinnen (Schuhgröße vor Größe) */
export function sizeKindIn(words: string[]): SizeKind | null {
	const order: SizeKind[] = ['shoes', 'pants', 'head', 'height', 'clothes'];
	return order.find((k) => SIZE_KINDS[k].words.some((w) => words.includes(w))) ?? null;
}

/** Größe aus gesprochenem Text: „32“, „134/140“, „134 140“, „S“, „XL“ */
export function sizeValueIn(words: string[]): string | null {
	const nums = words.filter((w) => /^\d{1,3}$/.test(w));
	if (nums.length >= 2 && Number(nums[1]) - Number(nums[0]) === 6) return `${nums[0]}/${nums[1]}`;
	if (nums.length) return nums[0];
	const letter = words.find((w) => /^(xxs|xs|s|m|l|xl|xxl)$/.test(w));
	return letter ? letter.toUpperCase() : null;
}

export type SizeEntry = { kind: string; value: string; day: string };

/** Aktuelle Größe je Art (neueste zuerst in `entries`) */
export function currentSizes(entries: SizeEntry[]): Partial<Record<SizeKind, SizeEntry>> {
	const out: Partial<Record<SizeKind, SizeEntry>> = {};
	for (const e of entries) if (isSizeKind(e.kind) && !out[e.kind]) out[e.kind] = e;
	return out;
}

const dm = (day: string) =>
	`${Number(day.slice(8, 10))}.${Number(day.slice(5, 7))}.${day.slice(0, 4)}`;

/** „Ben: Kleidung 134/140, Schuhe 32 (seit 3.10.2026).“ */
export function sizesSpeech(
	name: string,
	entries: SizeEntry[],
	only: SizeKind | null = null
): string {
	const now = currentSizes(entries);
	const kinds = (Object.keys(SIZE_KINDS) as SizeKind[]).filter(
		(k) => now[k] && (!only || k === only)
	);
	if (!kinds.length) {
		return only
			? `Für ${name} ist noch keine ${SIZE_KINDS[only].label}-Größe eingetragen.`
			: `Für ${name} sind noch keine Größen eingetragen.`;
	}
	const parts = kinds.map((k) => {
		const e = now[k];
		const unit = k === 'height' || k === 'head' ? ' Zentimeter' : '';
		return `${SIZE_KINDS[k].label} ${e?.value}${unit} (seit ${dm(e?.day ?? '')})`;
	});
	return `${name}: ${parts.join(', ')}.`;
}
