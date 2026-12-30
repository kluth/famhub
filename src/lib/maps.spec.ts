import { describe, expect, it } from 'vitest';
import {
	distanceKm,
	distanceLabel,
	distanceSpoken,
	geocoderProblem,
	isOnline,
	placeKey,
	readGeocode,
	routeLinks,
	tileTemplateProblem,
	tileUrl,
	validTile,
	viewbox,
	whenLabel
} from './maps';

describe('Orte erkennen', () => {
	it('Videokonferenz, Telefon und Links sind keine Orte', () => {
		expect(isOnline('https://zoom.us/j/123')).toBe(true);
		expect(isOnline('Teams-Besprechung')).toBe(true);
		expect(isOnline('www.example.org')).toBe(true);
		expect(isOnline('telefonisch')).toBe(true);
		expect(isOnline('Hallenbad Seedammweg, Bad Homburg')).toBe(false);
		expect(isOnline('Kita Sonnenschein')).toBe(false);
	});

	it('gleicher Ort, gleicher Schlüssel', () => {
		expect(placeKey('  Hallenbad ,Seedammweg   Bad Homburg ')).toBe(
			'hallenbad, seedammweg bad homburg'
		);
		expect(placeKey('HALLENBAD, Seedammweg Bad Homburg')).toBe('hallenbad, seedammweg bad homburg');
		expect(placeKey('')).toBeNull();
		expect(placeKey(null)).toBeNull();
		expect(placeKey('ab')).toBeNull();
		expect(placeKey('Zoom')).toBeNull();
		expect(placeKey('x'.repeat(300))).toHaveLength(200);
	});
});

describe('Entfernung', () => {
	const homburg = { lat: 50.2268, lon: 8.6182 };
	const frankfurt = { lat: 50.1109, lon: 8.6821 };

	it('Luftlinie Bad Homburg – Frankfurt ist etwa 13,7 km', () => {
		expect(distanceKm(homburg, frankfurt)).toBeCloseTo(13.7, 0);
		expect(distanceKm(homburg, homburg)).toBe(0);
	});

	it('lesbar und gesprochen', () => {
		expect(distanceLabel(0.01)).toBe('gleich nebenan');
		expect(distanceLabel(0.02 + 0.03)).toBe('ca. 50 m');
		expect(distanceLabel(0.812)).toBe('ca. 800 m');
		expect(distanceLabel(4.24)).toBe('ca. 4,2 km');
		expect(distanceLabel(13.7)).toBe('ca. 14 km');
		expect(distanceSpoken(0.3)).toBe('etwa 300 Meter');
		expect(distanceSpoken(4.3)).toBe('etwa 4,5 Kilometer');
		expect(distanceSpoken(4.2)).toBe('etwa 4 Kilometer');
		expect(distanceSpoken(37.4)).toBe('etwa 37 Kilometer');
	});
});

describe('Links und Adressen', () => {
	it('Route ab zu Hause, Ort zeigen, Karten-App', () => {
		const links = routeLinks({ lat: 50.11, lon: 8.68 }, 'Zoo & Co', { lat: 50.2268, lon: 8.6182 });
		expect(links.route).toBe(
			'https://www.openstreetmap.org/directions?from=50.22680,8.61820&to=50.11000,8.68000'
		);
		expect(links.show).toBe(
			'https://www.openstreetmap.org/?mlat=50.11000&mlon=8.68000#map=17/50.11000/8.68000'
		);
		expect(links.app).toBe('geo:50.11000,8.68000?q=50.11000,8.68000(Zoo%20%26%20Co)');
		expect(routeLinks({ lat: 1, lon: 2 }, 'x').route).toBe(
			'https://www.openstreetmap.org/directions?to=1.00000,2.00000'
		);
	});

	it('Kachel-Adressen prüfen und füllen', () => {
		expect(tileTemplateProblem('https://tile.openstreetmap.org/{z}/{x}/{y}.png')).toBeNull();
		expect(tileTemplateProblem('https://{s}.tile.example.org/{z}/{x}/{y}.png')).toBeNull();
		expect(tileTemplateProblem('https://tile.example.org/{z}/{x}.png')).toBe(
			'In der Adresse fehlt {y}.'
		);
		expect(tileTemplateProblem('ftp://tile.example.org/{z}/{x}/{y}')).toBe(
			'Die Adresse muss mit https:// beginnen.'
		);
		expect(tileTemplateProblem('kaputt')).toBe('Das ist keine gültige Adresse.');
		expect(tileUrl('https://{s}.t.example/{z}/{x}/{y}{r}.png', 3, 1, 2)).toBe(
			'https://a.t.example/3/1/2.png'
		);
		expect(tileUrl('https://{s}.t.example/{z}/{x}/{y}.png', 3, 2, 2)).toBe(
			'https://b.t.example/3/2/2.png'
		);
	});

	it('nur gültige Kacheln', () => {
		expect(validTile(0, 0, 0)).toBe(true);
		expect(validTile(3, 7, 7)).toBe(true);
		expect(validTile(3, 8, 0)).toBe(false);
		expect(validTile(-1, 0, 0)).toBe(false);
		expect(validTile(20, 0, 0)).toBe(false);
		expect(validTile(2, 1.5, 0)).toBe(false);
		expect(validTile(2, 0, -1)).toBe(false);
	});

	it('Geocoder-Adresse', () => {
		expect(geocoderProblem('https://nominatim.openstreetmap.org')).toBeNull();
		expect(geocoderProblem('http://localhost:8080')).toBeNull();
		expect(geocoderProblem('file:///etc')).toBe('Die Adresse muss mit https:// beginnen.');
		expect(geocoderProblem('nix')).toBe('Das ist keine gültige Adresse.');
	});
});

describe('Suchergebnis lesen', () => {
	it('erster Treffer, kurze Bezeichnung', () => {
		expect(
			readGeocode([
				{
					lat: '50.2301',
					lon: '8.6402',
					display_name:
						'Hallenbad, Seedammweg, Kirdorf, Bad Homburg, Hochtaunuskreis, Hessen, 61352, Deutschland'
				},
				{ lat: '1', lon: '2', display_name: 'anderes' }
			])
		).toEqual({ lat: 50.2301, lon: 8.6402, label: 'Hallenbad, Seedammweg, Kirdorf' });
	});

	it('nichts gefunden oder Unsinn', () => {
		expect(readGeocode([])).toBeNull();
		expect(readGeocode({})).toBeNull();
		expect(readGeocode([null])).toBeNull();
		expect(readGeocode([{ lat: 'x', lon: '1' }])).toBeNull();
		expect(readGeocode([{ lat: '95', lon: '1' }])).toBeNull();
		expect(readGeocode([{ lat: '1', lon: '2' }])).toEqual({ lat: 1, lon: 2, label: '' });
	});

	it('Suchbereich um das Zuhause', () => {
		expect(viewbox({ lat: 50.2268, lon: 8.6182 })).toBe('8.1182,50.7268,9.1182,49.7268');
		expect(viewbox(null)).toBeNull();
	});
});

describe('Wann', () => {
	it('heute, morgen, sonst Wochentag und Datum', () => {
		expect(whenLabel('2026-12-30', '2026-12-30', '14:30')).toBe('heute 14:30');
		expect(whenLabel('2026-12-31', '2026-12-30', null)).toBe('morgen ganztägig');
		expect(whenLabel('2027-01-01', '2026-12-30', '09:00')).toBe('Fr 1.1. 09:00');
	});
});
