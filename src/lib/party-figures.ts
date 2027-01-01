/**
 * Eigene Cartoon-Figuren für den Spieleabend: großer Kopf, kleiner Körper, Gesicht mit Stimmung.
 * Alles als Bausteine beschrieben und im Browser als SVG gezeichnet – keine Bilddateien.
 */

export type Hair = 'kurz' | 'zopf' | 'locken' | 'lang' | 'seiten' | 'dutt' | 'stacheln' | 'keine';
export type Hat =
	| 'koch'
	| 'zauber'
	| 'kappe'
	| 'krone'
	| 'tuch'
	| 'kopfhoerer'
	| 'hut'
	| 'helm'
	| 'antenne'
	| 'stirnband';
export type Face = 'brille' | 'sonnenbrille' | 'augenklappe' | 'bart' | 'schnurrbart';
export type Outfit = 'fliege' | 'umhang' | 'kittel' | 'streifen' | 'stern' | 'reissverschluss';
export type Mood = 'idle' | 'happy' | 'sad' | 'think' | 'cheer' | 'locked' | 'talk' | 'wave';

export type FigureDef = {
	id: string;
	name: string;
	/** Hautfarbe (beim Roboter: Blech) */
	skin: string;
	hair: Hair;
	hairColor: string;
	/** Farbe der Kleidung */
	body: string;
	/** Akzentfarbe, auch für Pult und Namensschild */
	accent: string;
	hat?: Hat;
	hatColor?: string;
	face?: Face;
	outfit?: Outfit;
	/** Kastenkopf (Roboter) */
	box?: boolean;
};

export const FIGURES: FigureDef[] = [
	{
		id: 'kapitaenin',
		name: 'Kapitänin Flosse',
		skin: '#f1c27d',
		hair: 'lang',
		hairColor: '#3b2416',
		body: '#2f4f8f',
		accent: '#e8455a',
		hat: 'tuch',
		hatColor: '#e8455a',
		face: 'augenklappe',
		outfit: 'streifen'
	},
	{
		id: 'professor',
		name: 'Professor Knobel',
		skin: '#ffdbac',
		hair: 'seiten',
		hairColor: '#e8e8e8',
		body: '#f4f4f4',
		accent: '#2f7de1',
		face: 'brille',
		outfit: 'kittel'
	},
	{
		id: 'koechin',
		name: 'Köchin Pfeffer',
		skin: '#c68642',
		hair: 'kurz',
		hairColor: '#1d1a2b',
		body: '#ffffff',
		accent: '#f2a413',
		hat: 'koch',
		hatColor: '#ffffff',
		outfit: 'reissverschluss'
	},
	{
		id: 'zauberer',
		name: 'Zauberer Funkel',
		skin: '#f6d2b5',
		hair: 'lang',
		hairColor: '#cfcfcf',
		body: '#6a3fc7',
		accent: '#8e5be8',
		hat: 'zauber',
		hatColor: '#4b2a99',
		face: 'bart',
		outfit: 'stern'
	},
	{
		id: 'skaterin',
		name: 'Skaterin Kurve',
		skin: '#8d5524',
		hair: 'zopf',
		hairColor: '#1d1a2b',
		body: '#2aa35a',
		accent: '#2aa35a',
		hat: 'kappe',
		hatColor: '#f2a413',
		outfit: 'reissverschluss'
	},
	{
		id: 'dj',
		name: 'DJ Wummer',
		skin: '#e0ac85',
		hair: 'locken',
		hairColor: '#7a3b12',
		body: '#f26d2e',
		accent: '#f26d2e',
		hat: 'kopfhoerer',
		hatColor: '#1d1a2b',
		face: 'sonnenbrille'
	},
	{
		id: 'robo',
		name: 'Robo Bit',
		skin: '#aab8c8',
		hair: 'keine',
		hairColor: '#aab8c8',
		body: '#6b7b8f',
		accent: '#22c7d6',
		hat: 'antenne',
		hatColor: '#e8455a',
		box: true
	},
	{
		id: 'koenigin',
		name: 'Königin Glitzer',
		skin: '#ffdbac',
		hair: 'dutt',
		hairColor: '#f5c542',
		body: '#c2185b',
		accent: '#ff9db5',
		hat: 'krone',
		hatColor: '#ffd54a',
		outfit: 'umhang'
	},
	{
		id: 'detektiv',
		name: 'Detektiv Lupe',
		skin: '#f1c27d',
		hair: 'kurz',
		hairColor: '#5b3a1e',
		body: '#8a6a45',
		accent: '#c9a36b',
		hat: 'hut',
		hatColor: '#5b4632',
		face: 'schnurrbart'
	},
	{
		id: 'astronautin',
		name: 'Astronautin Sternchen',
		skin: '#c68642',
		hair: 'locken',
		hairColor: '#1d1a2b',
		body: '#e9eef5',
		accent: '#2f7de1',
		hat: 'helm',
		hatColor: '#bfe3ff',
		outfit: 'stern'
	},
	{
		id: 'sportlerin',
		name: 'Sportlerin Sprint',
		skin: '#f6d2b5',
		hair: 'zopf',
		hairColor: '#d2691e',
		body: '#2f7de1',
		accent: '#ffd54a',
		hat: 'stirnband',
		hatColor: '#e8455a',
		outfit: 'streifen'
	},
	{
		id: 'opa',
		name: 'Opa Lässig',
		skin: '#e0ac85',
		hair: 'seiten',
		hairColor: '#ffffff',
		body: '#1f8a8a',
		accent: '#7ee0a8',
		face: 'sonnenbrille',
		outfit: 'fliege'
	}
];

/** Der Moderator der Show – nicht wählbar */
export const HOST: FigureDef = {
	id: 'host',
	name: 'Rico Rampenlicht',
	skin: '#f1c27d',
	hair: 'stacheln',
	hairColor: '#2a1a40',
	body: '#5b2bb5',
	accent: '#ffd54a',
	outfit: 'fliege'
};

export const FIGURE_IDS = FIGURES.map((f) => f.id);

export function figureById(id: string | null | undefined): FigureDef {
	return FIGURES.find((f) => f.id === id) ?? (id === HOST.id ? HOST : FIGURES[0]);
}

/** Stimmung der Figur nach der Runde: gepunktet, daneben oder gar nicht geantwortet */
export function revealMood(p: { gained: number; answered: boolean; drawer?: boolean }): Mood {
	if (p.gained > 0) return 'cheer';
	if (p.drawer) return 'sad';
	return p.answered ? 'sad' : 'think';
}

/** Armwinkel (Grad, im Uhrzeigersinn) für links/rechts je Stimmung */
export function armAngles(mood: Mood): [number, number] {
	switch (mood) {
		case 'cheer':
			return [150, -150];
		case 'happy':
			return [40, -40];
		case 'sad':
			return [4, -4];
		case 'think':
			return [12, 137];
		case 'locked':
			return [-25, 25];
		case 'wave':
			return [12, -150];
		case 'talk':
			return [12, 130];
		default:
			return [14, -14];
	}
}
