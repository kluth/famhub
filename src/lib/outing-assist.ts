/**
 * Ausflugs-Assistent (P11): Packlisten-Vorlagen, Wetter am Zielort, Notizen fürs nächste Mal.
 */

export const PACK_MAX = 60;
export const PACK_ITEM_MAX = 60;
export const NEXT_TIME_MAX = 500;

export type PackItem = { text: string; done: boolean };

/** Vorlagen: Grundausstattung plus das, was man je Ziel gern vergisst */
export const PACK_TEMPLATES = {
	basis: {
		label: 'Grundausstattung',
		icon: '🎒',
		items: [
			'Trinkflaschen',
			'Snacks',
			'Taschentücher',
			'Feuchttücher',
			'Pflaster',
			'Handy-Ladekabel'
		]
	},
	zoo: {
		label: 'Zoo / Tierpark',
		icon: '🦒',
		items: ['Jahreskarte', 'Sonnencreme', 'Kappen', 'Bollerwagen', 'Kleingeld fürs Futter']
	},
	baden: {
		label: 'Schwimmbad / See',
		icon: '🏊',
		items: [
			'Badesachen',
			'Handtücher',
			'Schwimmflügel',
			'Sonnencreme',
			'Badelatschen',
			'Duschgel',
			'Wechselwäsche'
		]
	},
	wandern: {
		label: 'Wandern / Wald',
		icon: '🥾',
		items: ['Feste Schuhe', 'Regenjacken', 'Zeckenspray', 'Rucksack', 'Picknickdecke', 'Brotdosen']
	},
	spielplatz: {
		label: 'Spielplatz',
		icon: '🛝',
		items: ['Sandspielzeug', 'Wechselhose', 'Sonnencreme']
	},
	museum: {
		label: 'Museum / drinnen',
		icon: '🏛️',
		items: ['Tickets', 'Hausschuhe für die Kleinen', 'Malsachen']
	},
	schnee: {
		label: 'Schnee',
		icon: '⛄',
		items: ['Schneehosen', 'Handschuhe', 'Mützen', 'Schlitten', 'Warmer Tee', 'Ersatzsocken']
	},
	freizeitpark: {
		label: 'Freizeitpark',
		icon: '🎢',
		items: ['Tickets', 'Sonnencreme', 'Regenponchos', 'Kleingeld', 'Kinderwagen']
	}
} as const satisfies Record<string, { label: string; icon: string; items: readonly string[] }>;

export type PackTemplate = keyof typeof PACK_TEMPLATES;

export function isPackTemplate(v: string): v is PackTemplate {
	return Object.hasOwn(PACK_TEMPLATES, v);
}

const norm = (s: string) => s.trim().toLowerCase();

/** Vorlage(n) oder eigene Zeilen anhängen – ohne Doppelte, höchstens PACK_MAX */
export function addPackItems(list: PackItem[], add: readonly string[]): PackItem[] {
	const out = [...list];
	for (const raw of add) {
		const text = raw.trim().slice(0, PACK_ITEM_MAX);
		if (!text || out.some((i) => norm(i.text) === norm(text))) continue;
		if (out.length >= PACK_MAX) break;
		out.push({ text, done: false });
	}
	return out;
}

/** Abhaken / wieder öffnen */
export function togglePack(list: PackItem[], index: number): PackItem[] {
	return list.map((item, i) => (i === index ? { ...item, done: !item.done } : item));
}

/** Fürs nächste Mal: alles wieder offen, die Liste bleibt */
export function resetPack(list: PackItem[]): PackItem[] {
	return list.map((item) => ({ ...item, done: false }));
}

export function packProgress(list: PackItem[]) {
	return { done: list.filter((i) => i.done).length, total: list.length };
}

