/**
 * Schützt Eingaben, die vor der Hydration gemacht werden.
 *
 * Auf einem langsamen Tablet steht das Formular schon da, bevor das
 * JavaScript geladen ist. Beim Hydrieren setzt Svelte `value={…}` und
 * `checked={…}` aber auf den Wert vom Server zurück, und das Getippte
 * ist weg. Deshalb merken wir uns ab dem Start alles, was der Mensch
 * ändert, und spielen es nach der Hydration wieder ein. Die Ereignisse,
 * die er ausgelöst hat, feuern wir dann noch einmal, damit Svelte-State
 * und Handler mitbekommen, was ihnen vor dem Hydrieren entgangen ist.
 */

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
type Saved = { value: string } | { checked: boolean };

const SKIPPED_TYPES = new Set(['file', 'hidden', 'submit', 'button', 'reset', 'image']);

function isField(el: unknown): el is Field {
	if (el instanceof HTMLInputElement) return !SKIPPED_TYPES.has(el.type);
	return el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement;
}

function isToggle(el: Field): el is HTMLInputElement {
	return el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio');
}

function snapshot(el: Field): Saved {
	return isToggle(el) ? { checked: el.checked } : { value: el.value };
}

/** Wurde das Feld schon vom Menschen verändert (gegenüber dem HTML vom Server)? */
function isDirty(el: Field): boolean {
	if (isToggle(el)) return el.checked !== el.defaultChecked;
	if (el instanceof HTMLSelectElement) {
		return Array.from(el.options).some((o) => o.selected !== o.defaultSelected);
	}
	return el.value !== el.defaultValue;
}

let touched: Map<Field, Saved> | null = null;

function remember(event: Event) {
	const el = event.target;
	if (touched && isField(el)) touched.set(el, snapshot(el));
}

/** Vor der Hydration aufrufen (Client-Hook `init`). */
export function guardEarlyInput(root: Document = document) {
	touched = new Map();
	for (const el of root.querySelectorAll('input, textarea, select')) {
		if (isField(el) && isDirty(el)) touched.set(el, snapshot(el));
	}
	root.addEventListener('input', remember, true);
	root.addEventListener('change', remember, true);
}

/** Nach der Hydration aufrufen: stellt verlorene Eingaben wieder her. */
export function restoreEarlyInput(root: Document = document): number {
	root.removeEventListener('input', remember, true);
	root.removeEventListener('change', remember, true);
	const saved = touched;
	touched = null;
	let restored = 0;
	for (const [el, state] of saved ?? []) {
		if (!el.isConnected) continue;
		if ('checked' in state) {
			if (!isToggle(el) || el.checked === state.checked) continue;
			el.checked = state.checked;
			el.dispatchEvent(new Event('change', { bubbles: true }));
		} else {
			if (el.value === state.value) continue;
			el.value = state.value;
			const type = el instanceof HTMLSelectElement ? 'change' : 'input';
			el.dispatchEvent(new Event(type, { bubbles: true }));
		}
		restored++;
	}
	root.documentElement.dataset.hydrated = '';
	return restored;
}
