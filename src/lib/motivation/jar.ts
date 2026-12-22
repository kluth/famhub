/**
 * Familien-Glas: ein gemeinsames Ziel aller. Jede erledigte Aufgabe wirft ihre Punkte
 * zusätzlich ins Glas – den Kindern wird nichts abgezogen.
 */

export const JAR_ICONS = ['🍕', '🎢', '🏊', '🎬', '🍦', '🎳', '🏕️', '🦁', '🎮', '🧁', '🎁', '🚲'];
export const JAR_TITLE_MAX = 60;
export const JAR_GOAL_MIN = 20;
export const JAR_GOAL_MAX = 10_000;
/** Mehr Murmeln zeichnet das Glas nicht – sonst wird es unruhig */
export const JAR_MARBLES = 42;

export type JarLike = { goal: number; progress: number };

export function jarShare(jar: JarLike): number {
	if (jar.goal <= 0) return 0;
	return Math.min(1, Math.max(0, jar.progress / jar.goal));
}

export function jarPercent(jar: JarLike): number {
	return Math.floor(jarShare(jar) * 100);
}

export function isFull(jar: JarLike): boolean {
	return jar.goal > 0 && jar.progress >= jar.goal;
}

export function jarText(jar: JarLike): string {
	const left = jar.goal - jar.progress;
	return left <= 0 ? 'Voll!' : `noch ${left} ${left === 1 ? 'Punkt' : 'Punkte'}`;
}

/** Murmeln von unten nach oben, Reihe für Reihe – im Glas etwas schmaler oben */
export function marbles(jar: JarLike, max = JAR_MARBLES): { x: number; y: number; tone: number }[] {
	const count = Math.round(jarShare(jar) * max);
	const perRow = 6;
	const out: { x: number; y: number; tone: number }[] = [];
	for (let i = 0; i < count; i++) {
		const row = Math.floor(i / perRow);
		const col = i % perRow;
		// Jede zweite Reihe versetzt, damit es nach Schüttung aussieht
		out.push({
			x: 20 + col * 11 + (row % 2 === 0 ? 0 : 4),
			y: 112 - row * 10.5,
			tone: (i * 7 + row * 3) % 5
		});
	}
	return out;
}

export function fullNotice(title: string, icon: string) {
	return {
		title: `${icon} Das Familien-Glas ist voll!`,
		body: `Ihr habt es zusammen geschafft: ${title}. Viel Spaß!`
	};
}

/** Für Sprache und Startseite */
export function jarSentence(jar: JarLike & { title: string }): string {
	if (isFull(jar)) return `Das Familien-Glas ist voll! Es gibt ${jar.title}.`;
	const left = jar.goal - jar.progress;
	return `Im Familien-Glas sind ${jar.progress} von ${jar.goal} Punkten. Noch ${left} bis ${jar.title}.`;
}
