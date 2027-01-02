import { describe, expect, it } from 'vitest';
import {
	MAX_HISTORY,
	acquisitionAnswer,
	acquisitionsOverview,
	amortization,
	bestModel,
	bundleTotal,
	extractPrice,
	modelTokens,
	monthsText,
	offerMatches,
	parsePriceSearch,
	parsePurpose,
	priceSearchPrompt,
	purposePrompt,
	shopOf,
	spokenEuro,
	priceAlert,
	pushHistory,
	readHistory,
	readOffers,
	readSavings,
	rulePurposes,
	savingsTotal,
	toCents,
	type PricePoint
} from './acquisitions.js';

describe('toCents', () => {
	it('liest deutsche und englische Schreibweisen', () => {
		expect(toCents('1.299,00 €')).toBe(129900);
		expect(toCents('499.90')).toBe(49990);
		expect(toCents('12,5')).toBe(1250);
		expect(toCents('1.299')).toBe(129900);
		expect(toCents('1,299')).toBe(129900);
		expect(toCents('12.345.678')).toBeNull();
		expect(toCents('1.234.567')).toBeNull();
		expect(toCents('234.567')).toBe(23456700);
		expect(toCents('EUR 89')).toBe(8900);
		expect(toCents('499,')).toBe(49900);
		expect(toCents(' 1 049,99 ')).toBe(104999);
	});
	it('Zahlen werden gerundet, Unsinn ist null', () => {
		expect(toCents(19.999)).toBe(2000);
		expect(toCents(0.01)).toBe(1);
		expect(toCents(0)).toBeNull();
		expect(toCents(-5)).toBeNull();
		expect(toCents(999_999)).toBe(99_999_900);
		expect(toCents(1_000_000)).toBeNull();
		expect(toCents(Number.NaN)).toBeNull();
		expect(toCents(Infinity)).toBeNull();
		expect(toCents('gratis')).toBeNull();
		expect(toCents('')).toBeNull();
		expect(toCents(null)).toBeNull();
		expect(toCents({ price: 3 })).toBeNull();
	});
});

describe('extractPrice', () => {
	const ld = (data: unknown, type = 'application/ld+json') =>
		`<html><head><script type="${type}">${JSON.stringify(data)}</script></head></html>`;

	it('liest Angebote aus JSON-LD', () => {
		expect(
			extractPrice(
				ld({ '@type': 'Product', name: 'X', offers: { price: '549.00', priceCurrency: 'EUR' } })
			)
		).toBe(54900);
	});
	it('nimmt den niedrigsten Preis, auch aus AggregateOffer und @graph', () => {
		expect(
			extractPrice(
				ld({
					'@graph': [
						{
							'@type': 'Product',
							offers: { '@type': 'AggregateOffer', lowPrice: 479, highPrice: 599 }
						},
						{ '@type': 'Offer', price: 499 }
					]
				})
			)
		).toBe(47900);
		expect(
			extractPrice(ld([{ offers: [{ price: 20 }, { price: 10 }] }, { mainEntity: { price: 5 } }]))
		).toBe(500);
		expect(extractPrice(ld({ offers: { priceSpecification: { price: '7,50' } } }))).toBe(750);
	});
	it('überspringt andere Währungen und kaputte Blöcke', () => {
		const html =
			`<script type='application/ld+json'>{kaputt</script>` +
			ld({
				offers: [
					{ price: 100, priceCurrency: 'USD' },
					{ price: 120, priceCurrency: 'EUR' }
				]
			});
		expect(extractPrice(html)).toBe(12000);
	});
	it('ohne JSON-LD: Produkt-Meta und Mikrodaten', () => {
		expect(extractPrice('<meta property="product:price:amount" content="329.99">')).toBe(32999);
		expect(extractPrice("<meta property='og:price:amount' content='1.099,00'>")).toBe(109900);
		expect(extractPrice('<meta itemprop="price" content="45">')).toBe(4500);
		expect(extractPrice('<meta name="description" content="nur 45 Euro">')).toBeNull();
		expect(extractPrice('<meta property="product:price:amount">')).toBeNull();
	});
	it('JSON-LD geht vor Meta-Angaben', () => {
		expect(
			extractPrice(ld({ offers: { price: 300 } }) + '<meta itemprop="price" content="100">')
		).toBe(30000);
	});
	it('anderes Skript oder gar nichts: null', () => {
		expect(extractPrice(ld({ offers: { price: 300 } }, 'text/javascript'))).toBeNull();
		expect(extractPrice(ld({ name: 'ohne Preis' }))).toBeNull();
		expect(extractPrice('')).toBeNull();
	});
});

