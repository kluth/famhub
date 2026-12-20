// Setzt die Test-Datenbank zurück (nur für E2E-Tests!).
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
console.log('Test-Datenbank zurückgesetzt.');
