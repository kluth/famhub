/**
 * Kochassistent (P10): Schritt für Schritt per Sprache, Mengen für die gewählten Portionen,
 * Timer je Schritt, und im Kinder-Kochmodus Ofen- und Messer-Schritte nur mit Erwachsenem.
 */
import { fold } from '#lib/voice/text.js';
import { formatQuantity, type Ingredient } from '#lib/recipes/quantity.js';

export type StepDanger = 'oven' | 'knife' | 'stove';

export const DANGER_LABELS: Record<StepDanger, string> = {
	oven: 'Backofen',
	knife: 'scharfes Messer',
	stove: 'heißer Herd'
};

const DANGER: [StepDanger, RegExp][] = [
	['oven', /(back)?ofen|grill|ofengrad|°c|umluft|oberhitze|unterhitze|backblech|oven|bake/],
	['knife', /messer|schneid|hack|wuerfel|wurfel|schael|reib|knife|chop|slice|dice|cut/],
	[
		'stove',
		/frittier|kochend|heisse[ns]? (oel|fett|wasser)|anbrat|braten|pfanne|siede|abgiess|abgieß|fry|boil/
	]
];

/** Ist der Schritt gefährlich (Ofen, Messer, heißer Herd)? */
export function stepDanger(text: string): StepDanger | null {
	const t = text
		.toLocaleLowerCase('de-DE')
		.replace(/ä/g, 'ae')
		.replace(/ö/g, 'oe')
		.replace(/ü/g, 'ue')
		.replace(/ß/g, 'ss');
	return DANGER.find(([, re]) => re.test(t))?.[0] ?? null;
}

/** Wartezeit im Schritt („20 Minuten backen“, „10–15 Min.“, „1 Stunde“) in Minuten, sonst null */
export function stepMinutes(text: string): number | null {
	const m = text.match(
		/(\d+(?:[,.]\d+)?)(?:\s*(?:-|–|bis)\s*(\d+(?:[,.]\d+)?))?\s*(stunden?|std\.?|minuten|min\.?|hours?|minutes?|mins?)\b/i
	);
	if (!m) return null;
	const n = Number((m[2] ?? m[1]).replace(',', '.'));
	if (!Number.isFinite(n) || n <= 0) return null;
	const minutes = /^(stunde|std|hour)/i.test(m[3]) ? n * 60 : n;
	return minutes >= 1 && minutes <= 240 ? Math.round(minutes) : null;
}

/** „Wie viel Mehl?“ → „750 g Mehl.“ (für die gewählten Portionen) */
export function amountAnswer(ingredients: Ingredient[], query: string, portions: number): string {
	const q = query
		.split(/\s+/)
		.map(fold)
		.filter((w) => w.length > 2);
	const hits = ingredients.filter((ing) => {
		const name = fold(ing.name);
		return q.some((w) => name.includes(w.slice(0, Math.max(4, w.length - 2))) || w.includes(name));
	});
	if (!hits.length) return `${query} steht nicht in den Zutaten.`;
	const text = hits
		.map((ing) => [formatQuantity(ing.amount, ing.unit), ing.name].filter(Boolean).join(' '))
		.join(', ');
	return `Für ${portions} ${portions === 1 ? 'Portion' : 'Portionen'}: ${text}.`;
}

export type CookView = {
	step: number;
	total: number;
	text: string;
	danger: StepDanger | null;
	/** Kinder-Kochmodus: gefährlicher Schritt noch ohne Erwachsenen */
	locked: boolean;
	minutes: number | null;
};

export function cookView(
	steps: string[],
	step: number,
	kids: boolean,
	approved: number[]
): CookView {
	const i = Math.max(0, Math.min(step, steps.length - 1));
	const text = steps[i] ?? '';
	const danger = stepDanger(text);
	return {
		step: i,
		total: steps.length,
		text,
		danger,
		locked: kids && !!danger && !approved.includes(i),
		minutes: stepMinutes(text)
	};
}

/** Was das Tablet zu einem Schritt sagt */
export function stepSpeech(v: CookView): string {
	const head = `Schritt ${v.step + 1} von ${v.total}`;
	if (v.locked && v.danger) {
		return `${head}: Hier ist ein ${DANGER_LABELS[v.danger]} im Spiel – hol bitte einen Erwachsenen. Der sagt dann „Ich helfe“.`;
	}
	const timer = v.minutes ? ` Sag „Timer ${v.minutes} Minuten“, wenn es losgeht.` : '';
	const last = v.step === v.total - 1 ? ' Das ist der letzte Schritt.' : '';
	return `${head}: ${v.text}${timer}${last}`;
}
