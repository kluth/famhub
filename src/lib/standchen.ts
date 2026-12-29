/**
 * Geburtstags-Ständchen am Tablet: die bekannte Melodie (gemeinfrei), mit WebAudio gespielt.
 * Ohne Aufnahme und ohne Netz – ein weicher Ton mit kurzem Ausklang.
 */

/** Ton (Name) und Länge in Schlägen */
export const MELODY: [string, number][] = [
	['G4', 0.75],
	['G4', 0.25],
	['A4', 1],
	['G4', 1],
	['C5', 1],
	['B4', 2],
	['G4', 0.75],
	['G4', 0.25],
	['A4', 1],
	['G4', 1],
	['D5', 1],
	['C5', 2],
	['G4', 0.75],
	['G4', 0.25],
	['G5', 1],
	['E5', 1],
	['C5', 1],
	['B4', 1],
	['A4', 2],
	['F5', 0.75],
	['F5', 0.25],
	['E5', 1],
	['C5', 1],
	['D5', 1],
	['C5', 2]
];

const STEPS: Record<string, number> = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };

/** Frequenz in Hz (A4 = 440) */
export function frequency(note: string): number {
	const m = /^([A-G])(\d)$/.exec(note);
	if (!m) throw new Error(`Unbekannter Ton: ${note}`);
	const semis = STEPS[m[1]] + (Number(m[2]) - 4) * 12;
	return 440 * 2 ** (semis / 12);
}

/** Gesamtdauer in Sekunden bei `bpm` */
export function melodySeconds(bpm = 100): number {
	return (MELODY.reduce((sum, [, beats]) => sum + beats, 0) * 60) / bpm;
}

/** Spielt die Melodie; gibt eine Funktion zum Anhalten zurück */
export function playStandchen(bpm = 100): () => void {
	const ctx = new AudioContext();
	const beat = 60 / bpm;
	let at = ctx.currentTime + 0.1;
	for (const [note, beats] of MELODY) {
		const osc = ctx.createOscillator();
		const gain = ctx.createGain();
		osc.type = 'triangle';
		osc.frequency.value = frequency(note);
		const len = beats * beat;
		gain.gain.setValueAtTime(0, at);
		gain.gain.linearRampToValueAtTime(0.25, at + 0.02);
		gain.gain.exponentialRampToValueAtTime(0.001, at + len * 0.95);
		osc.connect(gain).connect(ctx.destination);
		osc.start(at);
		osc.stop(at + len);
		at += len;
	}
	const done = setTimeout(() => void ctx.close(), (at - ctx.currentTime + 0.5) * 1000);
	return () => {
		clearTimeout(done);
		void ctx.close();
	};
}
