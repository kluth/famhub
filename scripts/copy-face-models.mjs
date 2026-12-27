// Kopiert die Modelle der Gesichtserkennung (Human) nach static/models/face/,
// damit der Server sie ausliefert. Läuft vor `vite dev` und `vite build`.
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const MODELS = [
	'blazeface',
	'facemesh',
	'faceres',
	'antispoof',
	'liveness',
	// Gesten (P5)
	'handtrack',
	'handlandmark-lite'
];
const pkg = join(import.meta.dirname, '..', 'node_modules', '@vladmandic', 'human');
const target = join(import.meta.dirname, '..', 'static', 'models', 'face');
mkdirSync(target, { recursive: true });
for (const name of MODELS) {
	for (const ext of ['json', 'bin']) {
		const from = join(pkg, 'models', `${name}.${ext}`);
		const to = join(target, `${name}.${ext}`);
		if (existsSync(to) && statSync(to).size === statSync(from).size) continue;
		copyFileSync(from, to);
	}
}