/** Passende Vorlage zum Ausflug raten (Titel/Ort), Grundausstattung immer dabei */
export function suggestTemplates(title: string, place: string | null): PackTemplate[] {
	const s = `${title} ${place ?? ''}`.toLowerCase();
	const out: PackTemplate[] = ['basis'];
	const rules: [PackTemplate, RegExp][] = [
		['zoo', /zoo|tierpark|wildpark|aquarium|bauernhof/],
		['baden', /schwimm|bad\b|freibad|hallenbad|therme|see\b|strand|baden/],
		['wandern', /wander|wald|berg|klettern|natur/],
		['spielplatz', /spielplatz/],
		['museum', /museum|ausstellung|theater|kino|planetarium/],
		['schnee', /schnee|rodel|schlitten|ski/],
		['freizeitpark', /freizeitpark|phantasialand|legoland|europa-park|kirmes/]
	];
	for (const [key, re] of rules) if (re.test(s)) out.push(key);
	return out;
}

export type DayWeather = {
	date: string;
	tempMax: number;
	tempMin: number;
	precipitationProbability: number | null;
	uvIndex: number | null;
	label: string;
	icon: string;
};

/** Welcher Vorhersagetag passt zum Ausflug: der geplante Tag, sonst heute */
export function weatherFor<T extends { date: string }>(
	days: T[],
	startOn: string | null,
	today: string
): T | null {
	const want = startOn && startOn >= today ? startOn : today;
	return days.find((d) => d.date === want) ?? null;
}

/** Pack-Hinweise aus dem Wetter am Zielort */
export function weatherPackHints(day: DayWeather): string[] {
	const out: string[] = [];
	if ((day.precipitationProbability ?? 0) >= 50) out.push('Regenjacken');
	if ((day.uvIndex ?? 0) >= 5 || day.tempMax >= 25) out.push('Sonnencreme', 'Kappen');
	if (day.tempMax >= 27) out.push('Extra Wasser');
	if (day.tempMin <= 3) out.push('Mützen', 'Handschuhe');
	return out;
}

/** „Morgen in Musterstadt: 🌧️ Regen, 4° bis 9°, Regen 80 %“ */
export function weatherLine(place: string, day: DayWeather, today: string, tomorrow: string) {
	const when =
		day.date === today
			? 'Heute'
			: day.date === tomorrow
				? 'Morgen'
				: `Am ${day.date.slice(8, 10)}.${day.date.slice(5, 7)}.`;
	const rain =
		day.precipitationProbability !== null ? `, Regen ${day.precipitationProbability} %` : '';
	return `${when} in ${place}: ${day.icon} ${day.label}, ${Math.round(day.tempMin)}° bis ${Math.round(day.tempMax)}°${rain}`;
}

/** Welcher Ausflug ist gemeint? Der nächste geplante, sonst der mit Packliste */
export function nextOuting<
	T extends { startOn: string | null; doneOn: string | null; packing: PackItem[] }
>(list: T[], today: string): T | null {
	const planned = list
		.filter((o) => o.startOn && o.startOn >= today)
		.toSorted((a, b) => (a.startOn ?? '').localeCompare(b.startOn ?? ''));
	if (planned[0]) return planned[0];
	return list.find((o) => o.packing.some((p) => !p.done)) ?? null;
}

/** „Für Zoo fehlt noch: Sonnencreme, Kappen. Letztes Mal notiert: …“ */
export function packSpeech(
	o: { title: string; packing: PackItem[]; nextTime: string | null } | null,
	weather: string | null
): string {
	if (!o) return 'Gerade ist kein Ausflug geplant.';
	const open = o.packing.filter((p) => !p.done).map((p) => p.text);
	const parts: string[] = [];
	if (weather) parts.push(`${weather}.`);
	if (!o.packing.length) parts.push(`Für „${o.title}“ gibt es noch keine Packliste.`);
	else if (!open.length) parts.push(`Für „${o.title}“ ist alles eingepackt.`);
	else {
		const list =
			open.length > 8
				? `${open.slice(0, 8).join(', ')} und ${open.length - 8} mehr`
				: open.join(', ');
		parts.push(`Für „${o.title}“ fehlt noch: ${list}.`);
	}
	if (o.nextTime) parts.push(`Letztes Mal notiert: ${o.nextTime}`);
	return parts.join(' ');
}
