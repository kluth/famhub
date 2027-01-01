/**
 * Moderator-Stimme am Tablet/Fernseher: zuerst die Stimme des Servers (Piper oder ElevenLabs,
 * mit Zwischenspeicher), sonst die Vorlese-Funktion von Fully Kiosk, sonst die des Browsers.
 * Ein neuer Satz unterbricht den alten – die Show wartet auf niemanden.
 */

type Fully = {
	textToSpeech?: (text: string, locale: string) => void;
	stopTextToSpeech?: () => void;
};

let current: HTMLAudioElement | null = null;
let generation = 0;

export function stopAnnouncer() {
	generation++;
	current?.pause();
	current = null;
	const fully = (window as unknown as { fully?: Fully }).fully;
	fully?.stopTextToSpeech?.();
	if ('speechSynthesis' in window) speechSynthesis.cancel();
}

export async function announce(text: string, hooks: { start?: () => void; end?: () => void } = {}) {
	stopAnnouncer();
	const mine = generation;
	const estimate = 900 + text.length * 65;
	hooks.start?.();
	try {
		const res = await fetch('/kiosk/voice/speech', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ text }),
			signal: AbortSignal.timeout(8000)
		}).catch(() => null);
		if (mine !== generation) return;
		if (res?.status === 200) {
			const url = URL.createObjectURL(await res.blob());
			if (mine !== generation) return URL.revokeObjectURL(url);
			const audio = new Audio(url);
			current = audio;
			await new Promise<void>((resolve) => {
				audio.onended = () => resolve();
				audio.onerror = () => resolve();
				setTimeout(resolve, 30_000);
				audio.play().catch(() => resolve());
			});
			URL.revokeObjectURL(url);
			return;
		}
		const fully = (window as unknown as { fully?: Fully }).fully;
		if (fully?.textToSpeech) {
			fully.textToSpeech(text, 'de_DE');
			await new Promise((r) => setTimeout(r, estimate));
			return;
		}
		if ('speechSynthesis' in window) {
			await new Promise<void>((resolve) => {
				const u = new SpeechSynthesisUtterance(text);
				u.lang = 'de-DE';
				const voice = speechSynthesis
					.getVoices()
					.find((v) => v.lang.toLowerCase().startsWith('de'));
				if (voice) u.voice = voice;
				u.rate = 1.05;
				u.pitch = 1.1;
				u.onend = () => resolve();
				u.onerror = () => resolve();
				setTimeout(resolve, estimate * 2);
				speechSynthesis.speak(u);
			});
		}
	} finally {
		if (mine === generation) hooks.end?.();
	}
}
