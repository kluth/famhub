/** Sicherungen eines neueren pg_dump auf einem älteren Postgres zurückspielbar halten */
import { Transform } from 'node:stream';
import { StringDecoder } from 'node:string_decoder';

/**
 * Zeilen, die ein neueres pg_dump schreibt, ein älterer Server beim Zurückspielen aber nicht
 * kennt (`SET transaction_timeout` ab 17, `\restrict` ab 17.6/16.10). Mit ON_ERROR_STOP würde
 * das Zurückspielen sonst gleich am Anfang abbrechen.
 */
export function olderServerLine(line: string) {
	return /^SET transaction_timeout = /.test(line) || /^\\(un)?restrict /.test(line);
}

/** Entfernt solche Zeilen aus dem Datenstrom; Zeilen dürfen über Blockgrenzen gehen */
export function forOlderServers() {
	let rest = '';
	// Mehrbyte-Zeichen dürfen auf zwei Blöcke verteilt sein
	const decoder = new StringDecoder('utf8');
	const keep = (lines: string[]) =>
		lines
			.filter((l) => !olderServerLine(l))
			.map((l) => l + '\n')
			.join('');
	return new Transform({
		transform(chunk: Buffer, _enc, done) {
			const lines = (rest + decoder.write(chunk)).split('\n');
			rest = lines.pop() ?? '';
			done(null, keep(lines));
		},
		flush(done) {
			const last = rest + decoder.end();
			done(null, last && !olderServerLine(last) ? last : '');
		}
	});
}
