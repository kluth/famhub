/**
 * Erkennung des Aktivierungsworts („Hallo Tablet“) im Tablet.
 *
 * Das kleine deutsche Vosk-Modell hört in freier Erkennung „Hallo Tablet“ oft als „Hannover
 * wird“. Deshalb bekommt der Erkenner eine Grammatik: das Aktivierungswort als feste
 * Wortfolge plus ein Grundwortschatz aus Alltagswörtern. Alltagssätze landen dann bei diesen
 * Wörtern statt beim Aktivierungswort, „Hallo Tablet“ wird aber zuverlässig erkannt.
 *
 * Gemessen mit 164 synthetischen Aufnahmen (15 Stimmen, Tempo 140–240, mit und ohne Rauschen):
 * freie Erkennung fand 23 von 44 Aktivierungswörtern, mit Grammatik 44 von 44; Fehlalarme bei
 * 480 Prüfungen ohne Aktivierungswort: 5 (fast alle „Hallo <unbekannter Name>“).
 */

/** Alltagswörter, die Sätze ohne Aktivierungswort „auffangen“ – alle im Vosk-Wortschatz */
const FILLER = `ich du er sie es wir ihr man und oder aber nicht nein ja doch so wie was wer wo
wann warum weil dass wenn denn ist bin bist sind war waren hat habe hast haben gibt geht gehen
kommt komm kommen mach macht machen gemacht gut schlecht sehr noch schon mal bitte danke heute
morgen gestern jetzt gleich hier da dort mit von zu zum zur in im ins an am auf aus bei für über
unter nach vor bis der die das den dem des ein eine einen einem einer mein meine dein deine sein
seine kein keine alles alle viel wenig mehr nur auch ganz immer wieder essen trinken hunger durst
wetter regen sonne kalt warm schule kita oma opa mama papa kind kinder tante onkel leute hallo
hallöchen tschüss würde will wollen kann können muss müssen soll sollen darf zeit uhr minute
minuten stunde tag woche einkaufen liste milch brot wasser kuchen nudeln fisch auto fahren
spielen schlafen bett zimmer küche tisch stuhl tür fenster licht fernseher handy tablett tablette
tabletten computer kalender pinnwand halt halte halbe fest hilfe zusammen euch dich mich mir dir
uns jemand toll schön leise laut aufräumen hausaufgaben achtung spielt gegen bremen neue
pläne norden morgens abends`
	.split(/\s+/)
	.filter(Boolean);

/** Namen als Vosk-Wörter: klein, nur Buchstaben („Oma Gisela“ → oma, gisela) */
function nameWords(names: string[]): string[] {
	return names.flatMap((n) =>
		n
			.toLowerCase()
			.split(/[^a-zäöüß]+/)
			.filter((w) => w.length >= 2)
	);
}

/**
 * Grammatik (JSON) für den Vosk-Erkenner: Aktivierungswort, Füllwörter, die Namen der Familie
 * (damit „Hallo Lina“ nicht aufweckt) und Unbekanntes. Wörter, die das Modell nicht kennt,
 * übergeht Vosk.
 */
export function wakeGrammar(wake: string, names: string[] = []): string {
	const own = new Set(wake.split(' '));
	// Das zweite Wort des Aktivierungsworts darf nicht allein vorkommen – sonst würde es
	// „gestohlen“; „hallo“ allein bleibt („Hallo Papa“ soll nicht aufwecken).
	const words = [...FILLER, ...nameWords(names)].filter((w) => !own.has(w) || w === 'hallo');
	return JSON.stringify([wake, ...new Set(words), '[unk]']);
}

/**
 * Wurde das Aktivierungswort gehört? Im Endergebnis (nach einer Pause) genügt es; in
 * Zwischenergebnissen erst, wenn schon ein weiteres Wort folgt – vorher kann der Erkenner
 * „Hallo Tante …“ noch kurz für „Hallo Tablet“ halten.
 */
export function wakeHeard(text: string, wake: string, final: boolean): boolean {
	const words = text.toLowerCase().split(/\s+/).filter(Boolean);
	const target = wake.split(' ');
	for (let i = 0; i + target.length <= words.length; i++) {
		if (!target.every((w, j) => words[i + j] === w)) continue;
		if (final || i + target.length < words.length) return true;
	}
	return false;
}
