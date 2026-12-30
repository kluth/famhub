/**
 * MP3-Stücke zu einer Datei zusammenfügen: Gespeicherte Sätze einer Ansage werden so wieder zu
 * einer Antwort. MP3 besteht aus unabhängigen Frames, daher reicht Aneinanderhängen – vorher
 * fliegen Metadaten (ID3) und Kopf-Frames mit Längenangabe (Xing/Info/VBRI) raus, sonst hielte
 * ein Player die Datei für so lang wie das erste Stück.
 */

const BITRATES_V1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const BITRATES_V2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
const RATES: Record<number, number[]> = {
	3: [44100, 48000, 32000],
	2: [22050, 24000, 16000],
	0: [11025, 12000, 8000]
};

type Frame = { length: number; sideInfo: number };

/** Kopf eines MPEG-Layer-III-Frames lesen, sonst null */
export function frameAt(data: Uint8Array, at: number): Frame | null {
	if (at + 4 > data.length) return null;
	const [b0, b1, b2, b3] = [data[at], data[at + 1], data[at + 2], data[at + 3]];
	if (b0 !== 0xff || (b1 & 0xe0) !== 0xe0) return null;
	const version = (b1 >> 3) & 3; // 3 = MPEG1, 2 = MPEG2, 0 = MPEG2.5
	const layer = (b1 >> 1) & 3; // 1 = Layer III
	if (version === 1 || layer !== 1) return null;
	const bitrate = (version === 3 ? BITRATES_V1 : BITRATES_V2)[(b2 >> 4) & 15];
	const rate = RATES[version]?.[(b2 >> 2) & 3];
	if (!bitrate || !rate) return null;
	const padding = (b2 >> 1) & 1;
	const mono = ((b3 >> 6) & 3) === 3;
	const length = Math.floor(((version === 3 ? 144000 : 72000) * bitrate) / rate) + padding;
	const sideInfo = version === 3 ? (mono ? 17 : 32) : mono ? 9 : 17;
	return { length, sideInfo };
}

function tagAt(data: Uint8Array, at: number, tag: string): boolean {
	if (at + tag.length > data.length) return false;
	for (let i = 0; i < tag.length; i++) if (data[at + i] !== tag.charCodeAt(i)) return false;
	return true;
}

/** Nur die Audio-Frames: ohne ID3v2 vorn, ID3v1 hinten und ohne Xing/Info/VBRI-Kopf */
export function audioFrames(data: Uint8Array): Uint8Array {
	let start = 0;
	let end = data.length;
	if (tagAt(data, 0, 'ID3') && data.length >= 10) {
		const size = ((data[6] & 0x7f) << 21) | ((data[7] & 0x7f) << 14) | ((data[8] & 0x7f) << 7);
		start = Math.min(end, 10 + (size | (data[9] & 0x7f)) + ((data[5] & 0x10) !== 0 ? 10 : 0));
	}
	if (end - start >= 128 && tagAt(data, end - 128, 'TAG')) end -= 128;
	const first = frameAt(data, start);
	if (first) {
		const at = start + 4 + first.sideInfo;
		if (tagAt(data, at, 'Xing') || tagAt(data, at, 'Info') || tagAt(data, start + 36, 'VBRI')) {
			start = Math.min(end, start + first.length);
		}
	}
	return data.subarray(start, end);
}

/** Mehrere MP3-Dateien zu einer */
export function joinMp3(parts: Uint8Array[]): Uint8Array {
	if (parts.length === 1) return parts[0];
	const frames = parts.map(audioFrames);
	const out = new Uint8Array(frames.reduce((n, f) => n + f.length, 0));
	let at = 0;
	for (const f of frames) {
		out.set(f, at);
		at += f.length;
	}
	return out;
}
