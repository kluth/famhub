import type { Page } from '@playwright/test';

/**
 * Layout-Prüfung für das Wand-Tablet (Galaxy Tab A11+, 1280×800 in Fully Kiosk).
 * Findet, was man am Gerät sieht: seitliches Scrollen, eine Seite, die als Ganzes scrollt,
 * Bedienelemente außerhalb des Bildschirms, feste Ebenen über Knöpfen,
 * abgeschnittenen Text und Tippflächen unter 44 px.
 */

/** Exakte Maße am Gerät */
export const SIZES = [
	{ name: '1280x800', width: 1280, height: 800 },
	// Fully Kiosk ohne Vollbild: Android-Leiste unten (48 dp)
	{ name: '1280x752', width: 1280, height: 752 }
];

/** Alle Ansichten am Tablet */
export const VIEWS: [string, string][] = [
	['/kiosk', 'start'],
	['/kiosk/calendar', 'kalender-woche'],
	['/kiosk/calendar/month', 'kalender-monat'],
	['/kiosk/chores', 'aufgaben'],
	['/kiosk/rewards', 'belohnungen'],
	['/kiosk/meals', 'essen'],
	['/kiosk/shopping', 'einkauf'],
	['/kiosk/shopping/vorrat', 'vorrat'],
	['/kiosk/family', 'familie'],
	['/kiosk/garden', 'garten'],
	['/kiosk/health', 'gesundheit'],
	['/kiosk/school', 'schule'],
	['/kiosk/unterwegs', 'unterwegs'],
	['/kiosk/ampel', 'ampel']
];

export type Finding = { kind: string; detail: string };

/** Läuft im Browser: alle Prüfungen für die gerade sichtbare Ansicht */
export async function audit(page: Page): Promise<Finding[]> {
	return page.evaluate(() => {
		const out: { kind: string; detail: string }[] = [];
		const vw = innerWidth;
		const vh = innerHeight;
		const name = (el: Element) => {
			const id = el.getAttribute('data-testid');
			const label = el.getAttribute('aria-label');
			const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
			return `${el.tagName.toLowerCase()}${id ? `[${id}]` : ''}${label ? `「${label}」` : ''}${text ? ` "${text}"` : ''}`;
		};
		const visible = (el: Element) => {
			const s = getComputedStyle(el);
			const r = el.getBoundingClientRect();
			return (
				s.visibility !== 'hidden' &&
				s.display !== 'none' &&
				Number(s.opacity) > 0.05 &&
				r.width > 1 &&
				r.height > 1
			);
		};

		// 1. Seitliches Scrollen
		const doc = document.scrollingElement!;
		if (doc.scrollWidth > vw + 1)
			out.push({ kind: 'horizontal-scroll', detail: `Seite ${doc.scrollWidth}px breit` });
		// 2. Ganze Seite scrollt (am Kiosk soll nur innerhalb von Bereichen gescrollt werden)
		if (doc.scrollHeight > vh + 1)
			out.push({
				kind: 'page-scroll',
				detail: `Seite ${doc.scrollHeight}px hoch (sichtbar ${vh})`
			});

		const all = [...document.querySelectorAll('body *')].filter(visible);
		// 3. Elemente ragen aus dem Bildschirm (nicht in einem scrollbaren Bereich)
		const inScroller = (el: Element) => {
			for (let p = el.parentElement; p; p = p.parentElement) {
				const s = getComputedStyle(p);
				if (/(auto|scroll)/.test(s.overflowY + s.overflowX) && p !== document.body) return true;
			}
			return false;
		};
		for (const el of all) {
			if (!el.matches('button, a, input, select, [role="button"], h1, h2, h3, p, li')) continue;
			const r = el.getBoundingClientRect();
			if ((r.right > vw + 1 || r.bottom > vh + 1 || r.left < -1) && !inScroller(el))
				out.push({
					kind: 'off-screen',
					detail: `${name(el)} bei ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}×${Math.round(r.height)}`
				});
		}

		// 4. Feste Elemente über Bedienelementen (Schnellzugriff, Mikrofon, Timer, Leisten)
		const fixed = all.filter((el) => {
			const p = getComputedStyle(el).position;
			return (p === 'fixed' || p === 'sticky') && !el.closest('[role="dialog"]');
		});
		const controls = all.filter((el) =>
			el.matches('button, a[href], input, select, textarea, [role="button"]')
		);
		for (const f of fixed) {
			const fr = f.getBoundingClientRect();
			if (fr.width >= vw * 0.9 && fr.height >= vh * 0.9) continue; // Vollbild-Ebene
			for (const c of controls) {
				if (f.contains(c) || c.contains(f)) continue;
				// gleiche feste Ebene (z. B. Leiste mit Knöpfen)
				if (c.closest('*') && fixed.some((g) => g !== f && g.contains(c))) continue;
				const cr = c.getBoundingClientRect();
				const w = Math.min(fr.right, cr.right) - Math.max(fr.left, cr.left);
				const h = Math.min(fr.bottom, cr.bottom) - Math.max(fr.top, cr.top);
				if (w > 4 && h > 4) {
					// Liegt das feste Element wirklich oben? Mitte der Überlappung prüfen
					const x = Math.max(fr.left, cr.left) + w / 2;
					const y = Math.max(fr.top, cr.top) + h / 2;
					const top = document.elementFromPoint(x, y);
					if (top && f.contains(top) && !c.contains(top))
						out.push({
							kind: 'overlap',
							detail: `${name(f)} verdeckt ${name(c)} (${Math.round(w)}×${Math.round(h)}px)`
						});
				}
			}
		}

		// 5. Abgeschnittener Text ohne Auslassungspunkte
		for (const el of all) {
			if (!el.children.length && (el.textContent ?? '').trim().length > 2) {
				const s = getComputedStyle(el);
				const clipsX = el.scrollWidth > el.clientWidth + 2 && s.overflowX !== 'visible';
				const clipsY =
					el.scrollHeight > el.clientHeight + 2 &&
					s.overflowY === 'hidden' &&
					!s.webkitLineClamp?.match(/\d/);
				if ((clipsX && s.textOverflow !== 'ellipsis') || clipsY)
					out.push({ kind: 'clipped', detail: name(el) });
			}
		}

		// 6. Tippflächen kleiner als 44 px (Kinder, Wand-Tablet)
		for (const c of controls) {
			if (c.matches('input[type="hidden"]')) continue;
			const r = c.getBoundingClientRect();
			if ((r.width < 44 || r.height < 44) && !c.closest('[aria-hidden="true"]'))
				out.push({
					kind: 'small-target',
					detail: `${name(c)} ${Math.round(r.width)}×${Math.round(r.height)}`
				});
		}
		// Doppelte Meldungen zusammenfassen
		const seen = new Set<string>();
		return out.filter((f) => {
			const key = `${f.kind}|${f.detail}`;
			if (seen.has(key)) return false;
			seen.add(key);
			return true;
		});
	});
}
