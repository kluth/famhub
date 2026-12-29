/**
 * Lernheft (P18): Noten und Lernnotizen führt das Kind selbst und teilt sie selbst. Nie in der
 * Familienansicht, nie am Tablet, nie im KI-Kontext. Reine Logik.
 */

export const LEARN_KINDS = [
	{ value: 'grade', label: 'Note' },
	{ value: 'note', label: 'Lernnotiz' }
] as const;
export type LearnKind = (typeof LEARN_KINDS)[number]['value'];

export function isLearnKind(v: string): v is LearnKind {
	return LEARN_KINDS.some((k) => k.value === v);
}

/**
 * Schulnote als Zahl: „1“ … „6“, mit „+“ (−0,25) oder „-“ (+0,25), auch „2,5“. Punkte der
 * Oberstufe („13 P“, „13 Punkte“) als Punkte. null, wenn es keine Note ist.
 */
export function gradeValue(text: string): { scale: 'grade' | 'points'; value: number } | null {
	const t = text.trim().toLowerCase().replace(',', '.');
	const points = /^(\d{1,2})\s*(p|pkt|punkte?)$/.exec(t);
	if (points) {
		const n = Number(points[1]);
		return n <= 15 ? { scale: 'points', value: n } : null;
	}
	const m = /^([1-6](?:\.\d{1,2})?)\s*([+-])?$/.exec(t);
	if (!m) return null;
	let v = Number(m[1]);
	if (m[2] === '+') v -= 0.25;
	if (m[2] === '-') v += 0.25;
	return v >= 0.75 && v <= 6 ? { scale: 'grade', value: v } : null;
}

/** Schnitt je Fach (nur Noten derselben Skala), auf zwei Stellen */
export function averages(
	entries: { subject: string; grade: string | null }[]
): { subject: string; average: number; scale: 'grade' | 'points'; count: number }[] {
	const by = new Map<string, { scale: 'grade' | 'points'; values: number[] }>();
	for (const e of entries) {
		const g = e.grade ? gradeValue(e.grade) : null;
		if (!g) continue;
		const key = `${e.subject.trim().toLowerCase()}|${g.scale}`;
		const list = by.get(key) ?? { scale: g.scale, values: [] };
		list.values.push(g.value);
		by.set(key, list);
	}
	return [...by.entries()]
		.map(([key, { scale, values }]) => ({
			subject: entries.find((e) => e.subject.trim().toLowerCase() === key.split('|')[0])!.subject,
			scale,
			count: values.length,
			average: Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 100) / 100
		}))
		.sort((a, b) => a.subject.localeCompare(b.subject, 'de'));
}
