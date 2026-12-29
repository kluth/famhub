/**
 * Familienwissen für freie Fragen am Tablet (P1): was FamHub weiß, mit Quelle und Stand,
 * gefiltert nach der Person, die fragt. Der Text geht als Daten an die KI.
 */

export type Access = {
	/** guest: niemand erkannt; child/parent: angemeldet oder an der Stimme erkannt */
	level: 'guest' | 'child' | 'parent';
	viewerId: string | null;
	/** Babysitter-Modus an: Gesundheit, Schlafenszeiten und Nummern für die Betreuung */
	babysitter: boolean;
};

export type KnowledgePerson = {
	id: string;
	name: string;
	child: boolean;
	age: number | null;
	bedtime: string | null;
	healthNotes: string | null;
};

export type KnowledgeEvent = {
	title: string;
	day: string;
	/** HH:MM oder null (ganztägig) */
	time: string | null;
	who: string[];
	location: string | null;
};

export type Snapshot = {
	now: Date;
	today: string;
	timezone: string;
	people: KnowledgePerson[];
	days: { day: string; off: string | null; weekend: boolean }[];
	calendar: {
		events: KnowledgeEvent[];
		google: { lastSyncAt: Date | null; error: string | null } | null;
	};
	escorts: {
		day: string;
		child: string;
		kind: 'bring' | 'pick';
		who: string | null;
		time: string;
		status: string;
	}[];
	absences: { name: string; from: string; to: string; reason: string }[];
	chores: { title: string; who: string | null; done: boolean; by: string | null }[];
	points: { name: string; points: number }[];
	meals: { day: string; title: string }[];
	dishes: { name: string; servings: number | null; ingredients: string | null }[];
	pantry: { name: string; quantity: string | null; expiresOn: string | null }[];
	shopping: { list: string; name: string; quantity: string | null; offer: string | null }[];
	medications: {
		person: string;
		name: string;
		dose: string | null;
		times: string | null;
		asNeeded: boolean;
		lastGiven: Date | null;
		note: string | null;
	}[];
	deadlines: { title: string; due: string; who: string | null }[];
	/** Geräte-Akte: Name, Modell, Garantie, Kundendienst – für Fragen zu Fehlercodes */
	appliances: string[];
	parcels: { label: string; status: string; expected: string | null }[];
	waste: { day: string; label: string }[];
	wasteFeed: { syncedAt: Date | null; error: string | null } | null;
	babysitter: { note: string | null; contacts: { name: string; phone: string }[] };
	rules: {
		text: string;
		topic: string;
		who: string[];
		author: string | null;
		since: string | null;
	}[];
	/** Strichliste dieser Woche */
	tallies: { name: string; label: string; count: number }[];
};

const WEEKDAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

/** „Mo 29.12.“ für einen JJJJ-MM-TT-Tag */
export function dayLabel(day: string, today: string): string {
	const d = new Date(`${day}T12:00:00Z`);
	const name = WEEKDAYS[d.getUTCDay()];
	const short = `${day.slice(8, 10)}.${day.slice(5, 7)}.`;
	const diff = Math.round((d.getTime() - new Date(`${today}T12:00:00Z`).getTime()) / 86_400_000);
	if (diff === 0) return `heute (${name}, ${short})`;
	if (diff === 1) return `morgen (${name}, ${short})`;
	if (diff === -1) return `gestern (${name}, ${short})`;
	return `${name} ${short}`;
}

function stamp(at: Date, timezone: string): string {
	return new Intl.DateTimeFormat('de-DE', {
		timeZone: timezone,
		weekday: 'short',
		day: '2-digit',
		month: '2-digit',
		hour: '2-digit',
		minute: '2-digit'
	}).format(at);
}

/** Datenstand einer Quelle, ehrlich: Fehler zuerst, sonst wann zuletzt geholt */
export function freshness(
	source: string,
	state: { lastSyncAt: Date | null; error: string | null } | null,
	timezone: string
): string {
	if (!state) return `Quelle: ${source}`;
	if (state.error) {
		return `Quelle: ${source} – ACHTUNG: Abgleich klappt gerade nicht${
			state.lastSyncAt ? `, Stand ${stamp(state.lastSyncAt, timezone)}` : ''
		}; Angaben können veraltet sein`;
	}
	return state.lastSyncAt
		? `Quelle: ${source}, zuletzt abgeglichen ${stamp(state.lastSyncAt, timezone)}`
		: `Quelle: ${source}, noch nie abgeglichen`;
}

