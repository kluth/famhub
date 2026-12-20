import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	DATABASE_URL: {
		description: 'PostgreSQL-Verbindung, z. B. postgres://user:pass@host:5432/famhub'
	},
	SETUP_TOKEN: {
		description:
			'Optional: festes Token für die Ersteinrichtung (sonst wird beim Start ein zufälliges ins Log geschrieben)',
		schema: (value) => value || undefined
	},
	MIGRATIONS_DIR: {
		description: 'Ordner mit den SQL-Migrationen (Standard: ./drizzle)',
		schema: (value) => value || 'drizzle'
	}
});
