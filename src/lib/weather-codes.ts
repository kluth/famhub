/** WMO-Wettercodes (Open-Meteo) → deutsche Beschreibung und Symbol. */
const CODES: Record<number, { label: string; day: string; night?: string }> = {
	0: { label: 'Klar', day: '☀️', night: '🌙' },
	1: { label: 'Überwiegend klar', day: '🌤️', night: '🌙' },
	2: { label: 'Teilweise bewölkt', day: '⛅', night: '☁️' },
	3: { label: 'Bedeckt', day: '☁️' },
	45: { label: 'Nebel', day: '🌫️' },
	48: { label: 'Reifnebel', day: '🌫️' },
	51: { label: 'Leichter Nieselregen', day: '🌦️', night: '🌧️' },
	53: { label: 'Nieselregen', day: '🌦️', night: '🌧️' },
	55: { label: 'Starker Nieselregen', day: '🌧️' },
	56: { label: 'Gefrierender Nieselregen', day: '🌧️' },
	57: { label: 'Gefrierender Nieselregen', day: '🌧️' },
	61: { label: 'Leichter Regen', day: '🌦️', night: '🌧️' },
	63: { label: 'Regen', day: '🌧️' },
	65: { label: 'Starker Regen', day: '🌧️' },
	66: { label: 'Gefrierender Regen', day: '🌧️' },
	67: { label: 'Gefrierender Regen', day: '🌧️' },
	71: { label: 'Leichter Schneefall', day: '🌨️' },
	73: { label: 'Schneefall', day: '🌨️' },
	75: { label: 'Starker Schneefall', day: '❄️' },
	77: { label: 'Schneegriesel', day: '🌨️' },
	80: { label: 'Regenschauer', day: '🌦️', night: '🌧️' },
	81: { label: 'Regenschauer', day: '🌧️' },
	82: { label: 'Heftige Regenschauer', day: '⛈️' },
	85: { label: 'Schneeschauer', day: '🌨️' },
	86: { label: 'Starke Schneeschauer', day: '❄️' },
	95: { label: 'Gewitter', day: '⛈️' },
	96: { label: 'Gewitter mit Hagel', day: '⛈️' },
	99: { label: 'Gewitter mit Hagel', day: '⛈️' }
};

export function describeWeather(code: number, isDay = true): { label: string; icon: string } {
	const entry = CODES[code];
	if (!entry) return { label: 'Unbekannt', icon: '🌡️' };
	return { label: entry.label, icon: isDay ? entry.day : (entry.night ?? entry.day) };
}

export const SNOW_CODES = new Set([71, 73, 75, 77, 85, 86]);
export const STORM_CODES = new Set([95, 96, 99]);

/** Ein kurzer, kinderfreundlicher Tipp für den Tag. */
export function dailyHint(day: {
	code: number;
	tempMax: number;
	tempMin: number;
	precipitationProbability: number | null;
}): string | null {
	if (STORM_CODES.has(day.code)) return 'Heute kann es gewittern ⚡';
	if (SNOW_CODES.has(day.code)) return 'Es schneit – Mütze und Handschuhe! 🧤';
	if ((day.precipitationProbability ?? 0) >= 50) return 'Regenjacke oder Schirm mitnehmen ☔';
	if (day.tempMin <= 0) return 'Frostig – warm anziehen 🧣';
	if (day.tempMax >= 28) return 'Heiß – viel trinken und Sonnencreme 🧴';
	return null;
}
