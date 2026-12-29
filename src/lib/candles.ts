/**
 * Kerzen-Wächter (Einzelideen DZ-08, ON-09): „Kerzen an“ startet ihn. Sieht das Tablet
 * 10 Minuten niemanden, oder ist es abends spät, fragt FamHub nach, ob noch Kerzen brennen.
 */
export const CANDLE_AWAY_MS = 10 * 60_000;
/** Höchstens so oft nachfragen */
export const CANDLE_NAG_EVERY_MS = 30 * 60_000;
/** Abends ab 21:30 einmal nachfragen */
export const CANDLE_LATE_MIN = 21 * 60 + 30;
/** Nach so langer Zeit gilt der Wächter als vergessen und geht aus */
export const CANDLE_MAX_MS = 6 * 3_600_000;

export type CandleState = {
	since: number;
	/** Wann das Tablet zuletzt jemanden gesehen hat (oder null) */
	lastSeen: number | null;
	lastNag: number | null;
	now: number;
	/** Ortszeit in Minuten nach Mitternacht */
	localMinutes: number;
	/** Ortszeit-Minuten der letzten Nachfrage, wenn sie heute war (sonst null) */
	lastNagLocalToday: number | null;
};

export type CandleNag = 'away' | 'late' | 'expired' | null;

export function candleNag(s: CandleState): CandleNag {
	if (s.now - s.since >= CANDLE_MAX_MS) return 'expired';
	const recent = s.lastNag !== null && s.now - s.lastNag < CANDLE_NAG_EVERY_MS;
	const late =
		s.localMinutes >= CANDLE_LATE_MIN &&
		(s.lastNagLocalToday === null || s.lastNagLocalToday < CANDLE_LATE_MIN);
	if (late) return 'late';
	if (recent) return null;
	const seen = Math.max(s.since, s.lastSeen ?? 0);
	return s.now - seen >= CANDLE_AWAY_MS ? 'away' : null;
}

export function candleText(nag: Exclude<CandleNag, null>): string {
	switch (nag) {
		case 'away':
			return 'Brennen die Kerzen noch? Seit 10 Minuten hat das Tablet niemanden gesehen.';
		case 'late':
			return 'Es ist halb zehn – brennen noch Kerzen?';
		case 'expired':
			return 'Der Kerzen-Wächter lief seit 6 Stunden und ist jetzt aus. Sind alle Kerzen aus?';
	}
}

/** Häufige Durchsagen (DZ-17) – ein Tipp genügt */
export const ANNOUNCE_PRESETS = [
	'Essen ist fertig!',
	'Bitte alle runterkommen.',
	'In fünf Minuten geht es los.',
	'Zähne putzen und ab ins Bett.',
	'Bitte aufräumen.'
] as const;
