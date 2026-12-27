// Setzt die Test-Datenbank zurück (nur für E2E-Tests!).
import { rm } from 'node:fs/promises';
import postgres from 'postgres';

const url = process.env.DATABASE_URL;
if (!url || !/test/.test(url)) {
	console.error('Abbruch: DATABASE_URL muss auf eine Test-Datenbank zeigen.');
	process.exit(1);
}
const sql = postgres(url, { onnotice: () => {} });
await sql`DROP SCHEMA IF EXISTS drizzle CASCADE`;
await sql`DROP SCHEMA public CASCADE`;
await sql`CREATE SCHEMA public`;
await sql.end();
// Sicherungsordner der Tests leeren (nur die eigens dafür angelegten)
for (const dir of [process.env.UPDATE_BACKUP_DIR, process.env.DAILY_BACKUP_DIR]) {
	if (dir && dir.includes('famhub-e2e-backups-')) await rm(dir, { recursive: true, force: true });
}
console.log('Test-Datenbank zurückgesetzt.');
