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
	WEATHER_API_URL: {
		description: 'Open-Meteo-Forecast-Endpunkt (für Tests/Mirror überschreibbar)',
		schema: (value) => value || 'https://api.open-meteo.com/v1/forecast'
	},
	GEOCODING_API_URL: {
		description: 'Open-Meteo-Geocoding-Endpunkt',
		schema: (value) => value || 'https://geocoding-api.open-meteo.com/v1/search'
	},
	MAP_TILE_URL: {
		description:
			'Kartenkacheln, Vorgabe für die Server-Administration (nur für Tests überschreiben)',
		schema: (value) => value || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
	},
	MAP_GEOCODER_URL: {
		description:
			'Ortssuche (Nominatim), Vorgabe für die Server-Administration (nur für Tests überschreiben)',
		schema: (value) => value || 'https://nominatim.openstreetmap.org'
	},
	GOOGLE_CLIENT_ID: {
		description:
			'Veraltet: Google-Zugang wird in der Server-Administration eingetragen. Steht er noch hier, übernimmt FamHub ihn einmalig in die Datenbank.',
		schema: (value) => value || undefined
	},
	GOOGLE_CLIENT_SECRET: {
		description: 'Veraltet: siehe GOOGLE_CLIENT_ID',
		schema: (value) => value || undefined
	},
	GOOGLE_AUTH_URL: {
		description: 'Google-OAuth-Endpunkte (nur für Tests überschreiben)',
		schema: (value) => value || 'https://accounts.google.com/o/oauth2/v2/auth'
	},
	GOOGLE_TOKEN_URL: {
		description: 'Google-Token-Endpunkt',
		schema: (value) => value || 'https://oauth2.googleapis.com/token'
	},
	GOOGLE_REVOKE_URL: {
		description: 'Google-Endpunkt zum Widerrufen von Tokens',
		schema: (value) => value || 'https://oauth2.googleapis.com/revoke'
	},
	GOOGLE_CALENDAR_API_URL: {
		description: 'Google-Calendar-API',
		schema: (value) => value || 'https://www.googleapis.com/calendar/v3'
	},
	DWD_POLLEN_URL: {
		description: 'Pollenflug-Gefahrenindex des Deutschen Wetterdienstes (Nur für Tests)',
		schema: (value) =>
			value || 'https://opendata.dwd.de/climate_environment/health/alerts/s31fg.json'
	},
	BRIGHTSKY_API_URL: {
		description: 'Bright Sky (amtliche DWD-Wetterwarnungen; nur für Tests überschreiben)',
		schema: (value) => value || 'https://api.brightsky.dev'
	},
	SCHOOL_HOLIDAYS_API_URL: {
		description: 'OpenHolidays-API für Schulferien (nur für Tests überschreiben)',
		schema: (value) => value || 'https://openholidaysapi.org'
	},
	ANTHROPIC_API_URL: {
		description: 'Anthropic-API für das Verstehen freier Sätze (nur für Tests überschreiben)',
		schema: (value) => value || 'https://api.anthropic.com'
	},
	GOOGLE_PHOTOS_PICKER_URL: {
		description: 'Google-Photos-Picker-API (Fotos für den Bildschirmschoner)',
		schema: (value) => value || 'https://photospicker.googleapis.com/v1'
	},
	VAPID_PUBLIC_KEY: {
		description:
			'Optional: öffentlicher VAPID-Schlüssel für Web Push (sonst wird ein Paar erzeugt und in der Datenbank gespeichert)',
		schema: (value) => value || undefined
	},
	VAPID_PRIVATE_KEY: {
		description: 'Optional: privater VAPID-Schlüssel (gehört zum öffentlichen)',
		schema: (value) => value || undefined
	},
	VAPID_SUBJECT: {
		description:
			'Kontakt für Push-Dienste: mailto:-Adresse oder https-URL (Standard: ORIGIN der App)',
		schema: (value) => value || undefined
	},
	PUSH_ALLOW_ANY_ENDPOINT: {
		description:
			'Nur für Tests: Push-Abos an beliebige Adressen erlauben (sonst nur bekannte Push-Dienste per https)',
		schema: (value) => value === 'true'
	},
	VOICE_STT_URL: {
		description:
			'Optional: Basis-Adresse eines OpenAI-kompatiblen Whisper-Dienstes für die Sprachsteuerung, z. B. http://whisper:8000',
		schema: (value) => (value || '').replace(/\/+$/, '') || undefined
	},
	VOICE_STT_MODEL: {
		description: 'Whisper-Modell für die Sprachsteuerung (Standard: Systran/faster-whisper-small)',
		schema: (value) => value || 'Systran/faster-whisper-small'
	},
	VOICE_TTS_MODEL: {
		description:
			'Stimme für die Sprachausgabe über den Whisper-Dienst (Piper, Standard: speaches-ai/piper-de_DE-thorsten-medium)',
		schema: (value) => value || 'speaches-ai/piper-de_DE-thorsten-medium'
	},
	ELEVENLABS_API_URL: {
		description: 'Nur für Tests: Adresse der ElevenLabs-API (Standard: https://api.elevenlabs.io)',
		schema: (value) => (value || 'https://api.elevenlabs.io').replace(/\/+$/, '')
	},
	MEALDB_API_URL: {
		description:
			'Nur für Tests: Adresse von TheMealDB (Standard: https://www.themealdb.com/api/json/v1/1)',
		schema: (value) => (value || 'https://www.themealdb.com/api/json/v1/1').replace(/\/+$/, '')
	},
	MARKTGURU_WEB_URL: {
		description: 'Nur für Tests: Webseite von marktguru (Standard: https://www.marktguru.de)',
		schema: (value) => (value || 'https://www.marktguru.de').replace(/\/+$/, '')
	},
	MARKTGURU_API_URL: {
		description: 'Nur für Tests: API von marktguru (Standard: https://api.marktguru.de/api/v1)',
		schema: (value) => (value || 'https://api.marktguru.de/api/v1').replace(/\/+$/, '')
	},
	PICNIC_API_URL: {
		description:
			'Nur für Tests: Adresse der Picnic-API (Standard: der Picnic-Shop des gewählten Landes)',
		schema: (value) => (value || '').replace(/\/+$/, '')
	},
	FLASCHENPOST_URL: {
		description:
			'Nur für Tests: Adresse des Flaschenpost-Shops (Standard: https://www.flaschenpost.de)',
		schema: (value) => (value || 'https://www.flaschenpost.de').replace(/\/+$/, '')
	},
	UNTIS_API_URL: {
		description:
			'Nur für Tests: Adresse eines WebUntis-Servers für alle Schulen (Standard: der Server der Schule)',
		schema: (value) => (value || '').replace(/\/+$/, '')
	},
	UNTIS_SCHOOLSEARCH_URL: {
		description:
			'Nur für Tests: Adresse der WebUntis-Schulsuche (Standard: https://mobile.webuntis.com/ms/schoolquery2)',
		schema: (value) => value || 'https://mobile.webuntis.com/ms/schoolquery2'
	},
	TRANSITOUS_API_URL: {
		description: 'Nur für Tests: Adresse der Fahrplan-API (Standard: https://api.transitous.org)',
		schema: (value) => (value || 'https://api.transitous.org').replace(/\/+$/, '')
	},
	DHL_API_URL: {
		description:
			'Nur für Tests: Adresse der DHL-Sendungsverfolgung (Standard: https://api-eu.dhl.com)',
		schema: (value) => (value || 'https://api-eu.dhl.com').replace(/\/+$/, '')
	},
	OPENFOODFACTS_API_URL: {
		description:
			'Nur für Tests: Adresse von Open Food Facts (Standard: https://world.openfoodfacts.org)',
		schema: (value) => (value || 'https://world.openfoodfacts.org').replace(/\/+$/, '')
	},
	SPOONACULAR_API_URL: {
		description:
			'Nur für Tests: Adresse der Spoonacular-API (Standard: https://api.spoonacular.com)',
		schema: (value) => (value || 'https://api.spoonacular.com').replace(/\/+$/, '')
	},
	ALLOW_PRIVATE_FETCH: {
		description:
			'Nur für Tests: Abfuhrkalender auch per http und aus dem lokalen Netz laden (sonst nur öffentliche https-Adressen)',
		schema: (value) => value === 'true'
	},
	REMINDER_INTERVAL_SECONDS: {
		description: 'Wie oft nach fälligen Termin-Erinnerungen geschaut wird (Standard: 60)',
		schema: (value) => {
			const n = Number(value || 60);
			return Number.isFinite(n) && n >= 1 ? n : 60;
		}
	},
	DAILY_NOTICE_HOUR: {
		description:
			'Ab dieser Stunde (Ortszeit der Familie) kommen Hinweise für morgen, z. B. Geburtstage (Standard: 18)',
		schema: (value) => {
			const n = Number(value || 18);
			return Number.isInteger(n) && n >= 0 && n <= 23 ? n : 18;
		}
	},
	SPEAKER_MODEL: {
		description:
			'Sprecher-Modell für die Stimmerkennung (ONNX, Standard: ./models/speaker/wespeaker-resnet34.onnx – steckt im Docker-Image)',
		schema: (value) => value || 'models/speaker/wespeaker-resnet34.onnx'
	},
	AI_TOOLS_DIR: {
		description:
			'Ordner für die KI-Programme der Abos (Claude Code, Codex, Gemini CLI), installiert aus den Einstellungen (Standard: ~/.famhub-tools)',
		schema: (value) => value || undefined
	},
	AI_CLI_DIR: {
		description:
			'Nur für Tests: Ordner mit eigenen Programmen claude, codex und gemini statt der installierten',
		schema: (value) => value || undefined
	},
	FAMHUB_VERSION: {
		description: 'Version des Images (setzt der Build)',
		schema: (value) => value || 'dev'
	},
	UPDATE_BACKUP_DIR: {
		description:
			'Ordner für die Sicherung vor jedem Update (Compose: eigenes Volume). Leer = ./backups/vor-updates',
		schema: (value) => value || 'backups/vor-updates'
	},
	DAILY_BACKUP_DIR: {
		description:
			'Ordner der täglichen Sicherungen (Compose: ./backups, nur lesend) – für die Warnung bei alten Sicherungen',
		schema: (value) => value || undefined
	},
	MIGRATIONS_DIR: {
		description: 'Ordner mit den SQL-Migrationen (Standard: ./drizzle)',
		schema: (value) => value || 'drizzle'
	}
});
