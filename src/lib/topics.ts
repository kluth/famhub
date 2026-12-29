/**
 * „Themen, die … beschäftigen“ (P13): aus den Wissensfragen eines Kindes die häufigsten
 * Themen. Deutsche Hauptwörter sind großgeschrieben – das reicht ohne KI für einen Rückblick.
 */

export const QUESTION_MAX = 200;
/** So lange bleiben die Fragen gespeichert */
export const KEEP_DAYS = 56;
/** Der Rückblick zeigt diese Zeitspanne */
export const REVIEW_DAYS = 28;

const STOP = new Set([
	'Ich',
	'Du',
	'Er',
	'Sie',
	'Es',
	'Wir',
	'Ihr',
	'Mama',
	'Papa',
	'Oma',
	'Opa',
	'Leute',
	'Menschen',
	'Mensch',
	'Ding',
	'Dinge',
	'Sachen',
	'Sache',
	'Frage',
	'Fragen',
	'Welt',
	'Tag',
	'Jahr',
	'Jahre',
	'Zeit',
	'FamHub'
]);

/** Themen-Wörter einer Frage: großgeschrieben, nicht am Satzanfang, keine Namen */
export function topicWords(question: string, names: string[] = []): string[] {
	const own = new Set(names.map((n) => n.toLocaleLowerCase('de-DE')));
	const words = question.match(/[\p{L}][\p{L}-]*/gu) ?? [];
	const out: string[] = [];
	words.forEach((w, i) => {
		if (i === 0) return;
		if (!/^\p{Lu}/u.test(w) || w.length < 3) return;
		if (STOP.has(w) || own.has(w.toLocaleLowerCase('de-DE'))) return;
		if (!out.includes(w)) out.push(w);
	});
	return out;
}

/** Häufigste Themen (je Frage zählt ein Wort einmal), höchstens `limit` */
export function topicsOf(
	questions: string[],
	names: string[] = [],
	limit = 8
): { topic: string; count: number }[] {
	const counts: Record<string, number> = {};
	const order: string[] = [];
	for (const q of questions) {
		for (const w of topicWords(q, names)) {
			if (!(w in counts)) {
				counts[w] = 0;
				order.push(w);
			}
			counts[w]++;
		}
	}
	return order
		.map((topic) => ({ topic, count: counts[topic] }))
		.toSorted((a, b) => b.count - a.count)
		.slice(0, limit);
}
