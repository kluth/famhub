/**
 * Übergabe und Haussitter (P16): was steht an welchem Tag an – ohne Datenbank, gut testbar.
 */
import { addDays } from './chores/schedule.js';

/** Feste Aufgaben für den Haussitter; eigene Aufgaben kommen als freier Text dazu */
export const SITTER_TASKS = {
	water: { icon: '🌱', label: 'Blumen gießen' },
	bins: { icon: '🗑️', label: 'Tonnen raus und wieder rein' },
	mail: { icon: '📬', label: 'Briefkasten leeren' },
	pet: { icon: '🐱', label: 'Tier füttern' }
} as const;
export type SitterTaskKey = keyof typeof SITTER_TASKS;

export function isSitterTask(v: unknown): v is SitterTaskKey {
	return typeof v === 'string' && Object.hasOwn(SITTER_TASKS, v);
}

/** Höchstens so lange gilt ein Link */
export const MAX_LINK_DAYS = 31;
/** Eigene Aufgaben: höchstens so viele, je so lang */
export const MAX_CUSTOM_TASKS = 4;
export const CUSTOM_TASK_MAX = 50;

export type SitterTodo = { key: string; icon: string; label: string; detail: string | null };

/**
 * Was der Haussitter an `day` tun soll. Gießen jeden zweiten Tag ab dem ersten, Briefkasten und
 * Tier täglich, Tonnen nur am Abend vor der Abholung („raus“) und am Abholtag („wieder rein“).
 * Eigene Aufgaben (`custom:…`) täglich.
 */
export function sitterTodos(
	day: string,
	from: string,
	tasks: string[],
	pickups: { date: string; label: string }[]
): SitterTodo[] {
	const out: SitterTodo[] = [];
	const index = Math.round((Date.parse(day) - Date.parse(from)) / 86_400_000);
	for (const t of tasks) {
		if (t === 'water') {
			if (index % 2 === 0) out.push({ key: t, ...SITTER_TASKS.water, detail: null });
		} else if (t === 'bins') {
			const tomorrow = pickups.filter((p) => p.date === addDays(day, 1)).map((p) => p.label);
			const today = pickups.filter((p) => p.date === day).map((p) => p.label);
			if (tomorrow.length) {
				out.push({
					key: 'bins-out',
					icon: '🗑️',
					label: 'Tonne heute Abend rausstellen',
					detail: tomorrow.join(', ')
				});
			}
			if (today.length) {
				out.push({
					key: 'bins-in',
					icon: '🗑️',
					label: 'Tonne wieder reinholen',
					detail: today.join(', ')
				});
			}
		} else if (isSitterTask(t)) {
			out.push({ key: t, ...SITTER_TASKS[t], detail: null });
		} else if (t.startsWith('custom:')) {
			out.push({ key: t, icon: '✅', label: t.slice(7), detail: null });
		}
	}
	return out;
}

/** Bilder, die der Haussitter hochladen darf (Magic Bytes, nicht der Dateiname) */
export function imageMime(bytes: Uint8Array): string | null {
	if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
	if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47)
		return 'image/png';
	if (
		bytes[0] === 0x52 &&
		bytes[1] === 0x49 &&
		bytes[2] === 0x46 &&
		bytes[3] === 0x46 &&
		bytes[8] === 0x57 &&
		bytes[9] === 0x45 &&
		bytes[10] === 0x42 &&
		bytes[11] === 0x50
	)
		return 'image/webp';
	return null;
}

/** Fotos vom Haussitter: höchstens so groß */
export const SITTER_PHOTO_MAX = 4 * 1024 * 1024;
