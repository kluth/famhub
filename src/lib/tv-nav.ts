/**
 * Bedienung ohne Touch (Fernseher): Fokus mit den Pfeiltasten zum nächsten Knopf in der
 * Richtung, OK drückt ihn. Nur im Browser – die Rechnung steckt in #lib/tv (nextInDirection).
 */
import { nextInDirection, type Direction } from './tv.js';

const FOCUSABLE =
	'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

/** Offener Dialog zuerst – sonst springt der Fokus hinter ihn */
function scope(): ParentNode {
	const dialogs = [
		...document.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"], dialog[open]')
	].filter((d) => d.getClientRects().length > 0);
	return dialogs.at(-1) ?? document;
}

function visible(el: HTMLElement) {
	if (el.closest('[inert], [aria-hidden="true"]')) return false;
	const r = el.getBoundingClientRect();
	return r.width > 0 && r.height > 0;
}

export function focusables(): HTMLElement[] {
	return [...scope().querySelectorAll<HTMLElement>(FOCUSABLE)].filter(visible);
}

const box = (el: HTMLElement) => {
	const r = el.getBoundingClientRect();
	return { x: r.left, y: r.top, w: r.width, h: r.height };
};

/** Pfeiltaste: zum nächsten Bedienelement in der Richtung; ohne Fokus zum ersten im Inhalt */
export function moveFocus(dir: Direction): boolean {
	const all = focusables();
	if (!all.length) return false;
	const current = document.activeElement as HTMLElement | null;
	if (!current || current === document.body || !all.includes(current)) {
		const main = all.find((el) => el.closest('main')) ?? all[0];
		main.focus();
		return true;
	}
	const others = all.filter((el) => el !== current);
	const i = nextInDirection(box(current), others.map(box), dir);
	if (i < 0) return false;
	others[i].focus();
	others[i].scrollIntoView({ block: 'nearest', inline: 'nearest' });
	return true;
}

/** OK-Taste: das fokussierte Element drücken (oder erst eines wählen) */
export function pressOk() {
	const current = document.activeElement as HTMLElement | null;
	if (!current || current === document.body) return moveFocus('down');
	current.click();
	return true;
}

/** Ziffer auf der Fernbedienung: n-te Kachel der Startseite öffnen */
export function openTile(n: number): boolean {
	const tiles = [...document.querySelectorAll<HTMLElement>('main .tile')].filter(visible);
	const tile = tiles[n - 1];
	if (!tile) return false;
	const target = tile.matches(FOCUSABLE) ? tile : tile.querySelector<HTMLElement>(FOCUSABLE);
	if (!target) return false;
	target.focus();
	target.click();
	return true;
}

/** Ist gerade ein Dialog offen? Dann schließt Zurück ihn statt die Seite zu wechseln */
export function dialogOpen() {
	return scope() !== document;
}

/** Tippt man gerade in ein Feld, gehören die Tasten dem Feld */
export function typing(target: EventTarget | null) {
	const el = target as HTMLElement | null;
	return (
		!!el &&
		(el.isContentEditable ||
			el.tagName === 'TEXTAREA' ||
			el.tagName === 'SELECT' ||
			(el.tagName === 'INPUT' &&
				!['checkbox', 'radio', 'button', 'submit'].includes((el as HTMLInputElement).type)))
	);
}

/** Zurück-Taste im Dialog: dessen Schließen-/Abbrechen-Knopf drücken */
export function closeDialog(): boolean {
	const s = scope();
	if (s === document) return false;
	const buttons = [...s.querySelectorAll<HTMLElement>('button')].filter(visible);
	const close = buttons.find((b) =>
		/^(schließen|abbrechen|später|nein|zurück|fertig|weg|x)\b/i.test(
			(b.getAttribute('aria-label') || b.textContent || '').trim()
		)
	);
	close?.click();
	return !!close;
}
