/**
 * Betriebsampel: was am Server nicht stimmt. Reine Logik, damit sie testbar ist; der Server
 * füllt die Fakten und schickt neue Meldungen an alle Server-Admins.
 */

export type OpsFacts = {
	now: Date;
	/** Letztes Update mit Sicherung davor */
	update: { at: string; to: string; backupError: string | null } | null;
	/** Jüngste tägliche Sicherung; 'none' = Ordner leer; null = nicht eingebunden */
	daily: { at: Date } | 'none' | null;
	adminCount: number;
	pushReady: boolean;
};

export type OpsLevel = 'ok' | 'warn' | 'bad';

export type OpsItem = {
	key: string;
	level: OpsLevel;
	title: string;
	detail: string;
	/** Als Mitteilung an die Admins schicken (einmal je key) */
	push: boolean;
};

/** Ab so viel Stunden gilt die tägliche Sicherung als ausgefallen */
export const DAILY_STALE_HOURS = 36;

export function opsItems(f: OpsFacts): OpsItem[] {
	const items: OpsItem[] = [];
	if (f.update?.backupError) {
		items.push({
			key: `update-backup:${f.update.at}`,
			level: 'warn',
			title: 'Sicherung vor dem letzten Update fehlgeschlagen',
			detail: `Update auf ${f.update.to}: ${f.update.backupError}. Die tägliche Sicherung gibt es weiterhin.`,
			push: true
		});
	}
	if (f.daily === 'none') {
		items.push({
			key: 'daily-none',
			level: 'bad',
			title: 'Keine tägliche Sicherung gefunden',
			detail: 'Im Sicherungsordner liegt keine Datei. Läuft der Dienst „backup“?',
			push: true
		});
	} else if (f.daily) {
		const hours = (f.now.getTime() - f.daily.at.getTime()) / 3_600_000;
		if (hours > DAILY_STALE_HOURS) {
			const days = Math.floor(hours / 24);
			items.push({
				// einmal je Tag erinnern, solange es so bleibt
				key: `daily-stale:${f.now.toISOString().slice(0, 10)}`,
				level: 'bad',
				title: 'Tägliche Sicherung ist zu alt',
				detail: `Die jüngste Sicherung ist ${days === 1 ? 'einen Tag' : `${days} Tage`} alt. Läuft der Dienst „backup“?`,
				push: true
			});
		}
	}
	if (f.adminCount < 2) {
		items.push({
			key: 'one-admin',
			level: 'warn',
			title: 'Nur ein Server-Admin',
			detail:
				'Fällt diese Person aus, kommt niemand an Sicherungen, Google-Zugang und Familien. Bitte unten einen zweiten Admin festlegen.',
			push: false
		});
	}
	if (!f.pushReady) {
		items.push({
			key: 'no-push',
			level: 'warn',
			title: 'Kein Admin bekommt Mitteilungen',
			detail:
				'Betriebsmeldungen kommen nur per Push. Bitte am Handy unter „Mitteilungen“ einschalten.',
			push: false
		});
	}
	return items;
}

export function opsLevel(items: OpsItem[]): OpsLevel {
	if (items.some((i) => i.level === 'bad')) return 'bad';
	if (items.some((i) => i.level === 'warn')) return 'warn';
	return 'ok';
}
