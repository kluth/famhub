/**
 * Updates ohne Bauchschmerzen: Bevor eine neue Version die Datenbank umbaut, sichert FamHub
 * sie mit pg_dump in den Update-Ordner. Was passiert ist, steht in den Server-Einstellungen
 * (`update.last`) und auf der Admin-Seite – mit Anleitung zum Zurückrollen.
 */
import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { mkdir, readFile, readdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { createGzip } from 'node:zlib';
import { sql } from 'drizzle-orm';
import {
	DAILY_BACKUP_DIR,
	DATABASE_URL,
	FAMHUB_VERSION,
	MIGRATIONS_DIR,
	UPDATE_BACKUP_DIR
} from '$app/env/private';
import { db } from './db/index.js';
import { forOlderServers } from './dump-compat.js';
import { getSetting, setSetting } from './settings.js';

/** So viele Sicherungen vor Updates bleiben liegen */
export const KEEP_UPDATE_BACKUPS = 5;
const DUMP_TIMEOUT_MS = 10 * 60 * 1000;

export type UpdateRecord = {
	at: string;
	from: string | null;
	to: string;
	migrations: string[];
	backup: { file: string; bytes: number } | null;
	/** Sicherung gescheitert oder übersprungen (Grund) */
	backupError: string | null;
};

type Journal = { entries: { when: number; tag: string }[] };

/** Migrationen, die noch nicht in der Datenbank sind; null = leere Datenbank (Neuinstallation) */
export async function pendingMigrations(): Promise<string[] | null> {
	const journal = JSON.parse(
		await readFile(join(MIGRATIONS_DIR, 'meta', '_journal.json'), 'utf8')
	) as Journal;
	let last: number;
	try {
		const rows = await db.execute<{ last: string | null }>(
			sql`select max(created_at)::text as last from drizzle.__drizzle_migrations`
		);
		const value = rows[0]?.last;
		if (value == null) return null;
		last = Number(value);
	} catch {
		return null;
	}
	return journal.entries.filter((e) => e.when > last).map((e) => e.tag);
}

function stamp(now: Date) {
	return now.toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-');
}

/** Name einer Sicherungsdatei: nur Buchstaben, Ziffern, Punkt, Minus */
export function backupName(version: string, now: Date) {
	const v = version.replace(/[^a-zA-Z0-9.]/g, '-').slice(0, 40) || 'dev';
	return `famhub-vor-${v}-${stamp(now)}.sql.gz`;
}

export function isBackupName(name: string) {
	return /^famhub-vor-[a-zA-Z0-9.-]+-\d{8}-\d{4}\.sql\.gz$/.test(name);
}

/** pg_dump in eine gzip-Datei. Wirft mit verständlicher Meldung. */
export async function dumpDatabase(file: string): Promise<number> {
	const child = spawn('pg_dump', ['--clean', '--if-exists', '--no-owner', DATABASE_URL], {
		stdio: ['ignore', 'pipe', 'pipe']
	});
	let stderr = '';
	child.stderr.on('data', (d: Buffer) => (stderr = (stderr + d.toString()).slice(-500)));
	const exited = new Promise<number>((resolve, reject) => {
		child.on('error', reject);
		child.on('close', (code) => resolve(code ?? 1));
	});
	const timer = setTimeout(() => child.kill('SIGKILL'), DUMP_TIMEOUT_MS);
	try {
		await pipeline(
			child.stdout,
			forOlderServers(),
			createGzip(),
			createWriteStream(file, { mode: 0o600 })
		);
		const code = await exited;
		if (code !== 0) throw new Error(stderr.trim() || `pg_dump endete mit ${code}`);
		return (await stat(file)).size;
	} catch (e) {
		await rm(file, { force: true });
		if ((e as NodeJS.ErrnoException).code === 'ENOENT') {
			throw new Error('pg_dump ist nicht installiert', { cause: e });
		}
		throw e;
	} finally {
		clearTimeout(timer);
	}
}

export type BackupFile = { name: string; bytes: number; at: Date };

export async function listBackups(dir = UPDATE_BACKUP_DIR): Promise<BackupFile[]> {
	const names = await readdir(dir).catch(() => [] as string[]);
	const files: BackupFile[] = [];
	for (const name of names.filter(isBackupName)) {
		const info = await stat(join(dir, name)).catch(() => null);
		if (info?.isFile()) files.push({ name, bytes: info.size, at: info.mtime });
	}
	return files.sort((a, b) => b.at.getTime() - a.at.getTime());
}

async function pruneBackups() {
	const files = await listBackups();
	for (const old of files.slice(KEEP_UPDATE_BACKUPS)) {
		await rm(join(UPDATE_BACKUP_DIR, old.name), { force: true });
	}
}

/**
 * Vor den Migrationen aufrufen. Sichert nur, wenn wirklich umgebaut wird und schon Daten da
 * sind. Scheitert die Sicherung, startet FamHub trotzdem (die tägliche Sicherung gibt es ja
 * noch) – die Admin-Seite und eine Mitteilung an die Admins zeigen das dann.
 */
export async function backupBeforeMigrations(now = new Date()): Promise<UpdateRecord | null> {
	const pending = await pendingMigrations().catch(() => null);
	if (!pending?.length) return null;
	const from = await getSetting('version.current').catch(() => null);
	const record: UpdateRecord = {
		at: now.toISOString(),
		from,
		to: FAMHUB_VERSION,
		migrations: pending,
		backup: null,
		backupError: null
	};
	try {
		await mkdir(UPDATE_BACKUP_DIR, { recursive: true, mode: 0o700 });
		const name = backupName(FAMHUB_VERSION, now);
		console.log(`Update: sichere die Datenbank vor ${pending.length} Änderung(en) …`);
		const bytes = await dumpDatabase(join(UPDATE_BACKUP_DIR, name));
		record.backup = { file: name, bytes };
		console.log(`Update: Sicherung ${name} (${Math.round(bytes / 1024)} KB)`);
		await pruneBackups();
	} catch (e) {
		record.backupError = e instanceof Error ? e.message.slice(0, 300) : String(e);
		console.error('Update: Sicherung vor dem Update fehlgeschlagen', e);
	}
	return record;
}

/** Nach den Migrationen: Version merken und (falls umgebaut wurde) das Update festhalten */
export async function afterMigrations(record: UpdateRecord | null) {
	const before = await getSetting('version.current');
	if (record) await setSetting('update.last', JSON.stringify(record));
	if (before !== FAMHUB_VERSION) {
		await setSetting('version.current', FAMHUB_VERSION);
		if (before) await setSetting('version.previous', before);
	}
}

export async function lastUpdate(): Promise<UpdateRecord | null> {
	const raw = await getSetting('update.last');
	if (!raw) return null;
	try {
		return JSON.parse(raw) as UpdateRecord;
	} catch {
		return null;
	}
}

/** Jüngste tägliche Sicherung (Compose: Dienst „backup“) – null, wenn der Ordner fehlt */
export async function newestDailyBackup(): Promise<{ name: string; at: Date } | 'none' | null> {
	if (!DAILY_BACKUP_DIR) return null;
	const names = await readdir(DAILY_BACKUP_DIR).catch(() => null);
	if (!names) return null;
	let newest: { name: string; at: Date } | null = null;
	for (const name of names.filter((n) => /^famhub-.*\.sql\.gz$/.test(n))) {
		const info = await stat(join(DAILY_BACKUP_DIR, name)).catch(() => null);
		if (info?.isFile() && info.size > 0 && (!newest || info.mtime > newest.at)) {
			newest = { name, at: info.mtime };
		}
	}
	return newest ?? 'none';
}

export function updateBackupPath(name: string): string | null {
	return isBackupName(name) ? join(UPDATE_BACKUP_DIR, name) : null;
}

export const currentVersion = () => FAMHUB_VERSION;
