import { describe, expect, it } from 'vitest';
import { concat, downsample, encodeWav, Endpointer, NoiseFloor, RingBuffer, rms } from './audio';
import { listJoin, pointsWords, sleepsUntil, speakable, timeWords } from './say';

describe('Audio', () => {
	it('rms', () => {
		expect(rms(new Float32Array([0.5, -0.5]))).toBeCloseTo(0.5);
		expect(rms(new Float32Array(0))).toBe(0);
	});

	it('rechnet herunter', () => {
		const out = downsample(new Float32Array(48000).fill(0.25), 48000);
		expect(out.length).toBe(16000);
		expect(out[100]).toBeCloseTo(0.25);
	});

	it('schreibt einen WAV-Kopf', () => {
		const buf = encodeWav(new Float32Array([0, 1, -1]));
		const view = new DataView(buf);
		expect(String.fromCharCode(...new Uint8Array(buf.slice(0, 4)))).toBe('RIFF');
		expect(view.getUint32(24, true)).toBe(16000);
		expect(view.getUint32(40, true)).toBe(6);
		expect(view.getInt16(46, true)).toBe(0x7fff);
		expect(view.getInt16(48, true)).toBe(-0x8000);
	});

	it('Ringpuffer hält den Vorlauf', () => {
		const ring = new RingBuffer(10);
		for (let i = 0; i < 6; i++) ring.push(new Float32Array(4).fill(i));
		const tail = concat(ring.tail(8));
		expect(tail.length).toBe(8);
		expect(tail[0]).toBe(4);
		expect(tail[7]).toBe(5);
	});

	it('Grundrauschen', () => {
		const noise = new NoiseFloor();
		for (let i = 0; i < 50; i++) noise.update(0.002);
		expect(noise.isSpeech(0.002)).toBe(false);
		expect(noise.isSpeech(0.05)).toBe(true);
	});

	it('erkennt das Satzende', () => {
		const ep = new Endpointer();
		expect(ep.push(false, 500)).toBe('waiting');
		expect(ep.push(true, 300)).toBe('speaking');
		expect(ep.push(false, 600)).toBe('speaking');
		expect(ep.push(false, 600)).toBe('done');
	});

	it('bricht ohne Sprache ab', () => {
		const ep = new Endpointer();
		let state = ep.state;
		for (let i = 0; i < 70; i++) state = ep.push(false, 100);
		expect(state).toBe('timeout');
	});

	it('begrenzt lange Aufnahmen', () => {
		const ep = new Endpointer();
		let state = ep.state;
		for (let i = 0; i < 130; i++) state = ep.push(true, 100);
		expect(state).toBe('done');
	});

	it('kurzer Rest nach dem Aktivierungswort reicht', () => {
		const ep = new Endpointer();
		ep.push(true, 170);
		expect(ep.push(false, 1200)).toBe('done');
	});
});

describe('Antworten', () => {
	it('listJoin', () => {
		expect(listJoin(['A'])).toBe('A');
		expect(listJoin(['A', 'B', 'C'])).toBe('A, B und C');
		expect(listJoin(['A', 'B'], 'oder')).toBe('A oder B');
	});
	it('Zeit und Punkte', () => {
		expect(timeWords('08:00')).toBe('8 Uhr');
		expect(timeWords('15:30')).toBe('15 Uhr 30');
		expect(pointsWords(1)).toBe('einen Punkt');
		expect(pointsWords(5)).toBe('5 Punkte');
	});
	it('Countdown', () => {
		expect(sleepsUntil(0, 'Weihnachten', '2026-12-24')).toBe('Heute ist Weihnachten!');
		expect(sleepsUntil(3, 'Weihnachten', '2026-12-24')).toBe(
			'Noch 3-mal schlafen bis Weihnachten. Das ist am 24. Dezember.'
		);
		expect(sleepsUntil(28, 'Ostern', '2027-03-28')).toContain('ungefähr 4 Wochen');
	});
	it('entfernt Emojis', () => {
		expect(speakable('Heute gibt es 🍝 Spaghetti ❤️')).toBe('Heute gibt es Spaghetti');
	});
});
