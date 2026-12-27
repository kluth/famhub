import { Readable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { forOlderServers, olderServerLine } from './dump-compat';

async function run(chunks: Buffer[]) {
	let out = '';
	for await (const part of Readable.from(chunks).pipe(forOlderServers())) out += String(part);
	return out;
}

describe('Sicherung für ältere Server', () => {
	it('erkennt die neuen Zeilen', () => {
		expect(olderServerLine('SET transaction_timeout = 0;')).toBe(true);
		expect(olderServerLine('\\restrict abc123')).toBe(true);
		expect(olderServerLine('\\unrestrict abc123')).toBe(true);
		expect(olderServerLine('SET statement_timeout = 0;')).toBe(false);
		expect(olderServerLine("INSERT INTO x VALUES ('\\restrict ');")).toBe(false);
	});

	it('filtert über Blockgrenzen und lässt Umlaute heil', async () => {
		const text =
			'\\restrict k\nSET statement_timeout = 0;\nSET transaction_timeout = 0;\nCOPY t (n) FROM stdin;\nMüller\n\\.\n\\unrestrict k';
		const bytes = Buffer.from(text);
		// mitten im ü und mitten in der transaction_timeout-Zeile teilen
		const cut1 = bytes.indexOf(Buffer.from('ü')) + 1;
		const cut2 = bytes.indexOf(Buffer.from('transaction')) + 4;
		const chunks = [bytes.subarray(0, cut2), bytes.subarray(cut2, cut1), bytes.subarray(cut1)];
		expect(await run(chunks)).toBe(
			'SET statement_timeout = 0;\nCOPY t (n) FROM stdin;\nMüller\n\\.\n'
		);
	});
});