describe('bestModel und bundleTotal', () => {
	const m = (id: string, priceCents: number | null, chosen = false) => ({ id, priceCents, chosen });

	it('günstigstes Modell, ausgewähltes hat Vorrang', () => {
		expect(bestModel([m('a', 500), m('b', 300), m('c', null)])?.id).toBe('b');
		expect(bestModel([m('a', 500, true), m('b', 300)])?.id).toBe('a');
		expect(bestModel([m('a', null, true), m('b', 300)])?.id).toBe('b');
		expect(bestModel([m('a', null)])).toBeNull();
		expect(bestModel([m('a', 300), m('b', 300)])?.id).toBe('a');
		expect(bestModel([m('a', 0), m('b', 10)])?.id).toBe('a');
	});
	it('Summe mit Stückzahl', () => {
		expect(
			bundleTotal([
				{ quantity: 1, models: [m('nas', 60000)] },
				{ quantity: 4, models: [m('hdd', 20000), m('hdd2', 18000)] }
			])
		).toEqual({ cents: 132000, complete: true });
		expect(bundleTotal([{ quantity: 0, models: [m('x', 100)] }])).toEqual({
			cents: 100,
			complete: true
		});
	});
	it('fehlender Preis: unvollständig', () => {
		expect(
			bundleTotal([
				{ quantity: 1, models: [m('nas', 60000)] },
				{ quantity: 2, models: [m('hdd', null)] }
			])
		).toEqual({ cents: 60000, complete: false });
		expect(bundleTotal([])).toEqual({ cents: 0, complete: false });
	});
});

describe('Amortisation', () => {
	it('Einsparung minus laufende Kosten', () => {
		expect(amortization(60000, 2000, 500)).toEqual({ netMonthlyCents: 1500, months: 40 });
		expect(amortization(1000, 1000, 0)).toEqual({ netMonthlyCents: 1000, months: 1 });
		expect(amortization(1001, 1000, -50)).toEqual({ netMonthlyCents: 1000, months: 2 });
	});
	it('rechnet sich nicht', () => {
		expect(amortization(60000, 500, 500)).toEqual({ netMonthlyCents: 0, months: null });
		expect(amortization(60000, 0, 700).months).toBeNull();
		expect(amortization(0, 1000, 0).months).toBeNull();
	});
	it('Summe der Einsparungen ohne negative Zeilen', () => {
		expect(
			savingsTotal([{ monthlyCents: 999 }, { monthlyCents: 500 }, { monthlyCents: -100 }])
		).toBe(1499);
		expect(savingsTotal([])).toBe(0);
	});
	it('Text in Monaten und Jahren', () => {
		expect(monthsText(1)).toBe('nach etwa 1 Monat');
		expect(monthsText(8)).toBe('nach etwa 8 Monaten');
		expect(monthsText(12)).toBe('nach etwa 1 Jahr');
		expect(monthsText(13)).toBe('nach etwa 1 Jahr und 1 Monat');
		expect(monthsText(27)).toBe('nach etwa 2 Jahren und 3 Monaten');
		expect(monthsText(36)).toBe('nach etwa 3 Jahren');
	});
});

