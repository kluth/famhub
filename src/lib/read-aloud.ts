/**
 * Vorlesen am Tablet (P12) – ohne Server, mit der Stimme des Geräts (Fully Kiosk oder Browser).
 * Für Kinder, die noch nicht lesen: was sie antippen, sagt das Tablet laut.
 */
import { readable } from './motivation/kids.js';

type Fully = { textToSpeech?: (text: string, locale: string) => void };

export function speakLocal(text: string, volume = 1) {
	const say = readable(text);
	if (!say || typeof window === 'undefined') return;
	const fully = (window as unknown as { fully?: Fully }).fully;
	if (fully?.textToSpeech) return fully.textToSpeech(say, 'de_DE');
	if (!('speechSynthesis' in window)) return;
	const u = new SpeechSynthesisUtterance(say);
	u.lang = 'de-DE';
	u.volume = volume;
	u.rate = 0.9;
	speechSynthesis.cancel();
	speechSynthesis.speak(u);
}

/** Was ein angetipptes Element sagt: eigener Vorlesetext, sonst Beschriftung oder Text */
export function labelOf(target: EventTarget | null): string | null {
	if (!(target instanceof Element)) return null;
	const el = target.closest<HTMLElement>(
		'[data-say], button, a, [role="button"], [role="option"], [role="tab"], label, h1, h2, h3'
	);
	if (!el || el.closest('[data-no-say]')) return null;
	return (
		(el.dataset.say ??
			el.getAttribute('aria-label') ??
			(el.innerText || el.textContent || '').trim()) ||
		null
	);
}