/** Wörter der Frage, für Rezepte, die gemeint sein könnten */
function mentions(question: string, name: string): boolean {
	const q = question.toLowerCase();
	return name
		.toLowerCase()
		.split(/[^a-zäöüß]+/)
		.filter((w) => w.length >= 4)
		.some((w) => q.includes(w.slice(0, Math.max(4, w.length - 2))));
}

const clip = (text: string, max: number) =>
	text.length > max ? `${text.slice(0, max - 1)}…` : text;

/** Text in <familie> – Abschnitte mit Überschrift und Quelle */
export function knowledgeText(s: Snapshot, access: Access, question: string): string {
	const out: string[] = [];
	const add = (title: string, source: string, lines: string[]) => {
		if (lines.length) out.push(`## ${title} (${source})\n${lines.map((l) => `- ${l}`).join('\n')}`);
	};
	const adult = access.level === 'parent';
	const care = adult || access.babysitter;
	const tz = s.timezone;

	add(
		'Tage',
		'Quelle: Kalender von FamHub mit Feiertagen und Schulferien',
		s.days.map((d) => {
			const what = d.off
				? `frei: ${d.off}`
				: d.weekend
					? 'Wochenende, keine Schule'
					: 'Schultag (keine Ferien, kein Feiertag)';
			return `${dayLabel(d.day, s.today)}: ${what}`;
		})
	);

	add(
		'Familie',
		'Quelle: Mitglieder in FamHub',
		s.people.map((p) => {
			const parts = [`${p.name}: ${p.child ? 'Kind' : 'erwachsen'}`];
			if (p.age !== null) parts.push(`${p.age} Jahre`);
			if (care && p.bedtime) parts.push(`Schlafenszeit ${p.bedtime}`);
			if (care && p.healthNotes) parts.push(`Hinweise der Eltern: ${clip(p.healthNotes, 200)}`);
			return parts.join(', ');
		})
	);

	add(
		'Termine der nächsten 7 Tage',
		freshness('Familienkalender (auch Google)', s.calendar.google, tz),
		s.calendar.events.slice(0, 40).map((e) => {
			const bits = [
				`${dayLabel(e.day, s.today)}${e.time ? ` ${e.time}` : ', ganztägig'}: ${clip(e.title, 80)}`
			];
			if (e.who.length) bits.push(`für ${e.who.join(', ')}`);
			if (e.location) bits.push(`Ort: ${clip(e.location, 60)}`);
			return bits.join(' – ');
		})
	);

	add(
		'Bringen und Abholen',
		'Quelle: Plan „Wer bringt/holt ab“ in FamHub',
		s.escorts.map((e) => {
			const verb = e.kind === 'bring' ? 'bringen' : 'abholen';
			const at = e.time ? ` um ${e.time}` : '';
			if (e.status === 'off') return `${dayLabel(e.day, s.today)}: ${e.child} ${verb} entfällt`;
			if (!e.who)
				return `${dayLabel(e.day, s.today)}: ${e.child} ${verb}${at} – NOCH OFFEN, niemand eingetragen`;
			return `${dayLabel(e.day, s.today)}: ${e.who} ${e.kind === 'bring' ? 'bringt' : 'holt'} ${e.child}${at}${e.kind === 'pick' ? ' ab' : ''}`;
		})
	);

	add(
		'Abwesend',
		'Quelle: Abwesenheiten in FamHub',
		s.absences.map((a) => {
			const when =
				a.from === a.to
					? dayLabel(a.from, s.today)
					: `${dayLabel(a.from, s.today)} bis ${dayLabel(a.to, s.today)}`;
			// Ohne Anmeldung kein Grund: „krank“ geht Fremde nichts an
			return `${a.name}: ${when}${access.level === 'guest' ? '' : ` (${a.reason})`}`;
		})
	);

	add(
		'Aufgaben heute',
		'Quelle: Aufgabenbrett in FamHub, live',
		s.chores.map((c) =>
			c.done
				? `${c.title}${c.who ? ` (${c.who})` : ''}: erledigt${c.by ? ` von ${c.by}` : ''}`
				: `${c.title}${c.who ? ` (${c.who})` : ' (wer zuerst kommt)'}: noch offen`
		)
	);

	add(
		'Punktestand',
		'Quelle: Punktekonto in FamHub, live',
		s.points.map((p) => `${p.name}: ${p.points} Punkte`)
	);

	add(
		'Essensplan',
		'Quelle: Essensplan in FamHub',
		s.meals.map((m) => `${dayLabel(m.day, s.today)}: ${clip(m.title, 80)}`)
	);

	const meant = s.dishes.filter((d) => mentions(question, d.name)).slice(0, 3);
	add('Rezeptbuch', 'Quelle: Rezeptbuch in FamHub', [
		...(s.dishes.length
			? [
					`Rezepte: ${s.dishes
						.slice(0, 60)
						.map((d) => d.name)
						.join(', ')}`
				]
			: []),
		...meant.map(
			(d) =>
				`${d.name}${d.servings ? ` (für ${d.servings} Portionen)` : ''}: Zutaten ${clip(
					(d.ingredients ?? 'keine eingetragen').replace(/\s*\n\s*/g, '; '),
					700
				)}`
		)
	]);

	add(
		'Vorrat',
		'Quelle: Vorratsliste in FamHub (nur was eingetragen ist)',
		s.pantry
			.slice(0, 80)
			.map(
				(p) =>
					`${p.name}${p.quantity ? `: ${p.quantity}` : ''}${p.expiresOn ? `, haltbar bis ${dayLabel(p.expiresOn, s.today)}` : ''}`
			)
	);

	add(
		'Einkaufsliste (noch zu kaufen)',
		'Quelle: Einkaufslisten in FamHub, live; Angebote aus dem Prospekt',
		s.shopping
			.slice(0, 60)
			.map(
				(i) =>
					`${i.list}: ${i.quantity ? `${i.quantity} ` : ''}${i.name}${i.offer ? ` – Angebot: ${i.offer}` : ''}`
			)
	);

	if (care) {
		add(
			'Medikamente',
			'Quelle: Medikamentenplan der Eltern in FamHub – keine Dosis ergänzen, die hier nicht steht',
			s.medications.map((m) => {
				const plan = m.asNeeded ? 'bei Bedarf' : m.times ? `um ${m.times}` : '';
				const last = m.lastGiven
					? `zuletzt gegeben ${stamp(m.lastGiven, tz)}`
					: 'noch nicht gegeben';
				return `${m.person}: ${m.name}${m.dose ? ` ${m.dose}` : ''} ${plan}, ${last}${m.note ? ` (${clip(m.note, 100)})` : ''}`;
			})
		);
	}

	if (adult) {
		add(
			'Fristen',
			'Quelle: Fristen in FamHub',
			s.deadlines.map(
				(d) => `${d.title}${d.who ? ` (${d.who})` : ''}: fällig ${dayLabel(d.due, s.today)}`
			)
		);
		add(
			'Geräte',
			'Quelle: Geräte-Akte in FamHub – bei Fehlercodes das Modell nennen',
			s.appliances.map((a) => clip(a, 200))
		);
	}
	if (access.level !== 'guest') {
		add(
			'Pakete',
			'Quelle: Sendungsverfolgung in FamHub',
			s.parcels.map(
				(p) => `${clip(p.label, 60)}: ${p.status}${p.expected ? `, erwartet ${p.expected}` : ''}`
			)
		);
	}

	add(
		'Müllabfuhr',
		s.wasteFeed
			? freshness(
					'Abfallkalender',
					{ lastSyncAt: s.wasteFeed.syncedAt, error: s.wasteFeed.error },
					tz
				)
			: 'Quelle: Müllplan in FamHub',
		s.waste.map((w) => `${dayLabel(w.day, s.today)}: ${w.label}`)
	);

	if (care) {
		add('Für die Betreuung', 'Quelle: Babysitter-Hinweise der Eltern', [
			...(s.babysitter.note ? [clip(s.babysitter.note, 600)] : []),
			...s.babysitter.contacts.map((c) => `Telefon ${c.name}: ${c.phone}`)
		]);
	}

	add(
		'Familienregeln',
		'Quelle: Regelbuch der Eltern in FamHub – wörtlich zitieren',
		s.rules.map(
			(r) =>
				`${r.topic}${r.who.length ? ` (für ${r.who.join(', ')})` : ''}: „${clip(r.text, 240)}“${r.author ? ` – ${r.author}` : ''}${r.since ? `, gilt seit ${r.since}` : ''}`
		)
	);

	add(
		'Strichliste diese Woche',
		'Quelle: Strichliste in FamHub, seit Montag',
		s.tallies.map((t) => `${t.name}: ${t.label} ${t.count}×`)
	);

	return out.join('\n\n').slice(0, 12_000);
}