describe('Verlauf und Preisalarm', () => {
	it('ein Punkt je Tag, der niedrigste', () => {
		const h: PricePoint[] = [['2027-01-01', 500]];
		expect(pushHistory(h, '2027-01-01', 450)).toEqual([['2027-01-01', 450]]);
		expect(pushHistory(h, '2027-01-01', 600)).toEqual([['2027-01-01', 500]]);
		expect(pushHistory(h, '2027-01-02', 600)).toEqual([
			['2027-01-01', 500],
			['2027-01-02', 600]
		]);
		expect(pushHistory([], '2027-01-02', 600)).toEqual([['2027-01-02', 600]]);
	});
	it('die ältesten fallen heraus', () => {
		const long: PricePoint[] = Array.from({ length: MAX_HISTORY }, (_, i) => [`d${i}`, i + 1]);
		const next = pushHistory(long, 'neu', 7);
		expect(next).toHaveLength(MAX_HISTORY);
		expect(next[0]).toEqual(['d1', 2]);
		expect(next.at(-1)).toEqual(['neu', 7]);
	});
	it('neuer Tiefstpreis oder eigene Grenze', () => {
		expect(priceAlert(500, 480, 470, null)).toBe('lowest');
		expect(priceAlert(500, 480, 480, null)).toBeNull();
		expect(priceAlert(null, null, 480, null)).toBeNull();
		expect(priceAlert(500, 480, 450, 460)).toBe('limit');
		expect(priceAlert(500, 480, 460, 460)).toBe('limit');
		expect(priceAlert(null, null, 460, 460)).toBe('limit');
		// schon vorher unter der Grenze: nicht noch einmal melden, aber Tiefstpreis zählt
		expect(priceAlert(455, 455, 450, 460)).toBe('lowest');
		expect(priceAlert(460, 455, 458, 460)).toBeNull();
		expect(priceAlert(500, 480, 470, 400)).toBe('lowest');
	});
});

describe('Prospekt-Angebote zuordnen', () => {
	it('Inhaltswörter', () => {
		expect(modelTokens('Bosch WGG 14400 Serie 6')).toEqual(['bosch', 'wgg', '14400', 'serie', '6']);
		expect(modelTokens('A+ in')).toEqual([]);
	});
	it('alle Wörter müssen vorkommen, auch zusammengeschrieben', () => {
		expect(offerMatches('Bosch WGG 14400', 'BOSCH Waschmaschine WGG14400 Serie 6')).toBe(true);
		expect(offerMatches('Bosch WGG14400', 'Bosch WGG 14400 Waschmaschine')).toBe(true);
		expect(offerMatches('Bosch WGG 14400', 'Bosch Geschirrspüler')).toBe(false);
		expect(offerMatches('', 'irgendwas')).toBe(false);
		expect(offerMatches('Synology DS923+', 'Synology NAS DS923+ 4-Bay')).toBe(true);
	});
});

describe('Faustregeln für den Zweck', () => {
	const contracts = [
		{ id: 'c1', name: 'Google One 2 TB', monthlyCents: 999 },
		{ id: 'c2', name: 'Dropbox Plus', monthlyCents: 1199 },
		{ id: 'c3', name: 'Turnverein', monthlyCents: 800 },
		{ id: 'c4', name: 'Router-Miete', monthlyCents: 499 },
		{ id: 'c5', name: 'HP Instant Ink', monthlyCents: 399 }
	];
	it('NAS ersetzt Cloud-Speicher', () => {
		const r = rulePurposes(['NAS', 'Festplatte'], contracts);
		expect(r.purposes).toEqual([
			'Fotos, Dateien und Sicherungen zu Hause speichern statt in der Cloud'
		]);
		expect(r.savings).toEqual([
			{ label: 'Google One 2 TB fällt weg', monthlyCents: 999, contractId: 'c1', source: 'rule' },
			{ label: 'Dropbox Plus fällt weg', monthlyCents: 1199, contractId: 'c2', source: 'rule' }
		]);
	});
	it('Router und Drucker', () => {
		expect(rulePurposes(['FritzBox 7590'], contracts).savings.map((s) => s.contractId)).toEqual([
			'c4'
		]);
		expect(rulePurposes(['Laserdrucker'], contracts).savings.map((s) => s.contractId)).toEqual([
			'c5'
		]);
	});
	it('ohne Treffer: nichts, und keine doppelten Verträge', () => {
		expect(rulePurposes(['Waschmaschine'], contracts)).toEqual({ purposes: [], savings: [] });
		const both = rulePurposes(
			['NAS Server Drucker'],
			[{ id: 'x', name: 'Cloud-Druck-Backup', monthlyCents: 100 }]
		);
		expect(both.purposes).toHaveLength(2);
		expect(both.savings).toHaveLength(1);
	});
});

