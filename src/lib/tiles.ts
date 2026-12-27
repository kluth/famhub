/**
 * Kacheln am Tablet: Farben je Bereich und das Blättern in Seiten zu je sechs Feldern
 * (drei Spalten, zwei Zeilen). Breite oder hohe Kacheln belegen zwei Felder.
 */
import type { FocusTone } from './focus.js';

export type TileColor = 'orange' | 'green' | 'pink' | 'blue' | 'yellow' | 'purple';

/** Volle Klassennamen, damit Tailwind sie findet */
export const TILE_BG: Record<TileColor, string> = {
	orange: 'bg-tile-orange',
	green: 'bg-tile-green',
	pink: 'bg-tile-pink',
	blue: 'bg-tile-blue',
	yellow: 'bg-tile-yellow',
	purple: 'bg-tile-purple'
};

/** Das Wichtigste gerade: Farbe nach Dringlichkeit */
export const TONE_TILE: Record<FocusTone, TileColor> = {
	alert: 'pink',
	warn: 'yellow',
	happy: 'green',
	info: 'blue',
	calm: 'purple'
};

/** Jeder Bereich behält seine Farbe – auf der Startseite und in der Leiste der Unterseiten */
export const AREA_TILE: Record<string, TileColor> = {
	'/kiosk': 'purple',
	'/kiosk/calendar': 'orange',
	'/kiosk/chores': 'green',
	'/kiosk/rewards': 'purple',
	'/kiosk/garden': 'green',
	'/kiosk/shopping': 'blue',
	'/kiosk/meals': 'pink',
	'/kiosk/family': 'pink',
	'/kiosk/school': 'blue',
	'/kiosk/unterwegs': 'yellow',
	'/kiosk/health': 'orange'
};

export const TILE_COLS = 3;
export const TILE_ROWS = 2;
export const TILES_PER_PAGE = TILE_COLS * TILE_ROWS;

export type TileShape = 'normal' | 'wide' | 'tall';

/** So viele Felder belegt eine Kachel */
export function cells(shape: TileShape | undefined): number {
	return shape === 'wide' || shape === 'tall' ? 2 : 1;
}

/**
 * Verteilt Kacheln der Reihe nach auf Seiten. Eine Kachel, die nicht mehr auf die Seite passt,
 * beginnt die nächste – die Reihenfolge bleibt erhalten. Hohe Kacheln brauchen eine freie
 * Spalte über beide Zeilen; damit das Raster aufgeht, kommt höchstens eine breite und eine
 * hohe Kachel auf eine Seite.
 */
export function paginate<T extends { shape?: TileShape }>(
	tiles: readonly T[],
	perPage = TILES_PER_PAGE
): T[][] {
	const pages: T[][] = [];
	let current: T[] = [];
	let used = 0;
	const has = (shape: TileShape) => current.some((t) => t.shape === shape);
	for (const tile of tiles) {
		const size = cells(tile.shape);
		const clash = tile.shape && tile.shape !== 'normal' && has(tile.shape);
		if (current.length && (used + size > perPage || clash)) {
			pages.push(current);
			current = [];
			used = 0;
		}
		current.push(tile);
		used += size;
	}
	if (current.length) pages.push(current);
	return pages;
}
