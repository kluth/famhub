import { describe, expect, it } from 'vitest';
import { paginate, type TileShape } from './tiles.js';

const t = (key: string, shape?: TileShape) => ({ key, shape });
const keys = (pages: { key: string }[][]) => pages.map((p) => p.map((x) => x.key));

describe('paginate', () => {
	it('füllt Seiten zu je sechs Feldern', () => {
		const tiles = 'abcdefgh'.split('').map((k) => t(k));
		expect(keys(paginate(tiles))).toEqual([
			['a', 'b', 'c', 'd', 'e', 'f'],
			['g', 'h']
		]);
	});

	it('breite und hohe Kacheln zählen doppelt', () => {
		const pages = paginate([t('hero', 'wide'), t('board', 'tall'), t('a'), t('b'), t('c')]);
		expect(keys(pages)).toEqual([['hero', 'board', 'a', 'b'], ['c']]);
	});

	it('eine Kachel, die nicht mehr passt, beginnt die nächste Seite', () => {
		const pages = paginate([t('a'), t('b'), t('c'), t('d'), t('e'), t('wide', 'wide')]);
		expect(keys(pages)).toEqual([['a', 'b', 'c', 'd', 'e'], ['wide']]);
	});

	it('höchstens eine breite Kachel je Seite', () => {
		const pages = paginate([t('w1', 'wide'), t('w2', 'wide'), t('a')]);
		expect(keys(pages)).toEqual([['w1'], ['w2', 'a']]);
	});

	it('ohne Kacheln keine Seiten', () => {
		expect(paginate([])).toEqual([]);
	});
});