describe('aus der Datenbank lesen', () => {
	it('Einsparungen', () => {
		expect(
			readSavings([
				{ label: 'Dropbox', monthlyCents: 1199.4, contractId: 'c2', source: 'ai' },
				{ label: 'Strom', monthlyCents: -5, source: 'rule' },
				{ label: 'Hand', monthlyCents: 100, source: 'x' },
				{ label: 3, monthlyCents: 1 },
				{ label: 'ohne Betrag' },
				null,
				'text'
			])
		).toEqual([
			{ label: 'Dropbox', monthlyCents: 1199, contractId: 'c2', source: 'ai' },
			{ label: 'Strom', monthlyCents: 0, contractId: null, source: 'rule' },
			{ label: 'Hand', monthlyCents: 100, contractId: null, source: 'manual' }
		]);
		expect(readSavings({})).toEqual([]);
		expect(readSavings([{ label: 'x'.repeat(100), monthlyCents: 1 }])[0].label).toHaveLength(80);
		expect(
			readSavings(Array.from({ length: 12 }, () => ({ label: 'a', monthlyCents: 1 })))
		).toHaveLength(10);
	});
	it('Verlauf und Angebote', () => {
		expect(readHistory([['2027-01-01', 5], ['x'], [1, 2], 'y'])).toEqual([['2027-01-01', 5]]);
		expect(readHistory(null)).toEqual([]);
		const offer = {
			retailer: 'MediaMarkt',
			title: 'X',
			priceCents: 100,
			oldPriceCents: null,
			until: null
		};
		expect(readOffers([offer, { retailer: 'A' }, { priceCents: 3 }, null])).toEqual([offer]);
		expect(readOffers('x')).toEqual([]);
	});
});

describe('KI-Antworten prüfen', () => {
	const contracts = [
		{ id: 'c1', name: 'Google One', monthlyCents: 999 },
		{ id: 'c2', name: 'Dropbox', monthlyCents: 1199 }
	];
	it('Zweck, Verträge mit echtem Betrag, Schätzungen gedeckelt', () => {
		expect(
			parsePurpose(
				{
					purposes: [' Fotos zu Hause speichern ', '', 3, 'x'.repeat(200)],
					savings: [
						{ label: 'Google One fällt weg', monthly_euro: 1, contract_id: 'c1' },
						{ label: 'nochmal', monthly_euro: 1, contract_id: 'c1' },
						{ label: '', monthly_euro: 0, contract_id: 'c2' },
						{ label: 'Erfunden', monthly_euro: 5, contract_id: 'zzz' },
						{ label: 'Riesig', monthly_euro: 99999, contract_id: null },
						{ label: 'Null', monthly_euro: 0, contract_id: null },
						{ label: 'Negativ', monthly_euro: -3, contract_id: null },
						{ label: '', monthly_euro: 3, contract_id: null },
						{ label: 'Ohne Nummer', monthly_euro: 2, contract_id: '' },
						null
					],
					running_monthly_euro: 6.5,
					note: '  Strom für ein kleines NAS  '
				},
				contracts
			)
		).toEqual({
			purposes: ['Fotos zu Hause speichern', 'x'.repeat(120)],
			savings: [
				{ label: 'Google One fällt weg', monthlyCents: 999, contractId: 'c1', source: 'ai' },
				{ label: 'Dropbox fällt weg', monthlyCents: 1199, contractId: 'c2', source: 'ai' },
				{ label: 'Riesig', monthlyCents: 50000, contractId: null, source: 'ai' },
				{ label: 'Ohne Nummer', monthlyCents: 200, contractId: null, source: 'ai' }
			],
			runningMonthlyCents: 650,
			note: 'Strom für ein kleines NAS'
		});
	});
	it('unbrauchbare Antworten', () => {
		expect(parsePurpose(null, contracts)).toBeNull();
		expect(parsePurpose('text', contracts)).toBeNull();
		expect(parsePurpose({ purposes: [] }, contracts)).toBeNull();
		expect(parsePurpose({ savings: [] }, contracts)).toBeNull();
		expect(
			parsePurpose({ purposes: [], savings: [], running_monthly_euro: 'x', note: ' ' }, contracts)
		).toEqual({ purposes: [], savings: [], runningMonthlyCents: 0, note: null });
	});
	it('Prompt nennt Komponenten, Preis und Verträge', () => {
		const p = purposePrompt({
			name: 'NAS',
			purpose: null,
			parts: [
				{ name: 'NAS', quantity: 1, models: ['DS923+'] },
				{ name: 'Festplatte', quantity: 4, models: [] }
			],
			priceCents: 132000,
			contracts
		});
		expect(p).toContain('Anschaffung: NAS');
		expect(p).toContain('Zweck: (nicht angegeben)');
		expect(p).toContain('Preis zusammen: 1320.00 €');
		expect(p).toContain('- 1× NAS (Modelle: DS923+)');
		expect(p).toContain('- 4× Festplatte\n');
		expect(p).toContain('- c1 · Google One · 9.99');
		const q = purposePrompt({
			name: 'W',
			purpose: 'alte kaputt',
			parts: [],
			priceCents: null,
			contracts: []
		});
		expect(q).toContain('Zweck laut Familie: alte kaputt');
		expect(q).toContain('Preis: noch offen');
		expect(q).toContain('- keine eingetragen');
	});
	it('Preissuche: JSON am Ende, nur bekannte Modelle', () => {
		const text = `Ich habe gesucht. {"prices":[
			{"id":"m1","euro":449.9,"shop":" Otto ","url":"https://www.otto.de/p/1"},
			{"id":"m1","euro":1,"shop":"doppelt","url":"https://x.de"},
			{"id":"m2","euro":"519,00","shop":"","url":"http://unsicher.de"},
			{"id":"m9","euro":5,"shop":"fremd","url":"https://x.de"},
			{"id":"m3","euro":0,"shop":"gratis","url":"https://x.de"},
			null]}`;
		expect(parsePriceSearch(text, ['m1', 'm2', 'm3'])).toEqual([
			{ id: 'm1', cents: 44990, shop: 'Otto', url: 'https://www.otto.de/p/1' },
			{ id: 'm2', cents: 51900, shop: null, url: null }
		]);
		expect(parsePriceSearch('nichts gefunden', ['m1'])).toEqual([]);
		expect(parsePriceSearch('{kaputt}', ['m1'])).toEqual([]);
		expect(parsePriceSearch('{"prices":3}', ['m1'])).toEqual([]);
		expect(parsePriceSearch('} {', ['m1'])).toEqual([]);
		expect(priceSearchPrompt([{ id: 'm1', name: 'WGG14400', part: 'Waschmaschine' }])).toBe(
			'Modelle (id · Komponente · Modell):\n- m1 · Waschmaschine · WGG14400'
		);
	});
	it('Shop aus der Adresse', () => {
		expect(shopOf('https://www.otto.de/p/1')).toBe('otto.de');
		expect(shopOf('https://shop.example.com/x')).toBe('shop.example.com');
		expect(shopOf('kein link')).toBeNull();
	});
});

describe('Antworten am Tablet', () => {
	const m = (
		name: string,
		priceCents: number | null,
		shop: string | null = null,
		chosen = false
	) => ({
		id: name,
		name,
		priceCents,
		shop,
		chosen
	});
	const single = (models: ReturnType<typeof m>[]) => ({
		name: 'Waschmaschine',
		runningMonthlyCents: 0,
		savings: [],
		parts: [{ name: 'Waschmaschine', quantity: 1, models }]
	});

	it('Euro zum Vorlesen', () => {
		expect(spokenEuro(49900)).toBe('499 Euro');
		expect(spokenEuro(999)).toBe('9,99 Euro');
		expect(spokenEuro(132000)).toBe('1.320 Euro');
		expect(spokenEuro(1050)).toBe('10,50 Euro');
	});
	it('ein Gerät: günstigstes Modell mit Shop', () => {
		expect(acquisitionAnswer(single([m('Bosch', 49900, 'otto.de'), m('Miele', 89900)]))).toBe(
			'Waschmaschine: am günstigsten Bosch für 499 Euro bei otto.de.'
		);
		expect(acquisitionAnswer(single([m('Bosch', 49900), m('Miele', null)]))).toBe(
			'Waschmaschine: Bosch für 499 Euro.'
		);
		expect(
			acquisitionAnswer(single([m('Bosch', 49900), m('Miele', 89900, 'miele.de', true)]))
		).toBe('Waschmaschine: gewählt Miele für 899 Euro bei miele.de.');
		expect(acquisitionAnswer(single([m('Bosch', 49900, null, true)]))).toBe(
			'Waschmaschine: gewählt Bosch für 499 Euro.'
		);
		expect(acquisitionAnswer(single([m('Bosch', null)]))).toBe(
			'Für Waschmaschine gibt es noch keinen Preis.'
		);
		expect(acquisitionAnswer(single([]))).toBe('Für Waschmaschine gibt es noch keinen Preis.');
	});
	it('Paket: Summe, fehlende Preise, Amortisation', () => {
		const nas = {
			name: 'NAS',
			runningMonthlyCents: 500,
			savings: [{ monthlyCents: 2500 }],
			parts: [
				{ name: 'Gehäuse', quantity: 1, models: [m('DS923+', 60000)] },
				{ name: 'Festplatte', quantity: 4, models: [m('IronWolf', 20000)] }
			]
		};
		expect(acquisitionAnswer(nas)).toBe(
			'NAS kostet zusammen 1.400 Euro. Das rechnet sich nach etwa 5 Jahren und 10 Monaten.'
		);
		expect(
			acquisitionAnswer({
				...nas,
				savings: [],
				parts: [...nas.parts, { name: 'USV', quantity: 1, models: [] }]
			})
		).toBe('NAS kostet zusammen mindestens 1.400 Euro – für USV fehlt noch ein Preis.');
		expect(
			acquisitionAnswer({
				...nas,
				parts: nas.parts.map((p) => ({ ...p, models: [m('x', null)] }))
			})
		).toBe('Für NAS gibt es noch keine Preise.');
	});
	it('Überblick', () => {
		expect(acquisitionsOverview([])).toBe('Es ist gerade keine Anschaffung geplant.');
		expect(
			acquisitionsOverview([
				single([m('Bosch', 49900)]),
				{ ...single([]), name: 'Trockner' },
				{
					name: 'NAS',
					runningMonthlyCents: 0,
					savings: [],
					parts: [
						{ name: 'a', quantity: 1, models: [m('x', 100)] },
						{ name: 'b', quantity: 1, models: [] }
					]
				}
			])
		).toBe('Geplant: Waschmaschine 499 Euro, Trockner noch ohne Preis, NAS ab 1 Euro.');
	});
});
