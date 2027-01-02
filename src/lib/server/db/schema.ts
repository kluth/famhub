import type { LetterProposal } from '#lib/letters.js';
import type { DeviceStatus } from '#lib/device-health.js';
import type { YearStats } from '#lib/memories.js';
import type { ChangeUndo } from '#lib/changes.js';
import type { TrashedEvent } from '#lib/trash.js';
import type { UntisPerson } from '#lib/school.js';
import type { OfferHit, PricePoint, SavingLine } from '#lib/acquisitions.js';
import {
	pgTable,
	pgEnum,
	uuid,
	text,
	boolean,
	integer,
	bigint,
	doublePrecision,
	timestamp,
	uniqueIndex,
	index,
	primaryKey,
	customType,
	jsonb,
	real,
	type AnyPgColumn
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const tstz = (name: string) => timestamp(name, { withTimezone: true });
const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => 'bytea' });

/** guest: Großeltern, Babysitterin, Besuch – mit Ablaufdatum (`guest_until`) */
export const memberRole = pgEnum('member_role', ['parent', 'child', 'guest']);
export const inviteKind = pgEnum('invite_kind', ['family', 'member']);
export const noteColor = pgEnum('note_color', ['yellow', 'pink', 'blue', 'green']);
export const calendarFilterScope = pgEnum('calendar_filter_scope', ['private', 'kiosk']);
export const choreRecurrence = pgEnum('chore_recurrence', [
	'once',
	'daily',
	'weekdays',
	'weekly',
	'weeks',
	'interval',
	'monthly',
	'yearly'
]);
export const choreAssignment = pgEnum('chore_assignment', ['each', 'rotating', 'anyone', 'pool']);
export const ledgerKind = pgEnum('ledger_kind', ['chore', 'undo', 'reward', 'adjust', 'bonus']);
export const countdownKind = pgEnum('countdown_kind', ['once', 'yearly', 'birthday']);
export const mealSlot = pgEnum('meal_slot', ['lunch', 'dinner']);
export const wasteType = pgEnum('waste_type', [
	'rest',
	'bio',
	'paper',
	'plastic',
	'glass',
	'bulky',
	'other'
]);

/** Login-fähige Konten (Erwachsene). Kinder haben kein Konto, nur ein Mitgliedsprofil. */
export const users = pgTable('users', {
	id: uuid('id').primaryKey().defaultRandom(),
	email: text('email').notNull().unique(),
	passwordHash: text('password_hash').notNull(),
	displayName: text('display_name').notNull(),
	isServerAdmin: boolean('is_server_admin').notNull().default(false),
	/** Bis wann „Was ist neu?“ gelesen ist (neue Konten: ab Anlage) */
	newsSeenAt: timestamp('news_seen_at', { withTimezone: true }).notNull().defaultNow(),
	createdAt: createdAt()
});

/** Mandant: eine Familie. Alle fachlichen Daten hängen an einer family_id. */
export const families = pgTable('families', {
	id: uuid('id').primaryKey().defaultRandom(),
	name: text('name').notNull(),
	timezone: text('timezone').notNull().default('Europe/Berlin'),
	/** Anzeigename des Wetterstandorts, z. B. „Bad Homburg, Hessen“ */
	locationName: text('location_name'),
	latitude: doublePrecision('latitude'),
	longitude: doublePrecision('longitude'),
	/** Adresse des Haushalts für Karten und Entfernungen (nur auf dem eigenen Server) */
	homeAddress: text('home_address'),
	homeLatitude: doublePrecision('home_latitude'),
	homeLongitude: doublePrecision('home_longitude'),
	/** Abfuhrkalender als iCal-Adresse (https) */
	wasteIcalUrl: text('waste_ical_url'),
	/** Letzter Abruf des Abfuhrkalenders (auch wenn er fehlschlug) */
	wasteSyncedAt: tstz('waste_synced_at'),
	wasteError: text('waste_error'),
	/** Sprachsteuerung am Tablet (Aktivierungswort + Whisper) */
	/** Orte von Terminen auf der Karte zeigen (sucht sie bei OpenStreetMap) */
	mapsEnabled: boolean('maps_enabled').notNull().default(true),
	voiceEnabled: boolean('voice_enabled').notNull().default(false),
	/** Aktivierungswort, eines aus VOICE_WAKE_WORDS */
	voiceWakeWord: text('voice_wake_word').notNull().default('hallo tablet'),
	/** Lokale Ausweichadresse im Heimnetz (P14), z. B. http://192.168.1.10:3000 */
	localUrl: text('local_url'),
	/** Kerzen-Wächter (DZ-08): seit wann Kerzen brennen, letzte Nachfrage */
	candlesSince: tstz('candles_since'),
	candlesNagAt: tstz('candles_nag_at'),
	/** Ideen-Glas (JJ-19): mitgelieferte Ideen verwenden */
	boredomDefaults: boolean('boredom_defaults').notNull().default(true),
	/** Spracherkennung: server (Whisper-Dienst) oder elevenlabs */
	voiceStt: text('voice_stt').notNull().default('server'),
	/** Sprachausgabe: server (Piper im Whisper-Dienst), elevenlabs oder tablet */
	voiceTts: text('voice_tts').notNull().default('server'),
	/** ElevenLabs-API-Schlüssel (Erkennung und Ausgabe), mit dem Server-Schlüssel verschlüsselt */
	voiceElevenKey: text('voice_eleven_key'),
	voiceElevenVoice: text('voice_eleven_voice'),
	/** ElevenLabs-Ansagen Satz für Satz speichern: wiederkehrende Sätze kosten dann nichts mehr */
	voiceCacheSentences: boolean('voice_cache_sentences').notNull().default(true),
	/** Nach einer Antwort kurz weiter zuhören, damit man nachfragen kann („und morgen?“) */
	voiceFollowUp: boolean('voice_follow_up').notNull().default(true),
	/** Anthropic-API-Schlüssel fürs Verstehen freier Sätze (Claude), verschlüsselt; leer = aus */
	voiceAiKey: text('voice_ai_key'),
	/** KI-Zugang: api (Anthropic-Schlüssel oben) oder ein Abo: claude, chatgpt, gemini */
	aiProvider: text('ai_provider').notNull().default('api'),
	/** Abo-Anmeldungen, verschlüsselt: Token aus `claude setup-token`, Codex-auth.json, Gemini-oauth_creds.json */
	aiClaudeToken: text('ai_claude_token'),
	/** Wann das Claude-Abo-Token gespeichert wurde (gilt ein Jahr) */
	aiClaudeTokenAt: timestamp('ai_claude_token_at', { withTimezone: true }),
	/** Obergrenze für die KI-Kosten (API-Schlüssel) je Monat in US-Cent; null = keine */
	aiMonthlyCapCents: integer('ai_monthly_cap_cents'),
	/** Letzte gelungene und letzte gescheiterte KI-Anfrage */
	aiLastOkAt: timestamp('ai_last_ok_at', { withTimezone: true }),
	aiLastError: text('ai_last_error'),
	aiLastErrorAt: timestamp('ai_last_error_at', { withTimezone: true }),
	/** Gewähltes Modell nicht mehr nutzbar: Hinweis, welches stattdessen lief */
	aiModelProblem: text('ai_model_problem'),
	aiCodexAuth: text('ai_codex_auth'),
	aiGeminiAuth: text('ai_gemini_auth'),
	/** Claude-Modell, eines aus VOICE_AI_MODELS */
	voiceAiModel: text('voice_ai_model').notNull().default('claude-opus-5-6'),
	/** Spoonacular-API-Schlüssel für die Rezeptsuche, verschlüsselt */
	recipeSpoonKey: text('recipe_spoon_key'),
	/** DHL-API-Schlüssel für die Paketverfolgung (verschlüsselt); leer = nur Links */
	dhlApiKey: text('dhl_api_key'),
	/** Postleitzahl für Supermarkt-Angebote (marktguru); leer = aus */
	offersZip: text('offers_zip'),
	/** Haushaltsbudget je Monat in Cent (null: kein Budget) – nur Eltern sehen es */
	budgetCents: integer('budget_cents'),
	/** Gewählte Märkte (marktguru-Kennung, z. B. „lidl“); leer = alle */
	offersRetailers: text('offers_retailers').array().notNull().default([]),
	/** Postleitzahl für Flaschenpost; leer = die der Angebote */
	flaschenpostZip: text('flaschenpost_zip'),
	/** Bildschirmschoner am Tablet: nach so vielen Minuten ohne Berührung (0 = aus) */
	screensaverMinutes: integer('screensaver_minutes').notNull().default(5),
	/** Sekunden je Foto in der Diashow */
	slideSeconds: integer('slide_seconds').notNull().default(15),
	/** Nachtruhe (volle Stunden): Bildschirm dunkel statt Fotos */
	nightStart: integer('night_start').notNull().default(22),
	nightEnd: integer('night_end').notNull().default(6),
	/** Ende der Nachtruhe an freien Tagen (Ferien, Feiertage; null: wie sonst) */
	holidayNightEnd: integer('holiday_night_end'),
	/** Schulstart-Checkliste: wird 3 Tage vor Ferienende zu Aufgaben der Schulkinder */
	schoolStartList: text('school_start_list')
		.array()
		.notNull()
		.default(
			sql`'{"🎒 Ranzen packen","✏️ Federmäppchen auffüllen","📚 Hausaufgaben fertig?","👟 Sportzeug waschen"}'::text[]`
		),
	/** Feste Müll-Rhythmen nach Feiertagen in der Woche verschieben */
	wasteShift: boolean('waste_shift').notNull().default(true),
	/** Morgenansicht am Tablet: so viele Minuten vor dem ersten Losgehen */
	morningLeadMinutes: integer('morning_lead_minutes').notNull().default(90),
	/** Wetter-Tipps (Regenjacke, Mütze, Sonnencreme) auf der Mitbringliste */
	morningWeather: boolean('morning_weather').notNull().default(true),
	/** Bei Regen, Schnee oder Glätte so viele Minuten früher los (0: aus) */
	morningWeatherBuffer: integer('morning_weather_buffer').notNull().default(0),
	/** Amtliche Wetterwarnungen (DWD) auf dem Tablet und als Mitteilung */
	weatherWarnings: boolean('weather_warnings').notNull().default(true),
	/** Räumpflicht: bei Schnee und Glätte die Aufgabe „Gehweg räumen und streuen“ */
	clearingDuty: boolean('clearing_duty').notNull().default(false),
	/** Bei der ersten Bewegung am Morgen den Tag ansagen */
	morningAnnounce: boolean('morning_announce').notNull().default(true),
	/** Morgen-Erinnerungen und dringende Aufgaben um diese Uhrzeit aufs Handy (null: aus) */
	notePushAt: text('note_push_at').default('06:30'),
	/** Dringende Aufgaben, die noch offen sind, um diese Uhrzeit nochmal (null: aus) */
	urgentAgainAt: text('urgent_again_at').default('16:00'),
	/** Anmeldung am Tablet per Gesicht / Stimme: off | relaxed | normal | strict */
	faceLevel: text('face_level').notNull().default('normal'),
	/** Nach der Anmeldung per Gesicht persönlich begrüßen (mit der eingestellten Stimme) */
	greetOnFace: boolean('greet_on_face').notNull().default(true),
	/** Begrüßungsart: nice (freundlich) | tease (liebevoll veräppeln) | mixed (mal so, mal so) */
	greetStyle: text('greet_style').notNull().default('nice'),
	/** Kamera am Tablet bleibt an und erkennt, wer vorbeikommt (dann Begrüßung ohne Antippen) */
	faceWatch: boolean('face_watch').notNull().default(false),
	/** Gesten vor dem Tablet (nur mit „Kamera bleibt an“) */
	gestures: boolean('gestures').notNull().default(true),
	/** Verkleidungstag: bis dahin meldet das Gesicht niemanden an und begrüßt niemanden */
	disguiseUntil: tstz('disguise_until'),
	/** „Wir haben Besuch“: bis dahin keine Namen, Medizin, Geld, Abwesenheiten, Nachrichten */
	visitorsUntil: tstz('visitors_until'),
	/** Party-Modus: Kamera aus, nur Uhr, Timer, Ablauf und Witze */
	partyUntil: tstz('party_until'),
	/** Fotos nach so vielen Monaten löschen (gemerkte bleiben); leer = nie */
	photoKeepMonths: integer('photo_keep_months'),
	/** Punkte für jedes Bringen und Abholen (0: keine) */
	escortPoints: integer('escort_points').notNull().default(5),
	/** Fahrer ohne Konto: Fahrgemeinschaft, Nachbarn (P16) */
	escortDrivers: text('escort_drivers')
		.array()
		.notNull()
		.default(sql`'{}'::text[]`),
	/** Extrapunkte, wer für ein fehlendes Kind eine Aufgabe übernimmt */
	standInBonus: integer('stand_in_bonus').notNull().default(2),
	/** P12: Am Tablet nur die Punkte der erkannten Person zeigen */
	pointsPrivate: boolean('points_private').notNull().default(false),
	/** Kinder-Sprachruhe (P12): ab der Schlafenszeit nur noch eine Geschichte, sonst „Psst“ */
	kidsQuiet: boolean('kids_quiet').notNull().default(false),
	/** Medienzeit-Konto (P12): Minuten je Woche, Sanduhr am Tablet – aus, bis Eltern es einschalten */
	mediaTime: boolean('media_time').notNull().default(false),
	/** Merkblatt der Schule (P20): so viele Stunden fieberfrei bzw. ohne Magen-Darm */
	schoolFeverHours: integer('school_fever_hours').notNull().default(24),
	schoolStomachHours: integer('school_stomach_hours').notNull().default(48),
	/** Pollen- und Hitzetag-Schritte (P20), leer: Standard */
	pollenSteps: text('pollen_steps')
		.array()
		.notNull()
		.default(sql`'{}'::text[]`),
	heatSteps: text('heat_steps')
		.array()
		.notNull()
		.default(sql`'{}'::text[]`),
	/** Kinderkrankentage je Kind und Elternteil im Jahr (Richtwert der Krankenkasse) */
	sickDayLimit: integer('sick_day_limit').notNull().default(15),
	/** Nachts (Nachtzeit oben) antwortet das Tablet nur auf dem Bildschirm, ohne Ton */
	whisperAtNight: boolean('whisper_at_night').notNull().default(true),
	/** Leise-/Call-Modus (P14): bis dahin antwortet das Tablet nur auf dem Bildschirm */
	quietUntil: timestamp('quiet_until', { withTimezone: true }),
	/** Wer ist im Call? (Mitglied; Kinder schicken ihm eine stille Nachricht statt zu rufen) */
	quietMemberId: uuid('quiet_member_id'),
	voiceIdLevel: text('voice_id_level').notNull().default('normal'),
	/** Bundesland (z. B. DE-NW) für landesweite Feiertage und Schulferien */
	state: text('state'),
	/** Pollenflug: Vorhersagegebiet des DWD (Teilregion, sonst Region) */
	pollenRegion: integer('pollen_region'),
	/** Babysitter: gewählter Giftnotruf (sonst nach Bundesland), allgemeine Hinweise, Modus bis */
	poisonCentre: text('poison_centre'),
	babysitterNote: text('babysitter_note'),
	babysitterUntil: tstz('babysitter_until'),
	/** Start-Vorlagen für Aufgaben („{Raum} aufräumen“) schon angelegt */
	choreTemplatesSeeded: boolean('chore_templates_seeded').notNull().default(false),
	disabledAt: tstz('disabled_at'),
	createdAt: createdAt()
});

/** Browser-Sitzung eines Erwachsenen (Handy/PC). id = SHA-256 des Tokens. */
export const sessions = pgTable(
	'sessions',
	{
		id: text('id').primaryKey(),
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		activeFamilyId: uuid('active_family_id').references(() => families.id, {
			onDelete: 'set null'
		}),
		expiresAt: tstz('expires_at').notNull(),
		/** „Android · Chrome“ – für „Wo bin ich angemeldet?“ und „Handy verloren“ (P14) */
		label: text('label').notNull().default(''),
		lastSeenAt: tstz('last_seen_at'),
		createdAt: createdAt()
	},
	(t) => [index('sessions_user_idx').on(t.userId)]
);

/** Person innerhalb einer Familie. Eltern sind mit einem Konto verknüpft, Kinder nicht. */
export const members = pgTable(
	'members',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
		role: memberRole('role').notNull(),
		displayName: text('display_name').notNull(),
		avatar: text('avatar').notNull(),
		color: text('color').notNull(),
		pinHash: text('pin_hash'),
		pinFailedAttempts: integer('pin_failed_attempts').notNull().default(0),
		pinLockedUntil: tstz('pin_locked_until'),
		/** Geburtstag (YYYY-MM-DD) */
		birthday: text('birthday'),
		/** Darf bei der Begrüßung liebevoll veräppelt werden (wenn die Familie das eingestellt hat) */
		teaseOk: boolean('tease_ok').notNull().default(true),
		/** Push-Benachrichtigungen je Art (nur für Mitglieder mit Konto relevant) */
		notifyCalendar: boolean('notify_calendar').notNull().default(true),
		notifyChores: boolean('notify_chores').notNull().default(true),
		notifyBoard: boolean('notify_board').notNull().default(true),
		notifyWaste: boolean('notify_waste').notNull().default(true),
		/** Fristen, Ferien-Vorwarnung, Bringen und Abholen */
		notifyOrga: boolean('notify_orga').notNull().default(true),
		/** Stundenplan-Änderungen und Pakete */
		notifyTravel: boolean('notify_travel').notNull().default(true),
		/** Medikamente, Vorsorge und Impfungen */
		notifyHealth: boolean('notify_health').notNull().default(true),
		/** Abstimmungen, Wünsche, Ausflüge und Sprachnachrichten */
		notifyFamily: boolean('notify_family').notNull().default(true),
		/** Meldungs-Budget (P14): Ruhezeit, laute Meldungen pro Stunde, ruhige Feiertage */
		notifyQuietFrom: text('notify_quiet_from'),
		notifyQuietTo: text('notify_quiet_to'),
		notifyLoudPerHour: integer('notify_loud_per_hour').notNull().default(0),
		notifyQuietHolidays: boolean('notify_quiet_holidays').notNull().default(false),
		/** Pollen, auf die die Person reagiert (DWD-Namen wie „Birke“) */
		pollenAllergies: text('pollen_allergies')
			.array()
			.notNull()
			.default(sql`'{}'::text[]`),
		/** Für den Babysitter: Allergien, Unverträglichkeiten, Hinweise; Schlafenszeit HH:MM */
		healthNotes: text('health_notes'),
		bedtime: text('bedtime'),
		/** Fairness (P12): Punkte dieser Person in Prozent (jüngere Kinder z. B. 150) */
		pointsFactor: integer('points_factor').notNull().default(100),
		/** Persönliches Wochenziel in Punkten */
		weekGoal: integer('week_goal'),
		/** Startseite am Tablet, wenn diese Person angemeldet ist (null: Vorlage nach Rolle/Alter) */
		startTopics: text('start_topics').array(),
		/** Darf am Tablet per Sprache nur mit seinem Namen Aufgaben abhaken (trotz PIN) */
		voiceByName: boolean('voice_by_name').notNull().default(false),
		/** P13: Themen der Wissensfragen für die Eltern merken (nur Kinder, aus bis die Eltern es einschalten) */
		topicsEnabled: boolean('topics_enabled').notNull().default(false),
		/** Kinderglaube: woran das Kind (noch) glaubt – das Tablet verrät es nie */
		beliefs: text('beliefs')
			.array()
			.notNull()
			.default(sql`'{}'::text[]`),
		/** Link für Verwandte ohne Konto: Wunschzettel ansehen und reservieren */
		wishToken: text('wish_token').unique(),
		/** Gast: Zugang endet hier – danach werden Merkmale und Konto gelöscht */
		guestUntil: tstz('guest_until'),
		/** Gast: Link für das eigene Handy (QR), Hash; gilt einmal */
		guestTokenHash: text('guest_token_hash').unique(),
		/** „Schwerer Tag“ (P18): bis dahin kein Necken, keine Vergleiche, einfühlsame Antworten */
		hardDayUntil: tstz('hard_day_until'),
		/** Die Person möchte am Tablet nicht erkannt und nicht begrüßt werden (selbst gewählt) */
		recognitionPaused: boolean('recognition_paused').notNull().default(false),
		/** Kind möchte „Allein zu Hause“: leise Begrüßung, stille Push an die Eltern */
		aloneHome: boolean('alone_home').notNull().default(false),
		/** „Ab 10“: Punkte und Sterne ausblenden, Abmachungen statt Aufgaben */
		hidePoints: boolean('hide_points').notNull().default(false),
		/** Kann noch nicht lesen (P12): das Tablet liest vor, was angetippt wird */
		readAloud: boolean('read_aloud').notNull().default(false),
		/** Barrierefreiheitsprofil (P14): Schrift in Prozent, langsamer und lauter sprechen */
		textScale: integer('text_scale').notNull().default(100),
		slowSpeech: boolean('slow_speech').notNull().default(false),
		loudSpeech: boolean('loud_speech').notNull().default(false),
		/** Grippe-Impfung im Herbst erinnern, auch unter 60 (P20) */
		fluOptIn: boolean('flu_opt_in').notNull().default(false),
		/** Sparziel (P12): eine Belohnung, auf die das Kind spart (Balken am Tablet) */
		savingGoalId: uuid('saving_goal_id'),
		/** Medienzeit je Woche in Minuten (null: kein Konto) */
		mediaWeekMinutes: integer('media_week_minutes'),
		/** So nennen die Kinder diese Person (Papa, Oma …) – damit „Sag Papa …“ ankommt */
		callName: text('call_name'),
		createdAt: createdAt()
	},
	(t) => [
		index('members_family_idx').on(t.familyId),
		uniqueIndex('members_family_user_uq').on(t.familyId, t.userId)
	]
);

/**
 * Einladungslinks.
 * - kind=family: Server-Admin lädt jemanden ein, eine neue Familie anzulegen.
 * - kind=member: Elternteil lädt einen weiteren Erwachsenen in die eigene Familie ein.
 */
export const invites = pgTable('invites', {
	id: uuid('id').primaryKey().defaultRandom(),
	tokenHash: text('token_hash').notNull().unique(),
	kind: inviteKind('kind').notNull(),
	familyId: uuid('family_id').references(() => families.id, { onDelete: 'cascade' }),
	label: text('label'),
	createdByUserId: uuid('created_by_user_id').references(() => users.id, {
		onDelete: 'set null'
	}),
	expiresAt: tstz('expires_at').notNull(),
	usedAt: tstz('used_at'),
	usedByUserId: uuid('used_by_user_id').references(() => users.id, { onDelete: 'set null' }),
	createdAt: createdAt()
});

/** Gekoppeltes Kiosk-Gerät (Tablet). Authentifiziert sich per langlebigem Geräte-Token. */
export const devices = pgTable(
	'devices',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		tokenHash: text('token_hash').notNull().unique(),
		/** Mitglied, das sich gerade per Avatar/PIN am Gerät angemeldet hat. */
		activeMemberId: uuid('active_member_id').references(() => members.id, {
			onDelete: 'set null'
		}),
		activeMemberExpiresAt: tstz('active_member_expires_at'),
		/** Wie angemeldet: pin, tap, face, voice, phone – Eltern nur mit Gesicht dürfen nichts ändern */
		activeMemberVia: text('active_member_via'),
		/** Kamera und Mikro aus (offene Hand oder Knopf), bis dahin */
		cameraOffUntil: tstz('camera_off_until'),
		/** Wer gerade vor dem Tablet ist (Gesichter), mit Zeitpunkt – für „Geheim vor …“ */
		presence: jsonb('presence').$type<{ ids: string[]; strangers: boolean; at: string }>(),
		lastSeenAt: tstz('last_seen_at'),
		/** Zuletzt gemeldeter Zustand: Akku, Selbsttest, Browser (siehe #lib/device-health) */
		status: jsonb('status').$type<DeviceStatus>(),
		statusAt: tstz('status_at'),
		/** Geräteprofil (P14): Raum, Bereiche, Personen, Nachtruhe, Kamera/Mikro – siehe #lib/device-profile */
		profile: jsonb('profile'),
		/** Ausweichadresse (P14): Anmeldung unter der lokalen Adresse und Ticket dorthin */
		altTokenHash: text('alt_token_hash').unique(),
		handoffHash: text('handoff_hash').unique(),
		handoffExpiresAt: tstz('handoff_expires_at'),
		/**
		 * Kopplung auf Zeit (Urlaubsgerät, Fernseher in der Ferienwohnung): letzter Tag in der
		 * Zeitzone der Familie und der Zeitpunkt danach. Danach gilt der Schlüssel nicht mehr und
		 * das Gerät wird gelöscht.
		 */
		lastDay: text('last_day'),
		expiresAt: tstz('expires_at'),
		revokedAt: tstz('revoked_at'),
		createdAt: createdAt()
	},
	(t) => [index('devices_family_idx').on(t.familyId)]
);

/** Laufender Kopplungsvorgang: Tablet zeigt einen Code, ein Elternteil bestätigt ihn. */
export const devicePairings = pgTable('device_pairings', {
	id: uuid('id').primaryKey().defaultRandom(),
	code: text('code').notNull().unique(),
	secretHash: text('secret_hash').notNull().unique(),
	familyId: uuid('family_id').references(() => families.id, { onDelete: 'cascade' }),
	deviceName: text('device_name'),
	/** „Ersetzt Tablet X“: Profil und Name übernehmen, das alte Gerät abmelden */
	replacesDeviceId: uuid('replaces_device_id'),
	/** Tablet oder Fernseher; Fernseher starten ohne Kamera und Mikro */
	deviceKind: text('device_kind'),
	/** Kopplung auf Zeit: letzter Tag und Ablauf (siehe devices) */
	deviceLastDay: text('device_last_day'),
	deviceExpiresAt: tstz('device_expires_at'),
	approvedByUserId: uuid('approved_by_user_id').references(() => users.id, {
		onDelete: 'cascade'
	}),
	expiresAt: tstz('expires_at').notNull(),
	createdAt: createdAt()
});

/** Pinnwand-Nachricht einer Familie */
export const posts = pgTable(
	'posts',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		authorMemberId: uuid('author_member_id').references(() => members.id, {
			onDelete: 'set null'
		}),
		text: text('text').notNull(),
		color: noteColor('color').notNull().default('yellow'),
		pinned: boolean('pinned').notNull().default(false),
		expiresAt: tstz('expires_at'),
		/** Zeitversetzte Überraschung: erst ab dann sichtbar (und dann die Mitteilung) */
		showAt: tstz('show_at'),
		/** Mitteilung zur zeitversetzten Nachricht verschickt */
		announcedAt: tstz('announced_at'),
		/** Geheim vor diesen Personen (nie angezeigt, nie im KI-Kontext; am Tablet nur ohne sie) */
		hiddenFrom: uuid('hidden_from')
			.array()
			.notNull()
			.default(sql`'{}'::uuid[]`),
		/** Privat: nur diese Person sieht den Eintrag (ältere Kinder) */
		privateTo: uuid('private_to').references(() => members.id, { onDelete: 'cascade' }),
		createdAt: createdAt()
	},
	(t) => [index('posts_family_idx').on(t.familyId, t.createdAt)]
);

/** Foto einer Pinnwand-Nachricht (höchstens eins je Nachricht, verschwindet mit ihr). */
export const postPhotos = pgTable(
	'post_photos',
	{
		postId: uuid('post_id')
			.primaryKey()
			.references(() => posts.id, { onDelete: 'cascade' }),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		mime: text('mime').notNull(),
		width: integer('width').notNull(),
		height: integer('height').notNull(),
		data: bytea('data').notNull(),
		thumb: bytea('thumb').notNull(),
		createdAt: createdAt()
	},
	(t) => [index('post_photos_family_idx').on(t.familyId)]
);

/** Einkaufsliste (z. B. Supermarkt, Drogerie). categoryOrder = Gang-Reihenfolge des Ladens. */
export const shoppingLists = pgTable(
	'shopping_lists',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		icon: text('icon').notNull().default('🛒'),
		categoryOrder: text('category_order').array(),
		position: integer('position').notNull().default(0),
		createdAt: createdAt()
	},
	(t) => [index('shopping_lists_family_idx').on(t.familyId)]
);

export const shoppingItems = pgTable(
	'shopping_items',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		listId: uuid('list_id')
			.notNull()
			.references(() => shoppingLists.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		quantity: text('quantity'),
		category: text('category').notNull(),
		checked: boolean('checked').notNull().default(false),
		checkedAt: tstz('checked_at'),
		/** Aus den Angeboten übernommen: Markt, Preis (Cent) und letzter Angebotstag */
		offerStore: text('offer_store'),
		offerPriceCents: integer('offer_price_cents'),
		/** Packungsgröße des übernommenen Angebots (darauf bezieht sich offerPriceCents) */
		offerPack: text('offer_pack'),
		offerValidTo: text('offer_valid_to'),
		addedByMemberId: uuid('added_by_member_id').references(() => members.id, {
			onDelete: 'set null'
		}),
		/** Geheim vor diesen Personen (nie angezeigt, nie im KI-Kontext; am Tablet nur ohne sie) */
		hiddenFrom: uuid('hidden_from')
			.array()
			.notNull()
			.default(sql`'{}'::uuid[]`),
		createdAt: createdAt()
	},
	(t) => [index('shopping_items_list_idx').on(t.listId)]
);

/** Gelernter Artikelkatalog pro Familie: Kategorie-Zuordnung und Kaufhäufigkeit für Vorschläge. */
export const shoppingCatalog = pgTable(
	'shopping_catalog',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		key: text('key').notNull(),
		name: text('name').notNull(),
		category: text('category').notNull(),
		timesUsed: integer('times_used').notNull().default(0),
		lastUsedAt: tstz('last_used_at').notNull().defaultNow(),
		/** Zuletzt bezahlter Preis in Cent, für die Menge in `priceQuantity` */
		priceCents: integer('price_cents'),
		priceQuantity: text('price_quantity'),
		priceAt: tstz('price_at')
	},
	(t) => [uniqueIndex('shopping_catalog_family_key_uq').on(t.familyId, t.key)]
);

/** Wann ein Artikel gekauft (abgehakt) wurde – daraus lernt FamHub den Nachkauf-Rhythmus. */
export const shoppingPurchases = pgTable(
	'shopping_purchases',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		key: text('key').notNull(),
		name: text('name').notNull(),
		/** Der abgehakte Listeneintrag (ohne Fremdschlüssel: die Liste wird geleert, die Historie bleibt) */
		itemId: uuid('item_id'),
		boughtAt: tstz('bought_at').notNull().defaultNow()
	},
	(t) => [
		index('shopping_purchases_family_key_idx').on(t.familyId, t.key),
		index('shopping_purchases_item_idx').on(t.itemId)
	]
);

/** „Nicht jetzt“ bei einem Nachkauf-Vorschlag: bis dahin nicht mehr vorschlagen. */
export const restockSnoozes = pgTable(
	'restock_snoozes',
	{
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		key: text('key').notNull(),
		until: tstz('until').notNull()
	},
	(t) => [primaryKey({ columns: [t.familyId, t.key] })]
);

/** Vorrat mit Haltbarkeit: was im Kühlschrank/Schrank steht und bis wann es gut ist. */
export const pantryItems = pgTable(
	'pantry_items',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		quantity: text('quantity'),
		barcode: text('barcode'),
		/** Mindestens haltbar bis (YYYY-MM-DD, Ortszeit der Familie) */
		expiresOn: text('expires_on').notNull(),
		/** item = eingeräumt mit MHD, leftover = Reste, opened = angebrochen (P9) */
		kind: text('kind', { enum: ['item', 'leftover', 'opened'] })
			.notNull()
			.default('item'),
		addedByMemberId: uuid('added_by_member_id').references(() => members.id, {
			onDelete: 'set null'
		}),
		createdAt: createdAt()
	},
	(t) => [index('pantry_items_family_idx').on(t.familyId, t.expiresOn)]
);

/**
 * Grundvorrat ohne MHD (P9): Mehl, Reis, Klopapier – mit Füllstand oder Stückzahl. Wird es
 * knapp, landet es auf der Einkaufsliste; abgehakt auf der Liste heißt wieder voll.
 */
export const staples = pgTable(
	'staples',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		level: text('level', { enum: ['full', 'half', 'low', 'empty'] })
			.notNull()
			.default('full'),
		/** Dauerartikel mit Bestand: Stückzahl und ab wann nachkaufen (beides optional) */
		count: integer('count'),
		minCount: integer('min_count'),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
		createdAt: createdAt()
	},
	(t) => [uniqueIndex('staples_family_name_idx').on(t.familyId, t.name)]
);

/** Gelernte Strichcodes: einmal benannt, beim nächsten Scan sofort erkannt (auch ohne Netz). */
export const barcodeNames = pgTable(
	'barcode_names',
	{
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		barcode: text('barcode').notNull(),
		name: text('name').notNull(),
		quantity: text('quantity'),
		updatedAt: tstz('updated_at').notNull().defaultNow()
	},
	(t) => [primaryKey({ columns: [t.familyId, t.barcode] })]
);

/**
 * Picnic-Konto der Familie (inoffizielle Schnittstelle). Gespeichert wird nur der Sitzungs-
 * schlüssel, verschlüsselt – nie das Passwort.
 */
export const picnicAccounts = pgTable('picnic_accounts', {
	familyId: uuid('family_id')
		.primaryKey()
		.references(() => families.id, { onDelete: 'cascade' }),
	email: text('email').notNull(),
	/** Land des Picnic-Shops: DE oder NL */
	country: text('country').notNull().default('DE'),
	authKey: text('auth_key').notNull(),
	/** Picnic verlangt noch den SMS-Code */
	pending2fa: boolean('pending_2fa').notNull().default(false),
	/** Name aus dem Picnic-Konto, zur Bestätigung */
	customerName: text('customer_name'),
	lastError: text('last_error'),
	connectedAt: createdAt()
});

/** Welches Picnic-Produkt zu einem Artikel der Einkaufsliste passt (gelernt beim Übertragen). */
export const picnicProducts = pgTable(
	'picnic_products',
	{
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		key: text('key').notNull(),
		productId: text('product_id').notNull(),
		name: text('name').notNull(),
		unitQuantity: text('unit_quantity'),
		priceCents: integer('price_cents'),
		imageId: text('image_id'),
		updatedAt: tstz('updated_at').notNull().defaultNow()
	},
	(t) => [primaryKey({ columns: [t.familyId, t.key] })]
);

/**
 * Andere Namen eines Artikels der Einkaufsliste (Suchbegriffe für Picnic): von der KI ergänzt
 * oder von Hand eingetragen. Leere Liste von der KI: „nichts Besseres gefunden“, nicht neu fragen.
 */
export const shoppingAliases = pgTable(
	'shopping_aliases',
	{
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		/** itemKey(name) */
		key: text('key').notNull(),
		terms: text('terms').array().notNull(),
		/** ai | manual */
		source: text('source').notNull(),
		/** Sprache des Shops, für den die Begriffe gelten (Picnic-Land) */
		country: text('country').notNull().default('DE'),
		updatedAt: tstz('updated_at').notNull().defaultNow()
	},
	(t) => [primaryKey({ columns: [t.familyId, t.key] })]
);

/** Welches Flaschenpost-Gebinde zu einem Artikel der Einkaufsliste passt (gemerkte Wahl). */
export const flaschenpostProducts = pgTable(
	'flaschenpost_products',
	{
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		key: text('key').notNull(),
		/** Artikelnummer im Shop */
		productKey: text('product_key').notNull(),
		/** Gebinde (Variante) */
		sku: text('sku').notNull(),
		name: text('name').notNull(),
		packaging: text('packaging'),
		priceCents: integer('price_cents'),
		updatedAt: tstz('updated_at').notNull().defaultNow()
	},
	(t) => [primaryKey({ columns: [t.familyId, t.key] })]
);

/** WebUntis-Zugang (Schüler- oder Elternkonto). Das Passwort ist verschlüsselt gespeichert. */
export const untisAccounts = pgTable(
	'untis_accounts',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		/** z. B. „neilo.webuntis.com“ */
		server: text('server').notNull(),
		/** Anmeldename der Schule bei WebUntis */
		school: text('school').notNull(),
		schoolName: text('school_name').notNull(),
		username: text('username').notNull(),
		password: text('password').notNull(),
		/** Gefundene Schüler bzw. Klassen zum Zuordnen */
		people: jsonb('people').$type<UntisPerson[]>().notNull().default([]),
		lastError: text('last_error'),
		syncedAt: tstz('synced_at'),
		createdAt: createdAt()
	},
	(t) => [index('untis_accounts_family_idx').on(t.familyId)]
);

/** Welches Kind welcher Stundenplan ist (Schüler oder Klasse) */
export const untisLinks = pgTable(
	'untis_links',
	{
		memberId: uuid('member_id')
			.primaryKey()
			.references(() => members.id, { onDelete: 'cascade' }),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		accountId: uuid('account_id')
			.notNull()
			.references(() => untisAccounts.id, { onDelete: 'cascade' }),
		/** 5 = Schüler, 1 = Klasse */
		elementType: integer('element_type').notNull(),
		elementId: integer('element_id').notNull(),
		elementName: text('element_name').notNull(),
		createdAt: createdAt()
	},
	(t) => [index('untis_links_account_idx').on(t.accountId)]
);

/** Stunden der nächsten zwei Wochen aus WebUntis (wird regelmäßig ersetzt) */
export const schoolLessons = pgTable(
	'school_lessons',
	{
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		day: text('day').notNull(),
		key: text('key').notNull(),
		start: text('start').notNull(),
		end: text('end').notNull(),
		period: integer('period'),
		subject: text('subject').notNull(),
		subjectLong: text('subject_long'),
		room: text('room'),
		teacher: text('teacher'),
		/** normal, cancelled (fällt aus) oder changed (Vertretung, Raum, Verlegung) */
		status: text('status').notNull(),
		note: text('note')
	},
	(t) => [
		primaryKey({ columns: [t.memberId, t.day, t.key] }),
		index('school_lessons_family_day_idx').on(t.familyId, t.day)
	]
);

/** Stundenplan von Hand (ohne WebUntis) und Hortzeiten, je Kind und Wochentag (P15) */
export const timetableEntries = pgTable(
	'timetable_entries',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		/** 1 = Montag … 5 = Freitag */
		weekday: integer('weekday').notNull(),
		start: text('start').notNull(),
		end: text('end').notNull(),
		subject: text('subject').notNull(),
		/** lesson = Unterricht, care = Hort/Betreuung */
		kind: text('kind').$type<'lesson' | 'care'>().notNull().default('lesson'),
		/** Gültig ab/bis (YYYY-MM-DD), leer = immer */
		validFrom: text('valid_from'),
		validUntil: text('valid_until'),
		createdAt: createdAt()
	},
	(t) => [index('timetable_entries_family_idx').on(t.familyId)]
);

/** Abgehakte Punkte des Schuljahres-Assistenten (je Kind und Schuljahresbeginn) */
export const schoolYearChecks = pgTable(
	'school_year_checks',
	{
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		/** Erster Schultag, z. B. 2027-08-16 */
		startsOn: text('starts_on').notNull(),
		item: text('item').notNull(),
		doneAt: timestamp('done_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [primaryKey({ columns: [t.memberId, t.startsOn, t.item] })]
);

/** Haltestellen für den Abfahrtsmonitor (Daten von Transitous) */
export const transitStops = pgTable(
	'transit_stops',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		stopId: text('stop_id').notNull(),
		name: text('name').notNull(),
		/** Eigener Name, z. B. „Schulbus“ */
		label: text('label'),
		walkMinutes: integer('walk_minutes').notNull().default(5),
		/** Nur diese Linien (leer = alle) */
		lines: text('lines').array().notNull().default([]),
		/** Fahrtziel enthält … (leer = alle Richtungen) */
		direction: text('direction'),
		/** Für wen (Morgenansicht); leer = alle */
		memberIds: uuid('member_ids').array().notNull().default([]),
		/** Auf der Startseite zeigen von … bis … (HH:MM) */
		showFrom: text('show_from').notNull().default('06:30'),
		showUntil: text('show_until').notNull().default('08:30'),
		/** Pendel-Hinweis: geplante Abfahrt (HH:MM), die beobachtet wird */
		watchTime: text('watch_time'),
		/** Fahrzeit bis zur Schule – um mit der ersten Stunde zu vergleichen */
		rideMinutes: integer('ride_minutes'),
		createdAt: createdAt()
	},
	(t) => [index('transit_stops_family_idx').on(t.familyId)]
);

/** Sendungen, auf die die Familie wartet */
export const parcels = pgTable(
	'parcels',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		carrier: text('carrier').notNull(),
		number: text('number').notNull(),
		label: text('label'),
		/** Für wen ist das Paket? */
		memberId: uuid('member_id').references(() => members.id, { onDelete: 'set null' }),
		/** Geschenk für `memberId`: Inhalt bleibt geheim (Tablet, Push, Liste der beschenkten Person) */
		gift: boolean('gift').notNull().default(false),
		addedByMemberId: uuid('added_by_member_id').references(() => members.id, {
			onDelete: 'set null'
		}),
		/** unknown, pre, transit, out, delivered, failed */
		status: text('status').notNull().default('unknown'),
		statusText: text('status_text'),
		location: text('location'),
		expectedFrom: tstz('expected_from'),
		expectedTo: tstz('expected_to'),
		deliveredAt: tstz('delivered_at'),
		checkedAt: tstz('checked_at'),
		lastError: text('last_error'),
		/** Geheim vor diesen Personen (nie angezeigt, nie im KI-Kontext; am Tablet nur ohne sie) */
		hiddenFrom: uuid('hidden_from')
			.array()
			.notNull()
			.default(sql`'{}'::uuid[]`),
		createdAt: createdAt()
	},
	(t) => [uniqueIndex('parcels_family_number_idx').on(t.familyId, t.carrier, t.number)]
);

/** Wichtige Nummern für den Babysitter (Eltern, Kinderarzt, Oma, Nachbarn) */
export const healthContacts = pgTable(
	'health_contacts',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		/** parent, doctor, family, other · für ein Kind: school, care, club */
		kind: text('kind').notNull(),
		name: text('name').notNull(),
		phone: text('phone').notNull(),
		email: text('email'),
		/** Gehört zu einem Kind (Schule, Kita, Hort, Verein) */
		memberId: uuid('member_id').references(() => members.id, { onDelete: 'cascade' }),
		note: text('note'),
		position: integer('position').notNull().default(0),
		createdAt: createdAt()
	},
	(t) => [index('health_contacts_family_idx').on(t.familyId)]
);

/** Erledigte Vorsorge-Untersuchungen (U1 … J1) je Kind */
export const checkups = pgTable(
	'checkups',
	{
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		code: text('code').notNull(),
		/** Datum der Untersuchung (YYYY-MM-DD), wenn bekannt */
		doneOn: text('done_on'),
		createdAt: createdAt()
	},
	(t) => [primaryKey({ columns: [t.memberId, t.code] })]
);

/** Impfungen: gegeben am und/oder fällig am (dann erinnert FamHub) */
export const vaccinations = pgTable(
	'vaccinations',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		givenOn: text('given_on'),
		dueOn: text('due_on'),
		note: text('note'),
		createdAt: createdAt()
	},
	(t) => [index('vaccinations_member_idx').on(t.memberId)]
);

/** Medikamente mit festen Uhrzeiten oder bei Bedarf, für einen Zeitraum */
export const medications = pgTable(
	'medications',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		dose: text('dose'),
		/** Uhrzeiten HH:MM (leer bei „bei Bedarf“) */
		times: text('times')
			.array()
			.notNull()
			.default(sql`'{}'::text[]`),
		startOn: text('start_on').notNull(),
		endOn: text('end_on'),
		asNeeded: boolean('as_needed').notNull().default(false),
		/** Bei Bedarf: Mindestabstand in Stunden */
		minHours: integer('min_hours'),
		/** Bei Bedarf: höchstens so oft in 24 Stunden */
		maxPerDay: integer('max_per_day'),
		note: text('note'),
		/** Diskret (P20): am Tablet nur 🩺 und Uhrzeit, kein Name */
		discreet: boolean('discreet').notNull().default(false),
		/** Behandlungsplan (P20): nur an diesen Tagen (1 = Starttag), leer: täglich */
		days: integer('days')
			.array()
			.notNull()
			.default(sql`'{}'::integer[]`),
		createdAt: createdAt()
	},
	(t) => [index('medications_family_idx').on(t.familyId)]
);

/** Zeckenstich (P20): Nachschau nach 7, 14 und 28 Tagen */
export const tickBites = pgTable(
	'tick_bites',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		bittenOn: text('bitten_on').notNull(),
		spot: text('spot'),
		/** Nachschau abgeschlossen (oder zur Ärztin) */
		closed: boolean('closed').notNull().default(false),
		createdAt: createdAt()
	},
	(t) => [index('tick_bites_family_idx').on(t.familyId)]
);

/** Hausapotheke (P20): was da ist, wann es abläuft, was angebrochen ist */
export const medicineCabinet = pgTable(
	'medicine_cabinet',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		/** „1 Flasche“, „noch halb voll“ */
		amount: text('amount'),
		expiresOn: text('expires_on'),
		openedOn: text('opened_on'),
		/** Nach dem Anbruch so viele Tage haltbar */
		openDays: integer('open_days'),
		low: boolean('low').notNull().default(false),
		note: text('note'),
		createdAt: createdAt()
	},
	(t) => [index('medicine_cabinet_family_idx').on(t.familyId)]
);

/** Gegebene Dosen: je Medikament, Tag und Uhrzeit einmal (bei Bedarf: tatsächliche Uhrzeit) */
export const medicationDoses = pgTable(
	'medication_doses',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		medicationId: uuid('medication_id')
			.notNull()
			.references(() => medications.id, { onDelete: 'cascade' }),
		day: text('day').notNull(),
		time: text('time').notNull(),
		givenAt: tstz('given_at').notNull().defaultNow(),
		/** Wer hat es gegeben/abgehakt? (null: am Tablet ohne Anmeldung, z. B. Babysitter) */
		givenBy: uuid('given_by').references(() => members.id, { onDelete: 'set null' })
	},
	(t) => [uniqueIndex('medication_doses_slot_idx').on(t.medicationId, t.day, t.time)]
);

/** Aufgabe/Ämtli. Wochentage: 1 = Montag … 7 = Sonntag. */
export const chores = pgTable(
	'chores',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		title: text('title').notNull(),
		icon: text('icon').notNull(),
		points: integer('points').notNull().default(5),
		recurrence: choreRecurrence('recurrence').notNull(),
		weekdays: integer('weekdays').array().notNull().default([]),
		assignment: choreAssignment('assignment').notNull(),
		assigneeIds: uuid('assignee_ids').array().notNull().default([]),
		/** Gewohnheit: wächst im Garten und blüht nach etwa sechs Wochen */
		habit: boolean('habit').notNull().default(false),
		/** Lokales Datum, ab dem der Garten zählt */
		habitSince: text('habit_since'),
		/** Alle N Tage (Rhythmus `interval`) */
		everyDays: integer('every_days'),
		/** Alle N Wochen, irgendwann in der Woche (Rhythmus `weeks`) */
		everyWeeks: integer('every_weeks'),
		/** Ab diesem Tag; Takt für „alle N Tage“, „monatlich“, „jährlich“ */
		anchor: text('anchor'),
		/** Nur in diesen Monaten (1–12), leer = immer */
		months: integer('months').array().notNull().default([]),
		/** Bis einschließlich (YYYY-MM-DD) */
		until: text('until'),
		/** Bei Regen ausgesetzt (z. B. Blumen gießen) */
		skipRain: boolean('skip_rain').notNull().default(false),
		/** Gehört zu einem Projekt („Frühjahrsputz“) */
		project: text('project'),
		/** Nachweis (P12): none = einfach abhaken, photo = mit Foto, parent = Eltern-Daumen */
		proof: text('proof').$type<'none' | 'photo' | 'parent'>().notNull().default('none'),
		/** Stichprobe in Prozent: so oft muss trotzdem ein Elternteil nachsehen */
		spotCheck: integer('spot_check').notNull().default(0),
		/** So oft fällt die Aufgabe im Zeitraum an (Wäsche: 3× am Tag) */
		rounds: integer('rounds').notNull().default(1),
		/** Steigt mit dem Haushalt: eine Runde je so vielen anwesenden Personen */
		roundsPer: integer('rounds_per'),
		/** Darf über das Ziel hinaus beliebig oft abgehakt werden (5 Waschmaschinen am Tag) */
		repeatable: boolean('repeatable').notNull().default(false),
		/** Punkte höchstens für so viele Erledigungen je Person und Zeitraum (null = jedes Mal) */
		pointsCap: integer('points_cap'),
		/** Dringend: oben und hervorgehoben, morgens (und nachmittags, falls offen) aufs Handy */
		urgent: boolean('urgent').notNull().default(false),
		archivedAt: tstz('archived_at'),
		createdAt: createdAt()
	},
	(t) => [index('chores_family_idx').on(t.familyId)]
);

/** Auswahlliste für Aufgaben-Vorlagen („Raum“: Küche, Bad, …) */
export const choreLists = pgTable(
	'chore_lists',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		items: text('items').array().notNull().default([]),
		createdAt: createdAt()
	},
	(t) => [uniqueIndex('chore_lists_name_uq').on(t.familyId, t.name)]
);

/** Aufgaben-Vorlage, optional mit Platzhaltern aus den Auswahllisten („{Raum} aufräumen“) */
export const choreTemplates = pgTable(
	'chore_templates',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		title: text('title').notNull(),
		icon: text('icon').notNull(),
		points: integer('points').notNull().default(5),
		createdAt: createdAt()
	},
	(t) => [index('chore_templates_family_idx').on(t.familyId)]
);

/** Aufgaben-Pool: „Nehm ich“ – eine Runde ist für diese Person reserviert, bis sie erledigt ist */
export const choreClaims = pgTable(
	'chore_claims',
	{
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		choreId: uuid('chore_id')
			.notNull()
			.references(() => chores.id, { onDelete: 'cascade' }),
		periodKey: text('period_key').notNull(),
		/** Runde („all“, „all#2“ …) */
		slot: text('slot').notNull(),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		createdAt: createdAt()
	},
	(t) => [primaryKey({ columns: [t.choreId, t.periodKey, t.slot] })]
);

/** Erledigung einer Aufgabe in einem Zeitraum (Tag, Woche oder einmalig). */
export const choreCompletions = pgTable(
	'chore_completions',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		choreId: uuid('chore_id')
			.notNull()
			.references(() => chores.id, { onDelete: 'cascade' }),
		/** z. B. 2026-12-20 (Tag), W2026-12-14 (Woche ab Montag) oder once */
		periodKey: text('period_key').notNull(),
		/** Mitglied bei „jeder“, sonst „all“: verhindert doppelte Erledigung */
		slot: text('slot').notNull(),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		/** Lokales Datum der Erledigung */
		doneOn: text('done_on').notNull(),
		points: integer('points').notNull(),
		/** P12: ok = gutgeschrieben, pending = wartet auf den Eltern-Daumen */
		status: text('status').$type<'ok' | 'pending'>().notNull().default('ok'),
		/** Punkte, die es ohne Abzug gäbe (für Teilpunkte) */
		fullPoints: integer('full_points'),
		/** Begründung bei Teilpunkten oder Ablehnung */
		reviewNote: text('review_note'),
		reviewedBy: uuid('reviewed_by').references(() => members.id, { onDelete: 'set null' }),
		/** Nachweisfoto (nachher; optional vorher) */
		photo: bytea('photo'),
		photoMime: text('photo_mime'),
		photoBefore: bytea('photo_before'),
		photoBeforeMime: text('photo_before_mime'),
		createdAt: createdAt()
	},
	(t) => [
		uniqueIndex('chore_completions_uq').on(t.choreId, t.periodKey, t.slot),
		index('chore_completions_family_idx').on(t.familyId, t.doneOn)
	]
);

/**
 * Punkte außerhalb der Aufgaben (Bringen/Abholen, fertige Abendroutine). Der Schlüssel macht
 * jede Gutschrift einmalig: escort:<Kind>:<bring|pick> bzw. evening:<Kind>, je Tag.
 */
export const bonusCredits = pgTable(
	'bonus_credits',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		key: text('key').notNull(),
		day: text('day').notNull(),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		points: integer('points').notNull(),
		createdAt: createdAt()
	},
	(t) => [
		uniqueIndex('bonus_credits_uq').on(t.familyId, t.key, t.day),
		index('bonus_credits_family_idx').on(t.familyId, t.createdAt)
	]
);

export const rewards = pgTable(
	'rewards',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		title: text('title').notNull(),
		icon: text('icon').notNull(),
		cost: integer('cost').notNull(),
		/** Nur für diese Kinder (leer: alle) – Belohnungen je Kind (P18) */
		memberIds: uuid('member_ids')
			.array()
			.notNull()
			.default(sql`'{}'::uuid[]`),
		/** Erst ab diesem Alter (null: jedes Alter); mit Kosten 0 ein Privileg */
		minAge: integer('min_age'),
		/** Grenzen (P12): höchstens so oft je Tag / je Woche und Kind */
		perDay: integer('per_day'),
		perWeek: integer('per_week'),
		/** Nur in diesem Zeitfenster (HH:MM) */
		fromTime: text('from_time'),
		toTime: text('to_time'),
		/** Gesperrt so viele Minuten vor der Schlafenszeit des Kindes */
		bedLock: integer('bed_lock'),
		/** Statt etwas Anfassbarem: so viele Minuten Medienzeit (P12) */
		mediaMinutes: integer('media_minutes'),
		archivedAt: tstz('archived_at'),
		createdAt: createdAt()
	},
	(t) => [index('rewards_family_idx').on(t.familyId)]
);

export const redemptions = pgTable(
	'redemptions',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		rewardId: uuid('reward_id').references(() => rewards.id, { onDelete: 'set null' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		title: text('title').notNull(),
		icon: text('icon').notNull(),
		cost: integer('cost').notNull(),
		fulfilledAt: tstz('fulfilled_at'),
		createdAt: createdAt()
	},
	(t) => [index('redemptions_family_idx').on(t.familyId)]
);

/** Punktekonto als Journal: der Stand ist die Summe aller Buchungen eines Mitglieds. */
export const pointsLedger = pgTable(
	'points_ledger',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		delta: integer('delta').notNull(),
		kind: ledgerKind('kind').notNull(),
		reason: text('reason').notNull(),
		byMemberId: uuid('by_member_id').references(() => members.id, { onDelete: 'set null' }),
		createdAt: createdAt()
	},
	(t) => [index('points_ledger_member_idx').on(t.familyId, t.memberId)]
);

/** Medienzeit-Konto (P12): Minuten dazu (Belohnung, Eltern) oder verbraucht (Sanduhr) */
export const mediaLog = pgTable(
	'media_log',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		/** Positiv: dazu, negativ: verbraucht */
		minutes: integer('minutes').notNull(),
		kind: text('kind').$type<'use' | 'earn' | 'adjust'>().notNull(),
		note: text('note'),
		byMemberId: uuid('by_member_id').references(() => members.id, { onDelete: 'set null' }),
		/** Laufende Sanduhr: bis wann (die Minuten sind schon abgezogen) */
		endsAt: tstz('ends_at'),
		createdAt: createdAt()
	},
	(t) => [index('media_log_member_idx').on(t.memberId, t.createdAt)]
);

/** Vorschlags-Postfach (P12): Kinder schlagen vor, Eltern entscheiden mit 👍 */
export const proposals = pgTable(
	'proposals',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		kind: text('kind')
			.$type<'chore' | 'habit' | 'reward' | 'poll' | 'points' | 'other'>()
			.notNull(),
		title: text('title').notNull(),
		detail: text('detail'),
		points: integer('points'),
		status: text('status').$type<'open' | 'accepted' | 'declined'>().notNull().default('open'),
		note: text('note'),
		decidedBy: uuid('decided_by').references(() => members.id, { onDelete: 'set null' }),
		decidedAt: tstz('decided_at'),
		createdAt: createdAt()
	},
	(t) => [index('proposals_family_idx').on(t.familyId, t.status)]
);

/** Abzeichen (P12): einmal verdient, bleibt es – für die Feier am Tablet genau einmal */
export const memberBadges = pgTable(
	'member_badges',
	{
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		key: text('key').notNull(),
		earnedOn: text('earned_on').notNull(),
		createdAt: createdAt()
	},
	(t) => [primaryKey({ columns: [t.memberId, t.key] })]
);

/** Verbundenes Google-Konto eines Elternteils. Tokens verschlüsselt (siehe google/crypto.ts). */
export const googleAccounts = pgTable(
	'google_accounts',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		email: text('email').notNull(),
		refreshToken: text('refresh_token').notNull(),
		accessToken: text('access_token'),
		accessTokenExpiresAt: tstz('access_token_expires_at'),
		lastSyncAt: tstz('last_sync_at'),
		lastError: text('last_error'),
		createdAt: createdAt()
	},
	(t) => [uniqueIndex('google_accounts_family_email_uq').on(t.familyId, t.email)]
);

/** Kalender: lokal (ohne Konto) oder ein Google-Kalender. */
export const calendars = pgTable(
	'calendars',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		accountId: uuid('account_id').references(() => googleAccounts.id, { onDelete: 'cascade' }),
		googleCalendarId: text('google_calendar_id'),
		name: text('name').notNull(),
		color: text('color').notNull(),
		/** Wem gehört der Kalender? Bestimmt die Farbe der Termine. */
		memberId: uuid('member_id').references(() => members.id, { onDelete: 'set null' }),
		syncEnabled: boolean('sync_enabled').notNull().default(true),
		writable: boolean('writable').notNull().default(true),
		/** Neue Termine landen hier */
		isDefault: boolean('is_default').notNull().default(false),
		/** Kalender-Abo (P16): iCal/ICS-Adresse, nur lesen */
		icsUrl: text('ics_url'),
		/** full: alle Details · busy: nur „belegt“ */
		icsMode: text('ics_mode').notNull().default('full'),
		icsSyncedAt: tstz('ics_synced_at'),
		icsError: text('ics_error'),
		createdAt: createdAt()
	},
	(t) => [
		index('calendars_family_idx').on(t.familyId),
		uniqueIndex('calendars_account_google_uq').on(t.accountId, t.googleCalendarId)
	]
);

export const events = pgTable(
	'events',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		calendarId: uuid('calendar_id')
			.notNull()
			.references(() => calendars.id, { onDelete: 'cascade' }),
		googleEventId: text('google_event_id'),
		etag: text('etag'),
		title: text('title').notNull(),
		description: text('description'),
		location: text('location'),
		allDay: boolean('all_day').notNull().default(false),
		/** Ganztägig: lokale Daten (Ende exklusiv), sonst null */
		startDate: text('start_date'),
		endDate: text('end_date'),
		startAt: tstz('start_at').notNull(),
		endAt: tstz('end_at').notNull(),
		memberIds: uuid('member_ids').array().notNull().default([]),
		/** Teil einer Serie in Google (Bearbeiten ändert nur diesen Termin) */
		recurring: boolean('recurring').notNull().default(false),
		/** Lokale Änderung, die noch zu Google muss */
		dirty: boolean('dirty').notNull().default(false),
		/** Lokal gelöscht, Löschen bei Google steht noch aus */
		deletedAt: tstz('deleted_at'),
		reminderSentAt: tstz('reminder_sent_at'),
		updatedAt: tstz('updated_at').notNull().defaultNow(),
		/** Geheim vor diesen Personen (nie angezeigt, nie im KI-Kontext; am Tablet nur ohne sie) */
		hiddenFrom: uuid('hidden_from')
			.array()
			.notNull()
			.default(sql`'{}'::uuid[]`),
		/** Privat: nur diese Person sieht den Eintrag (ältere Kinder) */
		privateTo: uuid('private_to').references(() => members.id, { onDelete: 'cascade' }),
		createdAt: createdAt()
	},
	(t) => [
		index('events_family_range_idx').on(t.familyId, t.startAt),
		uniqueIndex('events_calendar_google_uq').on(t.calendarId, t.googleEventId)
	]
);

/** Termine ausblenden: „Titel enthält …“ (Regeln siehe #lib/calendar/filters.ts) */
export const calendarFilters = pgTable(
	'calendar_filters',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		/** Wem die Regel gehört */
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		pattern: text('pattern').notNull(),
		scope: calendarFilterScope('scope').notNull(),
		createdAt: createdAt()
	},
	(t) => [index('calendar_filters_family_idx').on(t.familyId)]
);

/**
 * Besondere Tage: einmalig (Urlaub), jährlich (Hochzeitstag) oder Geburtstag
 * von jemandem außerhalb der Familie (Oma). Geburtstage der Mitglieder stehen am Profil.
 */
export const countdowns = pgTable(
	'countdowns',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		title: text('title').notNull(),
		icon: text('icon').notNull(),
		/** YYYY-MM-DD; bei Geburtstagen mit Geburtsjahr */
		date: text('date').notNull(),
		kind: countdownKind('kind').notNull(),
		/** Geheim vor diesen Personen (nie angezeigt, nie im KI-Kontext; am Tablet nur ohne sie) */
		hiddenFrom: uuid('hidden_from')
			.array()
			.notNull()
			.default(sql`'{}'::uuid[]`),
		createdAt: createdAt()
	},
	(t) => [index('countdowns_family_idx').on(t.familyId)]
);

/** Lieblingsgerichte mit Zutaten – Vorlage für den Essensplan und die Einkaufsliste. */
export const dishes = pgTable(
	'dishes',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		icon: text('icon').notNull(),
		/** Eine Zutat je Eintrag, gern mit Menge („500 g Hackfleisch“) */
		ingredients: text('ingredients')
			.array()
			.notNull()
			.default(sql`'{}'::text[]`),
		/** Für wie viele Portionen die Zutaten gelten (aus einem Rezept übernommen) */
		servings: integer('servings'),
		/** Woher das Rezept stammt (Webseite) */
		sourceUrl: text('source_url'),
		/** Rezeptbuch: Zubereitung, Bild und Herkunft eines übernommenen Rezepts */
		steps: text('steps')
			.array()
			.notNull()
			.default(sql`'{}'::text[]`),
		/** Sprache der Schritte (TheMealDB/Spoonacular: en) */
		stepsLang: text('steps_lang'),
		image: text('image'),
		minutes: integer('minutes'),
		/** Quelle und ID in der Rezeptsuche, z. B. „mealdb/52844“ */
		recipeRef: text('recipe_ref'),
		createdAt: createdAt()
	},
	(t) => [uniqueIndex('dishes_family_name_idx').on(t.familyId, sql`lower(${t.name})`)]
);

/** Ein Eintrag im Essensplan: was es an einem Tag mittags bzw. abends gibt. */
export const meals = pgTable(
	'meals',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		/** YYYY-MM-DD */
		date: text('date').notNull(),
		slot: mealSlot('slot').notNull(),
		title: text('title').notNull(),
		icon: text('icon').notNull(),
		dishId: uuid('dish_id').references(() => dishes.id, { onDelete: 'set null' }),
		/** Gäste, die mitessen (P10: Portionen nach Essern) */
		guests: integer('guests').notNull().default(0),
		createdAt: createdAt()
	},
	(t) => [uniqueIndex('meals_family_day_slot_idx').on(t.familyId, t.date, t.slot)]
);

/** „War lecker“ (P10): je Person und Mahlzeit die letzte Bewertung, +1 oder −1 */
export const mealRatings = pgTable(
	'meal_ratings',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		mealId: uuid('meal_id')
			.notNull()
			.references(() => meals.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		dishId: uuid('dish_id').references(() => dishes.id, { onDelete: 'set null' }),
		title: text('title').notNull(),
		rating: integer('rating').notNull(),
		createdAt: createdAt()
	},
	(t) => [uniqueIndex('meal_ratings_meal_member_idx').on(t.mealId, t.memberId)]
);

/** Fester Abfuhr-Rhythmus, z. B. „Restmüll ab 6.1. alle 2 Wochen“ (ohne iCal). */
export const wasteRules = pgTable(
	'waste_rules',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		type: wasteType('type').notNull(),
		/** Erster Abholtag (YYYY-MM-DD) */
		startDate: text('start_date').notNull(),
		/** 0: einmalig (z. B. Weihnachtsbaum) */
		intervalWeeks: integer('interval_weeks').notNull(),
		/** Eigener Name, z. B. „Weihnachtsbaum“ */
		label: text('label'),
		createdAt: createdAt()
	},
	(t) => [index('waste_rules_family_idx').on(t.familyId)]
);

/** Abholtermine aus dem iCal-Abfuhrkalender (bei jedem Abruf neu geschrieben). */
export const wastePickups = pgTable(
	'waste_pickups',
	{
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		date: text('date').notNull(),
		type: wasteType('type').notNull(),
		/** Bezeichnung aus dem Kalender, z. B. „Restabfall 80l“ */
		label: text('label').notNull()
	},
	(t) => [primaryKey({ columns: [t.familyId, t.date, t.type] })]
);

/** Merkt sich verschickte Tages-Hinweise (z. B. „Morgen hat Lina Geburtstag“), damit sie nur einmal kommen. */
export const noticeLog = pgTable(
	'notice_log',
	{
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		key: text('key').notNull(),
		createdAt: createdAt()
	},
	(t) => [primaryKey({ columns: [t.familyId, t.key] })]
);

/** Serverweite Einstellungen, z. B. automatisch erzeugte VAPID-Schlüssel. */
export const serverSettings = pgTable('server_settings', {
	key: text('key').primaryKey(),
	value: text('value').notNull(),
	updatedAt: tstz('updated_at').notNull().defaultNow()
});

/** In der Ruhezeit gesammelte Meldungen (P14); nach der Ruhezeit kommt eine Zusammenfassung. */
export const heldNotices = pgTable(
	'held_notices',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		userId: uuid('user_id').notNull(),
		title: text('title').notNull(),
		url: text('url').notNull(),
		createdAt: tstz('created_at').notNull().defaultNow()
	},
	(t) => [index('held_notices_member_idx').on(t.memberId)]
);

/** Web-Push-Abo eines Browsers (Handy/PC) eines Kontos. */
export const pushSubscriptions = pgTable(
	'push_subscriptions',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		endpoint: text('endpoint').notNull().unique(),
		p256dh: text('p256dh').notNull(),
		auth: text('auth').notNull(),
		/** Kurzer Gerätename für die Übersicht, z. B. „Android · Chrome“ */
		label: text('label').notNull(),
		failures: integer('failures').notNull().default(0),
		lastSuccessAt: tstz('last_success_at'),
		createdAt: createdAt()
	},
	(t) => [index('push_subscriptions_user_idx').on(t.userId)]
);

export type User = typeof users.$inferSelect;
export type Session = typeof sessions.$inferSelect;
export type Family = typeof families.$inferSelect;
export type Member = typeof members.$inferSelect;
export type Invite = typeof invites.$inferSelect;
export type Device = typeof devices.$inferSelect;
export type DevicePairing = typeof devicePairings.$inferSelect;
export type Post = typeof posts.$inferSelect;
export type NoteColor = Post['color'];
export type ShoppingList = typeof shoppingLists.$inferSelect;
export type ShoppingItem = typeof shoppingItems.$inferSelect;
export type Chore = typeof chores.$inferSelect;
export type Reward = typeof rewards.$inferSelect;
export type GoogleAccount = typeof googleAccounts.$inferSelect;
export type Calendar = typeof calendars.$inferSelect;
export type CalendarEvent = typeof events.$inferSelect;
export type CalendarFilterRow = typeof calendarFilters.$inferSelect;
export type PushSubscriptionRow = typeof pushSubscriptions.$inferSelect;
export type Countdown = typeof countdowns.$inferSelect;
export type Dish = typeof dishes.$inferSelect;
export type Meal = typeof meals.$inferSelect;
export type WasteRuleRow = typeof wasteRules.$inferSelect;

/** Fotos für den Bildschirmschoner (verkleinert, als JPEG/PNG/WebP in der Datenbank) */
export const photos = pgTable(
	'photos',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		addedBy: uuid('added_by').references(() => members.id, { onDelete: 'set null' }),
		/** upload | google */
		source: text('source').notNull(),
		/** Google-Fotos-ID, damit dasselbe Foto nicht doppelt kommt */
		sourceRef: text('source_ref'),
		mime: text('mime').notNull(),
		width: integer('width'),
		height: integer('height'),
		takenAt: tstz('taken_at'),
		data: bytea('data').notNull(),
		thumb: bytea('thumb').notNull(),
		/** Wer drauf ist (Mitglieder) */
		people: uuid('people').array().notNull().default([]),
		/** Abgebildete, die das Foto nicht gezeigt haben wollen – nur sie selbst nehmen das zurück */
		veto: uuid('veto').array().notNull().default([]),
		/** Nicht im Bildschirmschoner und nicht in „Heute vor einem Jahr“ */
		hidden: boolean('hidden').notNull().default(false),
		/** „Moment merken“: übersteht das automatische Aufräumen */
		keep: boolean('keep').notNull().default(false),
		createdAt: createdAt()
	},
	(t) => [
		index('photos_family_idx').on(t.familyId, t.createdAt),
		uniqueIndex('photos_source_ref_idx').on(t.familyId, t.sourceRef)
	]
);

/** Ein Schritt im Morgen-Fahrplan eines Kindes („🪥 Zähne putzen“) */
export type MorningStep = { id: string; icon: string; label: string };

/**
 * Morgen eines Mitglieds: Losgehzeit je Wochentag (Index 0 = Montag … 6 = Sonntag, leer = frei),
 * Wegzeit für Termine aus dem Kalender und die Schritte bis zum Losgehen.
 */
export const morningPlans = pgTable('morning_plans', {
	memberId: uuid('member_id')
		.primaryKey()
		.references(() => members.id, { onDelete: 'cascade' }),
	familyId: uuid('family_id')
		.notNull()
		.references(() => families.id, { onDelete: 'cascade' }),
	leaveTimes: text('leave_times').array().notNull().default(['', '', '', '', '', '', '']),
	travelMinutes: integer('travel_minutes').notNull().default(15),
	/** Verkehrsmittel je Wochentag Mo–So (P21c): foot, bike, scooter, bus, car oder leer */
	modes: text('modes').array().notNull().default(['', '', '', '', '', '', '']),
	/** In den Schulferien frei (Schulkind); aus für Kita-Kinder */
	holidayFree: boolean('holiday_free').notNull().default(true),
	steps: jsonb('steps').$type<MorningStep[]>().notNull().default([]),
	updatedAt: tstz('updated_at').notNull().defaultNow()
});

/**
 * Was ein Kind mitnehmen muss: an festen Wochentagen oder wenn heute ein Termin das Stichwort
 * enthält („Schwimmen“ → Badesachen). memberId leer = alle mit Morgen-Fahrplan.
 */
export const packRules = pgTable(
	'pack_rules',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id').references(() => members.id, { onDelete: 'cascade' }),
		/** 1 = Montag … 7 = Sonntag; leer bei Stichwort-Regeln = jeden Tag */
		weekdays: integer('weekdays').array().notNull().default([]),
		keyword: text('keyword'),
		/** Gültig ab/bis (YYYY-MM-DD), leer = immer (P15) */
		validFrom: text('valid_from'),
		validUntil: text('valid_until'),
		item: text('item').notNull(),
		icon: text('icon').notNull(),
		createdAt: createdAt()
	},
	(t) => [index('pack_rules_family_idx').on(t.familyId)]
);

/** Was am Tablet heute schon abgehakt ist (Schritte und eingepackte Sachen) */
export const morningProgress = pgTable(
	'morning_progress',
	{
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		day: text('day').notNull(),
		steps: text('steps').array().notNull().default([]),
		packed: text('packed').array().notNull().default([]),
		/** Abgehakte Schritte der Abendroutine */
		evening: text('evening').array().notNull().default([]),
		/** Abendroutine heute früher gestartet um (HH:MM) – die Kinder sind schon müde */
		eveningEarly: text('evening_early'),
		/** Morgenroutine von Hand gestartet (Wochenende, Nachmittag): los um (HH:MM) */
		morningStart: text('morning_start')
	},
	(t) => [primaryKey({ columns: [t.memberId, t.day] })]
);

/**
 * Morgen-Erinnerungen: erscheinen groß in der Morgenroutine am Tablet und in der Ansage.
 * Einmalig (`day`) oder an Wochentagen (`weekdays`, 1 = Montag). memberId leer = alle.
 */
export const morningNotes = pgTable(
	'morning_notes',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id').references(() => members.id, { onDelete: 'cascade' }),
		text: text('text').notNull(),
		icon: text('icon').notNull(),
		day: text('day'),
		weekdays: integer('weekdays').array().notNull().default([]),
		/** Zuletzt abgehakt (JJJJ-MM-TT) – gilt nur für diesen Tag */
		doneDay: text('done_day'),
		createdBy: uuid('created_by').references(() => members.id, { onDelete: 'set null' }),
		createdAt: createdAt()
	},
	(t) => [index('morning_notes_family_idx').on(t.familyId)]
);

export type MorningNote = typeof morningNotes.$inferSelect;

export type MorningPlan = typeof morningPlans.$inferSelect;
export type PackRule = typeof packRules.$inferSelect;

/** Schulferien je Bundesland, von OpenHolidays geladen (Ende einschließlich) */
export const schoolHolidays = pgTable(
	'school_holidays',
	{
		state: text('state').notNull(),
		name: text('name').notNull(),
		start: text('start').notNull(),
		end: text('end').notNull()
	},
	(t) => [primaryKey({ columns: [t.state, t.start, t.name] })]
);

/** Fristen: Ausweis, TÜV, Verträge, „Zettel unterschreiben bis Donnerstag“ */
export const deadlines = pgTable(
	'deadlines',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		title: text('title').notNull(),
		icon: text('icon').notNull(),
		due: text('due').notNull(),
		memberId: uuid('member_id').references(() => members.id, { onDelete: 'set null' }),
		note: text('note'),
		/** Erinnern so viele Tage vorher (absteigend) */
		leadDays: integer('lead_days').array().notNull().default([30, 7, 1]),
		/** Nach dem Erledigen um so viele Monate verschieben (null: einmalig) */
		repeatMonths: integer('repeat_months'),
		doneAt: tstz('done_at'),
		createdAt: createdAt()
	},
	(t) => [index('deadlines_family_idx').on(t.familyId)]
);

/** Wer bringt / holt ein Kind an welchem Wochentag (1 = Montag) */
export const escortPlan = pgTable(
	'escort_plan',
	{
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		weekday: integer('weekday').notNull(),
		kind: text('kind').notNull(),
		/** Familienmitglied – oder null mit `driver` (Fahrgemeinschaft ohne Konto, P16) */
		escortId: uuid('escort_id').references(() => members.id, { onDelete: 'cascade' }),
		driver: text('driver'),
		/** Fahrgemeinschaft im Wechsel (P16): in B-Wochen fährt diese Person bzw. dieser Fahrer */
		altEscortId: uuid('alt_escort_id').references(() => members.id, { onDelete: 'set null' }),
		altDriver: text('alt_driver'),
		time: text('time').notNull().default('')
	},
	(t) => [primaryKey({ columns: [t.memberId, t.weekday, t.kind] })]
);

/** Ausnahmen für einen Tag: jemand anderes übernimmt, es ist offen, oder es fällt aus */
export const escortChanges = pgTable(
	'escort_changes',
	{
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		day: text('day').notNull(),
		kind: text('kind').notNull(),
		/** taken: escortId übernimmt · open: es fehlt jemand · off: fällt aus */
		status: text('status').notNull(),
		escortId: uuid('escort_id').references(() => members.id, { onDelete: 'set null' }),
		/** Fahrer ohne Konto (P16), statt escortId */
		driver: text('driver'),
		/** Wohin, bei Fahrdiensten für Erwachsene („Arzt“) */
		note: text('note'),
		/** Andere Uhrzeit an diesem Tag (Sondertag aus dem Elternbrief), sonst die geplante */
		time: text('time'),
		changedBy: uuid('changed_by').references(() => members.id, { onDelete: 'set null' }),
		/** Wegen der Abwesenheit eines Erwachsenen geändert (P16): fällt mit ihr wieder weg */
		absenceId: uuid('absence_id').references((): AnyPgColumn => absences.id, {
			onDelete: 'cascade'
		}),
		/** Gilt auch an freien Tagen (Ferienprogramm, P21c) */
		holiday: boolean('holiday').notNull().default(false),
		updatedAt: tstz('updated_at').notNull().defaultNow()
	},
	(t) => [
		primaryKey({ columns: [t.memberId, t.day, t.kind] }),
		index('escort_changes_family_idx').on(t.familyId, t.day)
	]
);

/** Ein Kind fällt aus (krank, Urlaub, Kita zu …): kein Bringen/Abholen, kein Morgenplan */
export const absences = pgTable(
	'absences',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		fromDay: text('from_day').notNull(),
		toDay: text('to_day').notNull(),
		/** sick | vacation | closed | off */
		reason: text('reason').notNull(),
		/** Wer bleibt beim kranken Kind zu Hause (für die Kinderkrankentage) */
		caregiverId: uuid('caregiver_id').references(() => members.id, { onDelete: 'set null' }),
		/** Erwachsene (P16): „Dienstreise Hamburg“ */
		note: text('note'),
		/** Erwachsene (P16): wer übernimmt Bringen/Abholen und bekommt die Mitteilungen mit */
		standInId: uuid('stand_in_id').references(() => members.id, { onDelete: 'set null' }),
		/** Gehört zu „Wir sind verreist“ (P16) und verschwindet mit der Reise */
		tripId: uuid('trip_id').references((): AnyPgColumn => trips.id, { onDelete: 'cascade' }),
		createdBy: uuid('created_by').references(() => members.id, { onDelete: 'set null' }),
		createdAt: createdAt()
	},
	(t) => [index('absences_family_idx').on(t.familyId, t.toDay)]
);

/** Ferienbetreuung: wer an welchem Ferientag auf welches Kind aufpasst */
export const holidayCare = pgTable(
	'holiday_care',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		childId: uuid('child_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		day: text('day').notNull(),
		/** Jemand aus der Familie (Eltern, Großeltern als Gast) … */
		caregiverId: uuid('caregiver_id').references(() => members.id, { onDelete: 'cascade' }),
		/** … oder Ferienprogramm, gemeinsamer Urlaub, andere (CARE_KINDS) */
		kind: text('kind'),
		/** Name bei „andere“ oder wer über den Anfrage-Link zugesagt hat */
		name: text('name'),
		requestId: uuid('request_id').references(() => careRequests.id, { onDelete: 'set null' }),
		/** Ferienprogramm wie ein Schultag (P21c): hinbringen und abholen */
		bringTime: text('bring_time'),
		pickTime: text('pick_time'),
		createdAt: createdAt()
	},
	(t) => [
		uniqueIndex('holiday_care_child_day_idx').on(t.childId, t.day),
		index('holiday_care_family_idx').on(t.familyId, t.day)
	]
);

/** „Oma, kannst du?“ – Link ohne Konto, über den jemand offene Ferientage übernimmt */
export const careRequests = pgTable('care_requests', {
	id: uuid('id').primaryKey().defaultRandom(),
	familyId: uuid('family_id')
		.notNull()
		.references(() => families.id, { onDelete: 'cascade' }),
	token: text('token').notNull().unique(),
	/** An wen (steht dann im Plan) */
	name: text('name').notNull(),
	days: text('days')
		.array()
		.notNull()
		.default(sql`'{}'::text[]`),
	childIds: uuid('child_ids')
		.array()
		.notNull()
		.default(sql`'{}'::uuid[]`),
	createdBy: uuid('created_by').references(() => members.id, { onDelete: 'set null' }),
	createdAt: createdAt(),
	expiresAt: tstz('expires_at').notNull()
});

/** Fieber und Beschwerden: Verlauf für den Kinderarzt */
export const symptomNotes = pgTable(
	'symptom_notes',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		at: tstz('at').notNull().defaultNow(),
		/** Temperatur in Zehntelgrad (385 = 38,5 °C) */
		temperature: integer('temperature'),
		text: text('text'),
		createdBy: uuid('created_by').references(() => members.id, { onDelete: 'set null' })
	},
	(t) => [index('symptom_notes_member_idx').on(t.familyId, t.memberId, t.at)]
);

/** „Lina geht heute nicht zum Schwimmen“: eine Person fällt bei einem Termin aus */
export const eventSkips = pgTable(
	'event_skips',
	{
		eventId: uuid('event_id')
			.notNull()
			.references(() => events.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		createdBy: uuid('created_by').references(() => members.id, { onDelete: 'set null' }),
		createdAt: createdAt()
	},
	(t) => [
		primaryKey({ columns: [t.eventId, t.memberId] }),
		index('event_skips_family_idx').on(t.familyId)
	]
);

/** Mitbringsel für einen bestimmten Tag (z. B. aus einem Elternbrief) */
export const packItems = pgTable(
	'pack_items',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id').references(() => members.id, { onDelete: 'cascade' }),
		day: text('day').notNull(),
		item: text('item').notNull(),
		icon: text('icon').notNull(),
		/** Vorlauf (P21c): buy = vorher besorgen, bake = am Vortag backen */
		prep: text('prep'),
		createdAt: createdAt()
	},
	(t) => [index('pack_items_family_idx').on(t.familyId, t.day)]
);

/** Gelesene Elternbriefe: nur die Vorschläge, das Foto wird nicht gespeichert */
export const letterScans = pgTable(
	'letter_scans',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		createdBy: uuid('created_by').references(() => members.id, { onDelete: 'set null' }),
		title: text('title').notNull(),
		summary: text('summary').notNull(),
		proposals: jsonb('proposals').$type<LetterProposal[]>().notNull(),
		status: text('status').notNull().default('open'),
		/** Vertraulich (P21): Termine daraus sind vor den Kindern verborgen */
		sensitive: boolean('sensitive').notNull().default(false),
		/** 'letter' (Foto/PDF) oder 'chat' (geteilter Text aus dem Klassenchat) */
		source: text('source').notNull().default('letter'),
		createdAt: createdAt()
	},
	(t) => [index('letter_scans_family_idx').on(t.familyId)]
);

// ---------------------------------------------------------------------------
// Motivation

/**
 * Pflanze im Gewohnheits-Garten je Aufgabe und Mitglied – nur angelegt, wenn sie blüht
 * oder neu gepflanzt wurde. Geblüht heißt: ab dann ohne Punkte.
 */
export const habitPlants = pgTable(
	'habit_plants',
	{
		choreId: uuid('chore_id')
			.notNull()
			.references(() => chores.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		/** Neu gepflanzt am (sonst gilt chores.habit_since) */
		since: text('since'),
		bloomedOn: text('bloomed_on'),
		createdAt: createdAt()
	},
	(t) => [
		primaryKey({ columns: [t.choreId, t.memberId] }),
		index('habit_plants_family_idx').on(t.familyId)
	]
);

/**
 * Familien-Glas. Der Stand ist die Summe aller Aufgaben-Punkte seit `startedAt` plus Bonus;
 * so fällt eine zurückgenommene Aufgabe von selbst wieder heraus. Offen ist höchstens eins.
 */
export const familyJars = pgTable(
	'family_jars',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		title: text('title').notNull(),
		icon: text('icon').notNull(),
		goal: integer('goal').notNull(),
		bonus: integer('bonus').notNull().default(0),
		startedAt: tstz('started_at').notNull().defaultNow(),
		filledAt: tstz('filled_at'),
		/** Eingelöst bzw. beendet: Stand bleibt als Erinnerung */
		closedAt: tstz('closed_at'),
		finalPoints: integer('final_points'),
		createdAt: createdAt()
	},
	(t) => [
		index('family_jars_family_idx').on(t.familyId),
		uniqueIndex('family_jars_open_idx')
			.on(t.familyId)
			.where(sql`${t.closedAt} is null`)
	]
);

/** „Wer ist dran?“ */
export const turns = pgTable(
	'turns',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		title: text('title').notNull(),
		icon: text('icon').notNull(),
		/** Reihenfolge */
		memberIds: uuid('member_ids').array().notNull(),
		idx: integer('idx').notNull().default(0),
		/** manual: weiter per Tipp · daily: jeden Tag der/die Nächste */
		mode: text('mode').notNull().default('manual'),
		changedOn: text('changed_on').notNull(),
		/** Zum Zurücknehmen am Tablet */
		prevIdx: integer('prev_idx'),
		prevChangedOn: text('prev_changed_on'),
		changedAt: tstz('changed_at'),
		changedBy: uuid('changed_by').references(() => members.id, { onDelete: 'set null' }),
		position: integer('position').notNull().default(0),
		createdAt: createdAt()
	},
	(t) => [index('turns_family_idx').on(t.familyId)]
);

/**
 * Eingelernte Merkmale für die Anmeldung per Gesicht oder Stimme – nur Zahlenvektoren,
 * keine Fotos oder Aufnahmen.
 */
export const biometricSamples = pgTable(
	'biometric_samples',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		/** face | voice */
		kind: text('kind').notNull(),
		vector: real('vector').array().notNull(),
		/** Welches Modell den Vektor erzeugt hat – andere Modelle passen nicht zusammen */
		model: text('model').notNull(),
		createdAt: createdAt()
	},
	(t) => [index('biometric_samples_family_idx').on(t.familyId, t.kind)]
);

/**
 * Trefferprotokoll der Erkennung (Gesicht/Stimme): nur Person, Ergebnis und Ähnlichkeit, keine
 * Bilder. Zeigt, wenn jemand nur noch knapp erkannt wird. Bleibt 90 Tage.
 */
export const recognitionLog = pgTable(
	'recognition_log',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		/** Erkannt bzw. vermutet; null, wenn niemand in Frage kam */
		memberId: uuid('member_id').references(() => members.id, { onDelete: 'cascade' }),
		/** face | voice */
		kind: text('kind').notNull(),
		/** login | watch | speech */
		source: text('source').notNull(),
		/** ok | unsure | unknown */
		outcome: text('outcome').notNull(),
		score: real('score').notNull(),
		/** Ein sicherer Treffer wurde als neue Aufnahme gelernt */
		learned: boolean('learned').notNull().default(false),
		createdAt: createdAt()
	},
	(t) => [index('recognition_log_family_idx').on(t.familyId, t.createdAt)]
);

/** Anmeldung am Tablet per Bestätigung auf dem eigenen Handy (z. B. krank, heiser, Maske) */
export const signInRequests = pgTable(
	'sign_in_requests',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		deviceId: uuid('device_id')
			.notNull()
			.references(() => devices.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		expiresAt: tstz('expires_at').notNull(),
		approvedAt: tstz('approved_at'),
		declinedAt: tstz('declined_at'),
		createdAt: createdAt()
	},
	(t) => [index('sign_in_requests_device_idx').on(t.deviceId)]
);

export type SignInRequest = typeof signInRequests.$inferSelect;

export type Deadline = typeof deadlines.$inferSelect;
export type HabitPlant = typeof habitPlants.$inferSelect;
export type FamilyJar = typeof familyJars.$inferSelect;
export type Turn = typeof turns.$inferSelect;
export type EscortPlanRow = typeof escortPlan.$inferSelect;
export type EscortChange = typeof escortChanges.$inferSelect;
export type PackItemRow = typeof packItems.$inferSelect;
export type LetterScan = typeof letterScans.$inferSelect;
export type BiometricSample = typeof biometricSamples.$inferSelect;
export type PantryItem = typeof pantryItems.$inferSelect;
export type PicnicAccount = typeof picnicAccounts.$inferSelect;
export type UntisAccount = typeof untisAccounts.$inferSelect;
export type SchoolLesson = typeof schoolLessons.$inferSelect;
export type TransitStop = typeof transitStops.$inferSelect;
export type Parcel = typeof parcels.$inferSelect;
export type HealthContact = typeof healthContacts.$inferSelect;
export type Vaccination = typeof vaccinations.$inferSelect;
export type Medication = typeof medications.$inferSelect;
export type MedicationDose = typeof medicationDoses.$inferSelect;

/** Abstimmung („Was essen wir Samstag?“). Eine Stimme je Person, änderbar bis zum Ende. */
export const polls = pgTable(
	'polls',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		question: text('question').notNull(),
		options: text('options').array().notNull(),
		createdBy: uuid('created_by').references(() => members.id, { onDelete: 'set null' }),
		/** Endet spätestens dann (null: wenn alle abgestimmt haben oder per Hand) */
		closesAt: tstz('closes_at'),
		closedAt: tstz('closed_at'),
		createdAt: createdAt()
	},
	(t) => [index('polls_family_idx').on(t.familyId, t.createdAt)]
);

export const pollVotes = pgTable(
	'poll_votes',
	{
		pollId: uuid('poll_id')
			.notNull()
			.references(() => polls.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		/** Index in polls.options */
		choice: integer('choice').notNull(),
		votedAt: tstz('voted_at').notNull().defaultNow()
	},
	(t) => [primaryKey({ columns: [t.pollId, t.memberId] })]
);

/** Ausflugsidee oder Veranstaltung (mit Zeitraum). fans = wer will mit? */
export const outings = pgTable(
	'outings',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		title: text('title').notNull(),
		place: text('place'),
		url: text('url'),
		note: text('note'),
		/** outdoor | indoor | any */
		setting: text('setting').notNull().default('any'),
		/** Veranstaltung: von–bis (einschließlich); beides leer = jederzeit */
		startOn: text('start_on'),
		endOn: text('end_on'),
		fans: uuid('fans')
			.array()
			.notNull()
			.default(sql`'{}'::uuid[]`),
		addedBy: uuid('added_by').references(() => members.id, { onDelete: 'set null' }),
		/** Zuletzt gemacht am */
		doneOn: text('done_on'),
		/** Ausflugs-Assistent (P11): gefundener Zielort fürs Wetter */
		latitude: doublePrecision('latitude'),
		longitude: doublePrecision('longitude'),
		geoLabel: text('geo_label'),
		/** Packliste zum Abhaken */
		packing: jsonb('packing').$type<{ text: string; done: boolean }[]>().notNull().default([]),
		/** Notizen fürs nächste Mal („Parkhaus B ist günstiger“) */
		nextTime: text('next_time'),
		createdAt: createdAt()
	},
	(t) => [index('outings_family_idx').on(t.familyId)]
);

/** Geschenk-Gutschein (P11): „Kino von Oma“ – mit Ablaufdatum und Erinnerung */
export const giftVouchers = pgTable(
	'gift_vouchers',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		/** Für wen (leer = für alle) */
		memberId: uuid('member_id').references(() => members.id, { onDelete: 'cascade' }),
		title: text('title').notNull(),
		fromName: text('from_name'),
		note: text('note'),
		expiresOn: text('expires_on'),
		usedOn: text('used_on'),
		/** Zuletzt erinnert: so viele Tage vor Ablauf (30, dann 7) */
		remindedDays: integer('reminded_days'),
		createdBy: uuid('created_by').references(() => members.id, { onDelete: 'set null' }),
		createdAt: createdAt()
	},
	(t) => [index('gift_vouchers_family_idx').on(t.familyId)]
);

/**
 * Wunsch auf dem Wunschzettel einer Person. reservedBy („Ich besorge das“) sieht die Person
 * selbst nie.
 */
export const wishes = pgTable(
	'wishes',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		title: text('title').notNull(),
		url: text('url'),
		note: text('note'),
		/** Ganz oben auf dem Zettel */
		favorite: boolean('favorite').notNull().default(false),
		reservedBy: uuid('reserved_by').references(() => members.id, { onDelete: 'set null' }),
		/** Reserviert über den Wunschzettel-Link (Name, den die Person angegeben hat) */
		reservedName: text('reserved_name'),
		reservedAt: tstz('reserved_at'),
		/** Bekommen (P11): wann und von wem – auch von Leuten ohne Konto („Oma Hilde“) */
		receivedAt: tstz('received_at'),
		receivedFrom: text('received_from'),
		/** Bedankt */
		thankedAt: tstz('thanked_at'),
		createdAt: createdAt()
	},
	(t) => [index('wishes_member_idx').on(t.familyId, t.memberId)]
);

/** Glückwunsch zum Geburtstag (P11): erscheint am Tag selbst am Tablet */
export const birthdayGreetings = pgTable(
	'birthday_greetings',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		/** Zu welchem Geburtstag (Jahr) */
		year: integer('year').notNull(),
		fromName: text('from_name').notNull(),
		fromMemberId: uuid('from_member_id').references(() => members.id, { onDelete: 'set null' }),
		text: text('text').notNull(),
		createdAt: createdAt()
	},
	(t) => [index('birthday_greetings_member_idx').on(t.familyId, t.memberId, t.year)]
);

/** Geheime Geschenkidee für eine Person – sichtbar für alle außer ihr. */
export const giftIdeas = pgTable(
	'gift_ideas',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		forMemberId: uuid('for_member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		byMemberId: uuid('by_member_id').references(() => members.id, { onDelete: 'set null' }),
		title: text('title').notNull(),
		note: text('note'),
		/** Besorgt */
		done: boolean('done').notNull().default(false),
		createdAt: createdAt()
	},
	(t) => [index('gift_ideas_for_idx').on(t.familyId, t.forMemberId)]
);

/**
 * Sprachnachricht zwischen Tablet und Handy. toMemberId leer = an alle am Tablet.
 * fromDevice: am Tablet aufgenommen. Nach 7 Tagen gelöscht.
 */
export const voiceMessages = pgTable(
	'voice_messages',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		fromMemberId: uuid('from_member_id').references(() => members.id, { onDelete: 'set null' }),
		fromDevice: boolean('from_device').notNull(),
		toMemberId: uuid('to_member_id').references(() => members.id, { onDelete: 'cascade' }),
		mime: text('mime').notNull(),
		durationMs: integer('duration_ms').notNull(),
		data: bytea('data').notNull(),
		/** Was gesagt wurde („Sag Papa …“) – bei reinen Textnachrichten ist data leer */
		text: text('text'),
		listenedAt: tstz('listened_at'),
		createdAt: createdAt()
	},
	(t) => [index('voice_messages_family_idx').on(t.familyId, t.createdAt)]
);

/** Abendroutine und Aufsteh-Ampel je Kind (Schlafenszeit steht an members.bedtime) */
export const eveningPlans = pgTable('evening_plans', {
	memberId: uuid('member_id')
		.primaryKey()
		.references(() => members.id, { onDelete: 'cascade' }),
	familyId: uuid('family_id')
		.notNull()
		.references(() => families.id, { onDelete: 'cascade' }),
	steps: jsonb('steps').$type<MorningStep[]>().notNull().default([]),
	/** So viele Minuten vor der Schlafenszeit beginnt die Abendroutine */
	leadMinutes: integer('lead_minutes').notNull().default(45),
	/** Aufstehzeit je Wochentag Mo–So (HH:MM, leer = keine Ampel) */
	wakeTimes: text('wake_times').array().notNull().default(['', '', '', '', '', '', '']),
	/** So lange vorher wird die Ampel gelb */
	yellowMinutes: integer('yellow_minutes').notNull().default(15),
	/** Ferienprofil: Aufstehzeit an freien Werktagen, Schlafenszeit vor freien Tagen */
	holidayWake: text('holiday_wake'),
	holidayBedtime: text('holiday_bedtime'),
	/** So viele Tage vor dem ersten Schultag gleiten die Zeiten zurück */
	easeDays: integer('ease_days').notNull().default(3),
	/** Zeitumstellung vorbereiten: drei Tage vorher in 15-Minuten-Schritten gleiten (P15) */
	dstEase: boolean('dst_ease').notNull().default(false),
	/** Punkte, wenn die ganze Abendroutine abgehakt ist (0: keine) */
	points: integer('points').notNull().default(10),
	/** Sterne, wenn das Kind gewartet hat, bis die Ampel grün ist (0: aus) */
	waitPoints: integer('wait_points').notNull().default(0),
	updatedAt: tstz('updated_at').notNull().defaultNow()
});

export type Poll = typeof polls.$inferSelect;
export type Outing = typeof outings.$inferSelect;
export type Wish = typeof wishes.$inferSelect;
export type GiftIdea = typeof giftIdeas.$inferSelect;
export type VoiceMessage = typeof voiceMessages.$inferSelect;
export type EveningPlan = typeof eveningPlans.$inferSelect;

/** Einmalige andere Aufsteh- oder Schlafenszeit; von Kindern erbeten gilt sie erst mit Eltern-👍 */
export const timeExceptions = pgTable(
	'time_exceptions',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		day: text('day').notNull(),
		/** wake | bed */
		which: text('which').notNull(),
		time: text('time').notNull(),
		requestedBy: uuid('requested_by').references(() => members.id, { onDelete: 'set null' }),
		approvedBy: uuid('approved_by').references(() => members.id, { onDelete: 'set null' }),
		createdAt: createdAt()
	},
	(t) => [uniqueIndex('time_exceptions_unique').on(t.memberId, t.day, t.which)]
);
export type TimeExceptionRow = typeof timeExceptions.$inferSelect;

/** KI-Nutzung je Familie und Monat (UTC): Anfragen, Fehler, Tokens, Kosten in Millionstel-Dollar */
/**
 * Familien-Regelbuch: Süßes, Medien, Bettzeit, allein unterwegs, Gäste. Neue Regeln eines
 * Elternteils gelten, sobald der andere den Daumen hebt (bei nur einem Elternteil sofort);
 * Vorschläge von Kindern oder per Stimme warten auf die Eltern.
 */
export const familyRules = pgTable(
	'family_rules',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		topic: text('topic').notNull(),
		text: text('text').notNull(),
		/** Für wen (leer: alle Kinder) */
		memberIds: uuid('member_ids')
			.array()
			.notNull()
			.default(sql`'{}'::uuid[]`),
		authorId: uuid('author_id').references(() => members.id, { onDelete: 'set null' }),
		/** active, proposed (wartet auf Daumen), retired */
		status: text('status').notNull().default('active'),
		/** Wer muss noch zustimmen (null: irgendein Elternteil) */
		waitingFor: uuid('waiting_for').references(() => members.id, { onDelete: 'set null' }),
		approvedBy: uuid('approved_by').references(() => members.id, { onDelete: 'set null' }),
		/** JJJJ-MM-TT */
		validFrom: text('valid_from'),
		/** Wiedervorlage JJJJ-MM-TT */
		reviewOn: text('review_on'),
		createdAt: createdAt()
	},
	(t) => [index('family_rules_family_idx').on(t.familyId)]
);

/** Strichliste zu einer Regel („Ben hatte ein Eis“) */
export const ruleTallies = pgTable(
	'rule_tallies',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		label: text('label').notNull(),
		day: text('day').notNull(),
		createdBy: uuid('created_by').references(() => members.id, { onDelete: 'set null' }),
		createdAt: createdAt()
	},
	(t) => [index('rule_tallies_family_day_idx').on(t.familyId, t.day)]
);

/** Daumen hoch/runter am Tablet zu einer Antwort (Witz, Geschichte, Vorschlag) */
export const ratings = pgTable(
	'ratings',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id').references(() => members.id, { onDelete: 'set null' }),
		/** Was gefragt wurde */
		subject: text('subject').notNull(),
		/** Was das Tablet geantwortet hat */
		answer: text('answer').notNull(),
		value: integer('value').notNull(),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [index('ratings_family_idx').on(t.familyId, t.createdAt)]
);

/** Änderungsprotokoll: wer, wie sicher erkannt, welcher Weg, vorher/nachher, rückgängig */
export const changeLog = pgTable(
	'change_log',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id').references(() => members.id, { onDelete: 'set null' }),
		deviceId: uuid('device_id').references(() => devices.id, { onDelete: 'set null' }),
		/** voice, tablet, app */
		channel: text('channel').notNull(),
		/** konto, angemeldet, stimme, genannt, unbekannt */
		how: text('how').notNull(),
		/** Bereich, z. B. shopping, chores, calendar */
		kind: text('kind').notNull(),
		summary: text('summary').notNull(),
		before: text('before'),
		after: text('after'),
		undo: jsonb('undo').$type<ChangeUndo>(),
		undoneAt: tstz('undone_at'),
		undoneBy: uuid('undone_by').references(() => members.id, { onDelete: 'set null' }),
		at: tstz('at').notNull().defaultNow()
	},
	(t) => [index('change_log_family_idx').on(t.familyId, t.at)]
);

/** Geschenk-Planer der Eltern – auch für Verwandte und Freunde ohne Konto */
export const giftPlans = pgTable(
	'gift_plans',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		forMemberId: uuid('for_member_id').references(() => members.id, { onDelete: 'cascade' }),
		/** Für jemanden außerhalb der Familie */
		forName: text('for_name'),
		occasion: text('occasion').notNull().default(''),
		title: text('title').notNull(),
		budgetCents: integer('budget_cents'),
		priceCents: integer('price_cents'),
		/** idee, besorgt, verpackt, versteckt, verschenkt */
		status: text('status').notNull().default('idee'),
		/** Wo es versteckt ist */
		hiddenAt: text('hidden_at'),
		createdBy: uuid('created_by').references(() => members.id, { onDelete: 'set null' }),
		createdAt: createdAt()
	},
	(t) => [index('gift_plans_family_idx').on(t.familyId)]
);

/** Adventskalender je Kind: 24 Türchen, von den Eltern gefüllt */
export const adventDoors = pgTable(
	'advent_doors',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		year: integer('year').notNull(),
		day: integer('day').notNull(),
		text: text('text').notNull(),
		openedAt: tstz('opened_at')
	},
	(t) => [uniqueIndex('advent_doors_uq').on(t.memberId, t.year, t.day)]
);

/** Ostereier-Verstecke: damit keins bis zum Sommer liegen bleibt */
export const eggSpots = pgTable(
	'egg_spots',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		year: integer('year').notNull(),
		spot: text('spot').notNull(),
		foundAt: tstz('found_at'),
		createdAt: createdAt()
	},
	(t) => [index('egg_spots_family_idx').on(t.familyId, t.year)]
);

/** Wichteln: wer beschenkt wen – jede Person sieht nur ihr eigenes Los */
export const wichtelRounds = pgTable('wichtel_rounds', {
	id: uuid('id').primaryKey().defaultRandom(),
	familyId: uuid('family_id')
		.notNull()
		.references(() => families.id, { onDelete: 'cascade' }),
	title: text('title').notNull(),
	budgetCents: integer('budget_cents'),
	/** Geber → Beschenkte(r) */
	pairs: jsonb('pairs').$type<Record<string, string>>().notNull(),
	createdAt: createdAt()
});

/** Schatzsuche: Hinweise nacheinander, das Lösungswort öffnet den nächsten */
export const treasureHunts = pgTable('treasure_hunts', {
	id: uuid('id').primaryKey().defaultRandom(),
	familyId: uuid('family_id')
		.notNull()
		.references(() => families.id, { onDelete: 'cascade' }),
	title: text('title').notNull(),
	steps: jsonb('steps').$type<{ clue: string; answer: string }[]>().notNull(),
	/** Wie viele Hinweise schon gelöst sind; = Anzahl Schritte: gefunden */
	solved: integer('solved').notNull().default(0),
	active: boolean('active').notNull().default(false),
	createdAt: createdAt()
});

/** Sprach-Timer mit Endzeit auf dem Server – überstehen Neuladen und Ausfall des Tablets */
export const kioskTimers = pgTable(
	'kiosk_timers',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		deviceId: uuid('device_id')
			.notNull()
			.references(() => devices.id, { onDelete: 'cascade' }),
		label: text('label').notNull().default(''),
		seconds: integer('seconds').notNull(),
		endsAt: tstz('ends_at').notNull(),
		/** Geklingelt, weggetippt oder nach dem Ausfall gemeldet */
		doneAt: tstz('done_at'),
		createdAt: createdAt()
	},
	(t) => [index('kiosk_timers_device_idx').on(t.deviceId, t.endsAt)]
);

/** Papierkorb für gelöschte Termine (30 Tage) */
export const eventTrash = pgTable(
	'event_trash',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		calendarId: uuid('calendar_id').references(() => calendars.id, { onDelete: 'set null' }),
		title: text('title').notNull(),
		event: jsonb('event').$type<TrashedEvent>().notNull(),
		/** app, tablet, voice, google */
		source: text('source').notNull(),
		deletedBy: uuid('deleted_by').references(() => members.id, { onDelete: 'set null' }),
		deletedAt: tstz('deleted_at').notNull().defaultNow(),
		restoredAt: tstz('restored_at')
	},
	(t) => [index('event_trash_family_idx').on(t.familyId, t.deletedAt)]
);

/** Mitteilungen je Mitglied, Art und Monat: wie viele kamen, wie viele wurden geöffnet */
export const pushStats = pgTable(
	'push_stats',
	{
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		kind: text('kind').notNull(),
		/** JJJJ-MM */
		month: text('month').notNull(),
		sent: integer('sent').notNull().default(0),
		opened: integer('opened').notNull().default(0)
	},
	(t) => [primaryKey({ columns: [t.memberId, t.kind, t.month] })]
);

/** Jahresrückblick: Kennzahlen eines Jahres, festgehalten bevor Daten aufgeräumt werden */
export const yearReviews = pgTable(
	'year_reviews',
	{
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		year: integer('year').notNull(),
		stats: jsonb('stats').$type<YearStats>().notNull(),
		createdAt: createdAt()
	},
	(t) => [primaryKey({ columns: [t.familyId, t.year] })]
);

export const aiUsage = pgTable(
	'ai_usage',
	{
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		/** JJJJ-MM */
		month: text('month').notNull(),
		calls: integer('calls').notNull().default(0),
		failures: integer('failures').notNull().default(0),
		inputTokens: bigint('input_tokens', { mode: 'number' }).notNull().default(0),
		outputTokens: bigint('output_tokens', { mode: 'number' }).notNull().default(0),
		costMicros: bigint('cost_micros', { mode: 'number' }).notNull().default(0)
	},
	(t) => [primaryKey({ columns: [t.familyId, t.month] })]
);

/**
 * Links ohne Konto (P16): Übergabe-Briefing für Oma/Babysitter (`handover`) und Haussitter
 * (`sitter`) mit Zeitfenster. Nach `expiresAt` ist der Link tot.
 */
export const handoverLinks = pgTable(
	'handover_links',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		token: text('token').notNull().unique(),
		/** handover | sitter */
		kind: text('kind').notNull(),
		/** An wen („Oma Gisela“, „Frau Berg von nebenan“) */
		name: text('name').notNull(),
		fromDay: text('from_day').notNull(),
		toDay: text('to_day').notNull(),
		childIds: uuid('child_ids').array().notNull().default([]),
		/** Haussitter: water, bins, mail, pet und eigene Aufgaben */
		tasks: text('tasks').array().notNull().default([]),
		note: text('note'),
		createdBy: uuid('created_by').references(() => members.id, { onDelete: 'set null' }),
		createdAt: createdAt(),
		expiresAt: tstz('expires_at').notNull()
	},
	(t) => [index('handover_links_family_idx').on(t.familyId)]
);

/** Haussitter hat abgehakt (je Link, Tag und Aufgabe einmal), optional mit Foto */
export const sitterChecks = pgTable(
	'sitter_checks',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		linkId: uuid('link_id')
			.notNull()
			.references(() => handoverLinks.id, { onDelete: 'cascade' }),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		day: text('day').notNull(),
		task: text('task').notNull(),
		photo: bytea('photo'),
		photoMime: text('photo_mime'),
		doneAt: tstz('done_at').notNull().defaultNow()
	},
	(t) => [uniqueIndex('sitter_checks_uq').on(t.linkId, t.day, t.task)]
);

/**
 * „Wir sind verreist“ (P16): alle sind von `fromDay` (Abreise) bis vor `toDay` (Rückkehr) weg.
 * Das Tablet zeigt nur die Uhr oder bleibt schwarz, Kamera und Mikro sind aus.
 */
export const trips = pgTable(
	'trips',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		fromDay: text('from_day').notNull(),
		toDay: text('to_day').notNull(),
		/** neutral (nur Uhr) | off (schwarz) */
		screen: text('screen').notNull().default('neutral'),
		/** Rückkehr-Korb: kommt am Tag vor der Rückkehr auf die Einkaufsliste */
		basket: text('basket').array().notNull().default([]),
		createdBy: uuid('created_by').references(() => members.id, { onDelete: 'set null' }),
		createdAt: createdAt()
	},
	(t) => [index('trips_family_idx').on(t.familyId, t.toDay)]
);

/**
 * Notfall-Betreuung (P16): eine Anfrage geht parallel an mehrere Menschen (je ein Link ohne
 * Konto), die erste Zusage gewinnt – alle anderen sehen „schon geregelt“.
 */
export const emergencyRequests = pgTable(
	'emergency_requests',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		childIds: uuid('child_ids').array().notNull().default([]),
		day: text('day').notNull(),
		fromTime: text('from_time').notNull(),
		toTime: text('to_time').notNull(),
		message: text('message'),
		/** Wer zugesagt hat (Empfänger) */
		takenBy: uuid('taken_by'),
		takenAt: tstz('taken_at'),
		createdBy: uuid('created_by').references(() => members.id, { onDelete: 'set null' }),
		createdAt: createdAt(),
		expiresAt: tstz('expires_at').notNull()
	},
	(t) => [index('emergency_requests_family_idx').on(t.familyId)]
);

export const emergencyRecipients = pgTable(
	'emergency_recipients',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		requestId: uuid('request_id')
			.notNull()
			.references(() => emergencyRequests.id, { onDelete: 'cascade' }),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		phone: text('phone'),
		token: text('token').notNull().unique(),
		/** yes | no */
		answer: text('answer'),
		answeredAt: tstz('answered_at')
	},
	(t) => [index('emergency_recipients_request_idx').on(t.requestId)]
);

/** Schichtdienst (P16): rollierendes Muster je Person */
export const shiftPlans = pgTable('shift_plans', {
	memberId: uuid('member_id')
		.primaryKey()
		.references(() => members.id, { onDelete: 'cascade' }),
	familyId: uuid('family_id')
		.notNull()
		.references(() => families.id, { onDelete: 'cascade' }),
	/** Ein Zeichen je Tag: F, S, N, T oder - (frei) */
	pattern: text('pattern').notNull(),
	/** An diesem Tag gilt das erste Zeichen */
	anchorDay: text('anchor_day').notNull(),
	times: jsonb('times').$type<Record<string, { from: string; to: string }>>().notNull(),
	/** Tagschlaf nach dem Nachtdienst in Stunden (0 = keiner) */
	sleepHours: integer('sleep_hours').notNull().default(7),
	updatedAt: tstz('updated_at').notNull().defaultNow()
});

/** Lernheft (P18): Noten und Lernnotizen – führt das Kind selbst, teilt es selbst */
export const learnEntries = pgTable(
	'learn_entries',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		/** grade | note */
		kind: text('kind').notNull(),
		subject: text('subject').notNull(),
		title: text('title').notNull(),
		grade: text('grade'),
		/** YYYY-MM-DD */
		day: text('day').notNull(),
		note: text('note'),
		/** Mit den Eltern geteilt (sonst nur für das Kind) */
		shared: boolean('shared').notNull().default(false),
		createdAt: createdAt()
	},
	(t) => [index('learn_entries_member_idx').on(t.memberId, t.day)]
);

/** Freunde eines Kindes mit Kontakt der Eltern (P18) */
export const friends = pgTable(
	'friends',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		parentName: text('parent_name'),
		parentPhone: text('parent_phone'),
		notes: text('notes'),
		createdAt: createdAt()
	},
	(t) => [index('friends_member_idx').on(t.memberId)]
);

/** Verabredung: Kind fragt, Eltern sagen ja oder nein; ja trägt den Termin ein (P18) */
export const playdates = pgTable(
	'playdates',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		friendId: uuid('friend_id')
			.notNull()
			.references(() => friends.id, { onDelete: 'cascade' }),
		day: text('day').notNull(),
		fromTime: text('from_time').notNull(),
		toTime: text('to_time').notNull(),
		/** here | there */
		place: text('place').notNull(),
		/** asked | yes | no */
		status: text('status').notNull().default('asked'),
		decidedBy: uuid('decided_by').references(() => members.id, { onDelete: 'set null' }),
		eventId: uuid('event_id'),
		createdAt: createdAt()
	},
	(t) => [index('playdates_family_idx').on(t.familyId, t.day)]
);

/** Kurze Nachricht von Kind zu Kind (P18) – nur Absender und Empfänger sehen sie */
export const kidMessages = pgTable(
	'kid_messages',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		fromMemberId: uuid('from_member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		toMemberId: uuid('to_member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		text: text('text').notNull(),
		readAt: tstz('read_at'),
		createdAt: createdAt()
	},
	(t) => [index('kid_messages_to_idx').on(t.toMemberId, t.createdAt)]
);

/** Termin-Wünsche per Sprache: von Kindern an die Eltern, oder für einen anderen Erwachsenen */
export const eventRequests = pgTable(
	'event_requests',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		fromMemberId: uuid('from_member_id').references(() => members.id, { onDelete: 'set null' }),
		/** Wer entscheidet – null: alle Eltern */
		toMemberId: uuid('to_member_id').references(() => members.id, { onDelete: 'cascade' }),
		title: text('title').notNull(),
		day: text('day').notNull(),
		/** HH:MM oder null (ganztägig) */
		time: text('time'),
		memberIds: uuid('member_ids').array().notNull().default([]),
		status: text('status').notNull().default('asked'),
		decidedBy: uuid('decided_by').references(() => members.id, { onDelete: 'set null' }),
		eventId: uuid('event_id').references(() => events.id, { onDelete: 'set null' }),
		createdAt: createdAt()
	},
	(t) => [index('event_requests_family_idx').on(t.familyId, t.status)]
);

/**
 * Haushaltsbuch (P9) ohne Bankanbindung: Käufe per Hand oder Sprache („Rewe 34,20“),
 * Picnic-Lieferungen aus dem Abgleich und bezahlte Rechnungen. Nur für Eltern.
 */
export const expenses = pgTable(
	'expenses',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		/** Tag des Kaufs (YYYY-MM-DD, Ortszeit) */
		day: text('day').notNull(),
		amountCents: integer('amount_cents').notNull(),
		store: text('store').notNull(),
		category: text('category').notNull(),
		/** manual | voice | picnic | bill */
		source: text('source').notNull(),
		note: text('note'),
		createdBy: uuid('created_by').references(() => members.id, { onDelete: 'set null' }),
		createdAt: createdAt()
	},
	(t) => [index('expenses_family_day_idx').on(t.familyId, t.day)]
);

/** Rechnungen: Betrag, Fälligkeit (als Frist), bezahlt per Knopf oder Eltern-Daumen */
export const bills = pgTable(
	'bills',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		payee: text('payee').notNull(),
		amountCents: integer('amount_cents').notNull(),
		/** Fällig am (YYYY-MM-DD) oder null */
		dueOn: text('due_on'),
		note: text('note'),
		deadlineId: uuid('deadline_id').references(() => deadlines.id, { onDelete: 'set null' }),
		paidAt: tstz('paid_at'),
		paidBy: uuid('paid_by').references(() => members.id, { onDelete: 'set null' }),
		createdAt: createdAt()
	},
	(t) => [index('bills_family_idx').on(t.familyId, t.paidAt)]
);

/** Geräte-Akte: Modell, Kauf, Garantie (als Frist), Kundendienst */
export const appliances = pgTable(
	'appliances',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		model: text('model'),
		boughtOn: text('bought_on'),
		warrantyUntil: text('warranty_until'),
		/** Kundendienst: Telefon, Webseite, Kundennummer */
		service: text('service'),
		note: text('note'),
		deadlineId: uuid('deadline_id').references(() => deadlines.id, { onDelete: 'set null' }),
		createdAt: createdAt()
	},
	(t) => [index('appliances_family_idx').on(t.familyId)]
);

/** Angehörige (P20c): wen die Familie pflegt oder wer bei Krankheit gefährdet ist (Oma, Uropa) */
export const relatives = pgTable(
	'relatives',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		/** Verknüpfte Person in FamHub (z. B. Oma als Gast) – für Medikamentenplan und Termine */
		memberId: uuid('member_id').references(() => members.id, { onDelete: 'set null' }),
		phone: text('phone'),
		/** Pflegegrad 0–5 */
		careLevel: integer('care_level').notNull().default(0),
		/** Wird von der Familie gepflegt: Fahrdienst, Fristen, Pflegetagebuch */
		cared: boolean('cared').notNull().default(true),
		/** Gefährdet: bei Krankheit in der Familie warnen */
		vulnerable: boolean('vulnerable').notNull().default(true),
		notes: text('notes'),
		createdAt: createdAt()
	},
	(t) => [index('relatives_family_idx').on(t.familyId)]
);

/** Fahrdienst, Pflegekassen-Fristen und Pflegetagebuch je Angehörigem */
export const careEntries = pgTable(
	'care_entries',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		relativeId: uuid('relative_id')
			.notNull()
			.references(() => relatives.id, { onDelete: 'cascade' }),
		/** ride, deadline, diary */
		kind: text('kind').notNull(),
		on: text('on').notNull(),
		time: text('time'),
		title: text('title').notNull(),
		/** Fahrdienst: wer fährt */
		driverId: uuid('driver_id').references(() => members.id, { onDelete: 'set null' }),
		/** Pflegetagebuch: Minuten */
		minutes: integer('minutes'),
		done: boolean('done').notNull().default(false),
		createdBy: uuid('created_by').references(() => members.id, { onDelete: 'set null' }),
		createdAt: createdAt()
	},
	(t) => [index('care_entries_relative_idx').on(t.relativeId)]
);

/** Haustiere (P20c): eigene Art in der Familie, werden nie angesprochen */
export const pets = pgTable(
	'pets',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		species: text('species').notNull(),
		birthday: text('birthday'),
		chip: text('chip'),
		vetName: text('vet_name'),
		vetPhone: text('vet_phone'),
		/** Tagesablauf „07:30 Füttern“ je Eintrag */
		routine: text('routine')
			.array()
			.notNull()
			.default(sql`'{}'::text[]`),
		/** Hinweise für den Tiersitter (Futter, Eigenheiten) */
		notes: text('notes'),
		createdAt: createdAt()
	},
	(t) => [index('pets_family_idx').on(t.familyId)]
);

/** Vorsorge je Tier: Impfung, Entwurmung, Tierarzt */
export const petCare = pgTable(
	'pet_care',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		petId: uuid('pet_id')
			.notNull()
			.references(() => pets.id, { onDelete: 'cascade' }),
		title: text('title').notNull(),
		lastOn: text('last_on'),
		months: integer('months'),
		dueOn: text('due_on'),
		createdAt: createdAt()
	},
	(t) => [index('pet_care_pet_idx').on(t.petId)]
);

/** Erledigt heute: Füttern, Gassi … (wer hat es gemacht) */
export const petDone = pgTable(
	'pet_done',
	{
		petId: uuid('pet_id')
			.notNull()
			.references(() => pets.id, { onDelete: 'cascade' }),
		day: text('day').notNull(),
		slot: text('slot').notNull(),
		memberId: uuid('member_id').references(() => members.id, { onDelete: 'set null' }),
		at: timestamp('at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [primaryKey({ columns: [t.petId, t.day, t.slot] })]
);

/** Schuljahres-Akte je Kind (P21b): Klasse, Lehrkräfte, Elternvertreter, Regeln, Kosten, Notizen */
export const schoolFiles = pgTable(
	'school_files',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		year: text('year').notNull(),
		className: text('class_name').notNull().default(''),
		teachers: text('teachers').notNull().default(''),
		parentReps: text('parent_reps').notNull().default(''),
		rules: text('rules').notNull().default(''),
		costs: text('costs').notNull().default(''),
		notes: text('notes').notNull().default(''),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [uniqueIndex('school_files_member_year_uq').on(t.memberId, t.year)]
);

/** Termin vor- und nachbereiten (P21b): Fragen vorher, Ergebnis und Folgefrist danach */
export const eventPrep = pgTable('event_prep', {
	eventId: uuid('event_id')
		.primaryKey()
		.references(() => events.id, { onDelete: 'cascade' }),
	familyId: uuid('family_id')
		.notNull()
		.references(() => families.id, { onDelete: 'cascade' }),
	questions: jsonb('questions').$type<string[]>().notNull().default([]),
	result: text('result'),
	deadlineId: uuid('deadline_id').references(() => deadlines.id, { onDelete: 'set null' }),
	doneAt: timestamp('done_at', { withTimezone: true }),
	doneBy: uuid('done_by').references(() => members.id, { onDelete: 'set null' })
});

/** Kurse und Vereine je Kind (P21c): Wochentag, Zeiten, Block mit Ende, Anmeldefrist, Mitbringen */
export const courses = pgTable(
	'courses',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		title: text('title').notNull(),
		icon: text('icon').notNull(),
		weekday: integer('weekday').notNull(),
		start: text('start').notNull(),
		end: text('end').notNull(),
		place: text('place'),
		fromDay: text('from_day').notNull(),
		untilDay: text('until_day'),
		signupBy: text('signup_by'),
		deadlineId: uuid('deadline_id').references(() => deadlines.id, { onDelete: 'set null' }),
		bring: text('bring'),
		createdAt: createdAt()
	},
	(t) => [index('courses_family_idx').on(t.familyId)]
);

/** Mensa je Kind (P21c): Tage, Preis, Guthaben, Bestellfrist */
export const mensaPlans = pgTable('mensa_plans', {
	memberId: uuid('member_id')
		.primaryKey()
		.references(() => members.id, { onDelete: 'cascade' }),
	familyId: uuid('family_id')
		.notNull()
		.references(() => families.id, { onDelete: 'cascade' }),
	weekdays: integer('weekdays').array().notNull().default([]),
	fromTimetable: boolean('from_timetable').notNull().default(false),
	priceCents: integer('price_cents').notNull().default(0),
	balanceCents: integer('balance_cents'),
	balanceDay: text('balance_day'),
	lowMeals: integer('low_meals').notNull().default(3),
	orderWeekday: integer('order_weekday'),
	orderTime: text('order_time'),
	updatedAt: tstz('updated_at').notNull().defaultNow()
});

/** Übe-Modus fürs Instrument (P21c): Wochenziel, Notiz der Lehrkraft, laufende Einheit */
export const practicePlans = pgTable('practice_plans', {
	memberId: uuid('member_id')
		.primaryKey()
		.references(() => members.id, { onDelete: 'cascade' }),
	familyId: uuid('family_id')
		.notNull()
		.references(() => families.id, { onDelete: 'cascade' }),
	instrument: text('instrument'),
	minutes: integer('minutes'),
	weeklyGoal: integer('weekly_goal').notNull().default(0),
	note: text('note'),
	startedAt: tstz('started_at'),
	updatedAt: tstz('updated_at').notNull().defaultNow()
});

export const practiceLog = pgTable(
	'practice_log',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		day: text('day').notNull(),
		minutes: integer('minutes').notNull(),
		createdAt: tstz('created_at').notNull().defaultNow()
	},
	(t) => [index('practice_log_member_idx').on(t.memberId, t.day)]
);

/** Kleidergrößen je Kind mit Verlauf (P21c) */
export const childSizes = pgTable(
	'child_sizes',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		kind: text('kind').notNull(),
		value: text('value').notNull(),
		day: text('day').notNull(),
		createdAt: tstz('created_at').notNull().defaultNow()
	},
	(t) => [index('child_sizes_member_idx').on(t.memberId, t.kind)]
);

/** Kochassistent (P10): welches Rezept ein Tablet gerade Schritt für Schritt zeigt */
export const cookSessions = pgTable('cook_sessions', {
	deviceId: uuid('device_id')
		.primaryKey()
		.references(() => devices.id, { onDelete: 'cascade' }),
	familyId: uuid('family_id')
		.notNull()
		.references(() => families.id, { onDelete: 'cascade' }),
	dishId: uuid('dish_id')
		.notNull()
		.references(() => dishes.id, { onDelete: 'cascade' }),
	step: integer('step').notNull().default(0),
	portions: integer('portions').notNull(),
	/** Kinder-Kochmodus: Ofen, Messer, heißer Herd nur mit Erwachsenem */
	kids: boolean('kids').notNull().default(false),
	/** Schritte, bei denen ein Erwachsener „Ich helfe“ gesagt hat */
	approved: integer('approved').array().notNull().default([]),
	updatedAt: tstz('updated_at').notNull().defaultNow()
});

/** Fest-Planer (P11): Geburtstagsfeier o. Ä. mit Ablauf, Mitgebseln und eigener Einkaufsliste */
export const parties = pgTable(
	'parties',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		title: text('title').notNull(),
		/** Für wen (Geburtstagskind) */
		forMemberId: uuid('for_member_id').references(() => members.id, { onDelete: 'set null' }),
		/** YYYY-MM-DD */
		day: text('day').notNull(),
		startTime: text('start_time'),
		endTime: text('end_time'),
		place: text('place'),
		/** Ablauf, eine Zeile je Punkt */
		schedule: text('schedule').notNull().default(''),
		favors: text('favors'),
		note: text('note'),
		listId: uuid('list_id').references(() => shoppingLists.id, { onDelete: 'set null' }),
		/** Gastdaten gelöscht (nur die Zahl bleibt) */
		cleanedAt: tstz('cleaned_at'),
		guestCount: integer('guest_count'),
		createdBy: uuid('created_by').references(() => members.id, { onDelete: 'set null' }),
		createdAt: createdAt()
	},
	(t) => [index('parties_family_idx').on(t.familyId, t.day)]
);

/** Gast eines Festes – mit eigenem Zusage-Link für die Eltern des Gastes */
export const partyGuests = pgTable(
	'party_guests',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		partyId: uuid('party_id')
			.notNull()
			.references(() => parties.id, { onDelete: 'cascade' }),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		/** open | yes | no | maybe */
		rsvp: text('rsvp').notNull().default('open'),
		allergies: text('allergies'),
		/** Wer holt ab (und wann) */
		pickupBy: text('pickup_by'),
		pickupAt: text('pickup_at'),
		/** Fahrdienst („bringt Paul mit“) */
		ride: text('ride'),
		contact: text('contact'),
		note: text('note'),
		token: text('token').notNull(),
		answeredAt: tstz('answered_at'),
		createdAt: createdAt()
	},
	(t) => [
		index('party_guests_party_idx').on(t.partyId),
		uniqueIndex('party_guests_token_idx').on(t.token)
	]
);

/** Festmenü (DZ-09/DZ-10): ein Gang mit Gericht, Allergenen und Garzeiten */
export const partyCourses = pgTable(
	'party_courses',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		partyId: uuid('party_id')
			.notNull()
			.references(() => parties.id, { onDelete: 'cascade' }),
		position: integer('position').notNull().default(0),
		course: text('course').notNull(),
		dish: text('dish').notNull().default(''),
		contains: text('contains')
			.array()
			.notNull()
			.default(sql`'{}'::text[]`),
		readyAt: text('ready_at'),
		cookMinutes: integer('cook_minutes'),
		ovenMinutes: integer('oven_minutes'),
		ovenTemp: integer('oven_temp'),
		createdAt: createdAt()
	},
	(t) => [index('party_courses_party_idx').on(t.partyId)]
);

/** Vorbestellung beim Metzger, Bäcker, Baumverkauf (DZ-12) – Fristen über den Fristenwächter */
export const preOrders = pgTable(
	'pre_orders',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		partyId: uuid('party_id')
			.notNull()
			.references(() => parties.id, { onDelete: 'cascade' }),
		shop: text('shop').notNull(),
		items: text('items').notNull(),
		/** Bestellen bis YYYY-MM-DD */
		orderBy: text('order_by'),
		/** Abholen am YYYY-MM-DD, Fenster HH:MM–HH:MM */
		pickupDay: text('pickup_day'),
		pickupFrom: text('pickup_from'),
		pickupTo: text('pickup_to'),
		pickupMemberId: uuid('pickup_member_id').references(() => members.id, {
			onDelete: 'set null'
		}),
		orderedAt: tstz('ordered_at'),
		pickedUpAt: tstz('picked_up_at'),
		orderDeadlineId: uuid('order_deadline_id').references(() => deadlines.id, {
			onDelete: 'set null'
		}),
		pickupDeadlineId: uuid('pickup_deadline_id').references(() => deadlines.id, {
			onDelete: 'set null'
		}),
		createdAt: createdAt()
	},
	(t) => [index('pre_orders_party_idx').on(t.partyId)]
);

/** Lern-Übungen (P13): Lernwörter oder Einmaleins-Reihen je Kind */
export const drillSets = pgTable(
	'drill_sets',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		/** 'words' | 'times' */
		kind: text('kind').notNull(),
		title: text('title').notNull(),
		words: text('words').array().notNull().default([]),
		rows: integer('rows').array().notNull().default([]),
		/** Was beim nächsten Mal zuerst drankommt (beim letzten Mal falsch) */
		tricky: text('tricky').array().notNull().default([]),
		createdAt: createdAt(),
		updatedAt: tstz('updated_at').notNull().defaultNow()
	},
	(t) => [index('drill_sets_member_idx').on(t.memberId)]
);

/** Laufende Übung an einem Tablet */
export const drillSessions = pgTable('drill_sessions', {
	deviceId: uuid('device_id')
		.primaryKey()
		.references(() => devices.id, { onDelete: 'cascade' }),
	familyId: uuid('family_id')
		.notNull()
		.references(() => families.id, { onDelete: 'cascade' }),
	setId: uuid('set_id')
		.notNull()
		.references(() => drillSets.id, { onDelete: 'cascade' }),
	/** 'times' | 'diktat' | 'words' */
	mode: text('mode').notNull(),
	round: jsonb('round')
		.$type<{
			tasks: { q: string; a: string; say: string }[];
			index: number;
			wrong: string[];
			right: number;
			retry: number;
		}>()
		.notNull(),
	/** Lernwörter: Wort gerade verdeckt (zum Schreiben) */
	hidden: boolean('hidden').notNull().default(false),
	/** Letzte Rückmeldung („Richtig!“) zum Anzeigen */
	note: text('note'),
	updatedAt: tstz('updated_at').notNull().defaultNow()
});

/** Hausaufgaben und Klassenarbeiten je Kind (P13b), auch vom Wochenplan-Foto */
export const schoolWork = pgTable(
	'school_work',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		/** 'homework' | 'exam' */
		kind: text('kind').notNull(),
		subject: text('subject').notNull().default(''),
		title: text('title').notNull().default(''),
		dueOn: text('due_on').notNull(),
		/** Lernplan einer Klassenarbeit: je Tag ein kleiner Schritt */
		plan: jsonb('plan')
			.$type<{ day: string; step: string; done: boolean }[]>()
			.notNull()
			.default([]),
		/** Optional: Lernwörter-Liste zum Üben (z. B. fürs Diktat) */
		drillSetId: uuid('drill_set_id').references(() => drillSets.id, { onDelete: 'set null' }),
		doneAt: tstz('done_at'),
		/** Erinnert an diesem Tag (höchstens eine Erinnerung je Tag) */
		remindedOn: text('reminded_on'),
		createdBy: uuid('created_by').references(() => members.id, { onDelete: 'set null' }),
		createdAt: tstz('created_at').notNull().defaultNow()
	},
	(t) => [index('school_work_member_idx').on(t.memberId, t.dueOn)]
);

/**
 * Schulwechsel (P13): Schulen zur Auswahl je Kind – Schulweg, Tag der offenen Tür, Anmeldefrist,
 * Notizen der Eltern und des Kindes. Termin und Frist landen auf Wunsch im Kalender/Fristenwächter.
 */
export const schoolOptions = pgTable(
	'school_options',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		/** Schulweg in Worten („Bus 12, 3 Stationen“) und Minuten */
		way: text('way').notNull().default(''),
		wayMinutes: integer('way_minutes'),
		openDay: text('open_day'),
		openTime: text('open_time'),
		registerBy: text('register_by'),
		parentNote: text('parent_note').notNull().default(''),
		childNote: text('child_note').notNull().default(''),
		/** Wie findet das Kind die Schule? -1, 0, 1 */
		childVote: integer('child_vote').notNull().default(0),
		eventId: uuid('event_id'),
		deadlineId: uuid('deadline_id'),
		createdAt: tstz('created_at').notNull().defaultNow()
	},
	(t) => [index('school_options_member_idx').on(t.memberId)]
);

/** Schulwechsel-Checkliste je Kind: erledigte Punkte */
export const schoolChange = pgTable('school_change', {
	memberId: uuid('member_id')
		.primaryKey()
		.references(() => members.id, { onDelete: 'cascade' }),
	familyId: uuid('family_id')
		.notNull()
		.references(() => families.id, { onDelete: 'cascade' }),
	done: text('done').array().notNull().default([]),
	updatedAt: tstz('updated_at').notNull().defaultNow()
});

/**
 * „Themen, die … beschäftigen“ (P13): Wissensfragen eines Kindes, nur wenn die Eltern es für
 * das Kind eingeschaltet haben. Das Kind sieht dieselbe Liste und kann Fragen löschen; nach
 * acht Wochen wird aufgeräumt.
 */
export const childQuestions = pgTable(
	'child_questions',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		question: text('question').notNull(),
		askedAt: tstz('asked_at').notNull().defaultNow()
	},
	(t) => [index('child_questions_member_idx').on(t.memberId, t.askedAt)]
);

/**
 * Sprachbefehle je Familie: Alternativwörter (von der KI oder von Hand) und abgeschaltete
 * Befehle aus dem Befehlsregister (`#lib/voice/commands.ts`).
 */
/** Familien-Wörterbuch (P14): gehört → gemeint; Vorschläge aus Korrekturen erst nach Bestätigung */
export const voiceWords = pgTable(
	'voice_words',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		heard: text('heard').notNull(),
		means: text('means').notNull(),
		/** false: aus einer Korrektur vorgeschlagen, wartet auf Eltern */
		confirmed: boolean('confirmed').notNull().default(true),
		createdAt: tstz('created_at').notNull().defaultNow()
	},
	(t) => [uniqueIndex('voice_words_family_heard').on(t.familyId, t.heard)]
);

export const voiceCommandSettings = pgTable(
	'voice_command_settings',
	{
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		commandId: text('command_id').notNull(),
		/** Von der KI vorgeschlagen (wird beim Ergänzen ersetzt) */
		aiPhrases: text('ai_phrases').array().notNull().default([]),
		/** Von Hand eingetragen (bleibt immer) */
		ownPhrases: text('own_phrases').array().notNull().default([]),
		disabled: boolean('disabled').notNull().default(false),
		updatedAt: tstz('updated_at').notNull().defaultNow()
	},
	(t) => [primaryKey({ columns: [t.familyId, t.commandId] })]
);

/** Ideen-Glas gegen Langeweile (JJ-19): eigene Ideen der Familie */
export const boredomIdeas = pgTable(
	'boredom_ideas',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		text: text('text').notNull(),
		place: text('place').$type<'inside' | 'outside' | 'any'>().notNull().default('any'),
		minAge: integer('min_age').notNull().default(0),
		createdAt: createdAt()
	},
	(t) => [index('boredom_ideas_family_idx').on(t.familyId)]
);

/** Müll-Zuständigkeit (AM-03): wer bringt welche Tonne raus – fest oder im Wechsel */
export const wasteDuties = pgTable(
	'waste_duties',
	{
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		type: wasteType('type').notNull(),
		memberId: uuid('member_id').references(() => members.id, { onDelete: 'cascade' }),
		turnId: uuid('turn_id').references(() => turns.id, { onDelete: 'cascade' })
	},
	(t) => [primaryKey({ columns: [t.familyId, t.type] })]
);

/** Übernachtungsplan (DZ-19): Schlafplätze im Haus */
export const sleepBeds = pgTable(
	'sleep_beds',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		places: integer('places').notNull().default(1),
		createdAt: createdAt()
	},
	(t) => [index('sleep_beds_family_idx').on(t.familyId)]
);

/** Übernachtungsplan: wer wann wo schläft (Abreisetag = erster Tag ohne Nacht) */
export const sleepStays = pgTable(
	'sleep_stays',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		guest: text('guest').notNull(),
		bedId: uuid('bed_id').references(() => sleepBeds.id, { onDelete: 'set null' }),
		arrive: text('arrive').notNull(),
		depart: text('depart').notNull(),
		/** Erinnerung „Bett beziehen“ im Fristenwächter */
		deadlineId: uuid('deadline_id').references(() => deadlines.id, { onDelete: 'set null' }),
		createdAt: createdAt()
	},
	(t) => [index('sleep_stays_family_idx').on(t.familyId, t.arrive)]
);

/** Anlässe Außenstehender (AS-20): Kindergeburtstag von Freunden, Einschulung … */
export const occasions = pgTable(
	'occasions',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		/** Für wen: „Mila (Kita-Freundin)“ */
		person: text('person').notNull(),
		/** Was: „7. Geburtstag“, „Einschulung“ */
		title: text('title').notNull(),
		date: text('date').notNull(),
		/** Wer aus der Familie ist eingeladen/geht hin */
		memberId: uuid('member_id').references(() => members.id, { onDelete: 'set null' }),
		gift: text('gift'),
		/** Budget in ganzen Euro */
		budget: integer('budget'),
		rsvp: text('rsvp').$type<'open' | 'yes' | 'no'>().notNull().default('open'),
		rsvpBy: text('rsvp_by'),
		giftDone: boolean('gift_done').notNull().default(false),
		giftDeadlineId: uuid('gift_deadline_id').references(() => deadlines.id, {
			onDelete: 'set null'
		}),
		rsvpDeadlineId: uuid('rsvp_deadline_id').references(() => deadlines.id, {
			onDelete: 'set null'
		}),
		createdAt: createdAt()
	},
	(t) => [index('occasions_family_idx').on(t.familyId, t.date)]
);

/** Verträge und Mitgliedschaften (AS-18): Beitrag, Laufzeit, Kündigungsfrist. Nur Eltern. */
export const contracts = pgTable(
	'contracts',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		kind: text('kind').notNull().default('other'),
		/** Für wen (Verein des Kindes) */
		memberId: uuid('member_id').references(() => members.id, { onDelete: 'set null' }),
		amountCents: integer('amount_cents').notNull(),
		everyMonths: integer('every_months').notNull().default(1),
		/** Laufzeitende (YYYY-MM-DD) oder null: jederzeit kündbar ohne festes Ende */
		endsOn: text('ends_on'),
		noticeDays: integer('notice_days').notNull().default(0),
		renewMonths: integer('renew_months').notNull().default(0),
		note: text('note'),
		/** Gekündigt: läuft bis currentEnd aus */
		cancelledAt: tstz('cancelled_at'),
		deadlineId: uuid('deadline_id').references(() => deadlines.id, { onDelete: 'set null' }),
		/** KI-Recherche: aktueller Listenpreis je Abbuchung, Hinweis und Quelle */
		researchCents: integer('research_cents'),
		researchNote: text('research_note'),
		researchUrl: text('research_url'),
		researchedAt: tstz('researched_at'),
		createdAt: createdAt()
	},
	(t) => [index('contracts_family_idx').on(t.familyId)]
);

/**
 * Größere Anschaffungen (Waschmaschine, NAS mit Festplatten): Komponenten mit je bis zu drei
 * Modellen, Zweck, Einsparungen (z. B. wegfallende Abos) und laufende Kosten für die Amortisation.
 */
export const acquisitions = pgTable(
	'acquisitions',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		purpose: text('purpose'),
		/** planning | bought */
		status: text('status').notNull().default('planning'),
		boughtOn: text('bought_on'),
		boughtCents: integer('bought_cents'),
		/** Strom, Verbrauchsmaterial … je Monat */
		runningMonthlyCents: integer('running_monthly_cents').notNull().default(0),
		savings: jsonb('savings').$type<SavingLine[]>().notNull().default([]),
		/** Von der KI (oder den Faustregeln) erkannte Zwecke */
		purposes: jsonb('purposes').$type<string[]>().notNull().default([]),
		aiNote: text('ai_note'),
		aiAt: tstz('ai_at'),
		/** KI sucht gerade Preise im Netz (seit) */
		searchingAt: tstz('searching_at'),
		/** Letzte KI-Preissuche (von selbst höchstens einmal die Woche) */
		searchedAt: tstz('searched_at'),
		createdAt: createdAt()
	},
	(t) => [index('acquisitions_family_idx').on(t.familyId)]
);

export const acquisitionParts = pgTable(
	'acquisition_parts',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		acquisitionId: uuid('acquisition_id')
			.notNull()
			.references(() => acquisitions.id, { onDelete: 'cascade' }),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		quantity: integer('quantity').notNull().default(1),
		/** Prospekt-Angebote zum Namen der Komponente (z. B. „Waschmaschine“) */
		offers: jsonb('offers').$type<OfferHit[]>().notNull().default([]),
		createdAt: createdAt()
	},
	(t) => [index('acquisition_parts_acq_idx').on(t.acquisitionId)]
);

export const acquisitionModels = pgTable(
	'acquisition_models',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		partId: uuid('part_id')
			.notNull()
			.references(() => acquisitionParts.id, { onDelete: 'cascade' }),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		/** Produkt- oder Preisvergleichsseite, von der FamHub den Preis liest */
		url: text('url'),
		priceCents: integer('price_cents'),
		/** page | manual | ai */
		priceSource: text('price_source'),
		shop: text('shop'),
		checkedAt: tstz('checked_at'),
		checkError: text('check_error'),
		lowestCents: integer('lowest_cents'),
		lowestOn: text('lowest_on'),
		/** Preisalarm: melden, sobald der Preis darunter fällt */
		alertBelowCents: integer('alert_below_cents'),
		history: jsonb('history').$type<PricePoint[]>().notNull().default([]),
		offers: jsonb('offers').$type<OfferHit[]>().notNull().default([]),
		/** Die Familie hat sich für dieses Modell entschieden */
		chosen: boolean('chosen').notNull().default(false),
		createdAt: createdAt()
	},
	(t) => [index('acquisition_models_part_idx').on(t.partId)]
);

/** Meilensteine je Kind (AM-09): Erfolge-Wand und Monatsrückblick */
export const milestones = pgTable(
	'milestones',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		/** YYYY-MM-DD */
		day: text('day').notNull(),
		title: text('title').notNull(),
		icon: text('icon').notNull().default('⭐'),
		createdBy: uuid('created_by').references(() => members.id, { onDelete: 'set null' }),
		createdAt: createdAt()
	},
	(t) => [index('milestones_member_idx').on(t.familyId, t.memberId, t.day)]
);

/** Listen per Link (AM-23): „Wer bringt was“ und Fahrgemeinschaften mit anderen Haushalten */
export const sharedLists = pgTable(
	'shared_lists',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		title: text('title').notNull(),
		note: text('note'),
		token: text('token').notNull().unique(),
		/** Danach ist der Link tot und die Namen der anderen werden gelöscht (YYYY-MM-DD) */
		expiresOn: text('expires_on').notNull(),
		/** Dürfen andere eigene Zeilen ergänzen? */
		othersAdd: boolean('others_add').notNull().default(true),
		createdAt: createdAt()
	},
	(t) => [index('shared_lists_family_idx').on(t.familyId)]
);

export const sharedListItems = pgTable(
	'shared_list_items',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		listId: uuid('list_id')
			.notNull()
			.references(() => sharedLists.id, { onDelete: 'cascade' }),
		text: text('text').notNull(),
		/** Name von außen („Familie Becker“) oder aus der eigenen Familie */
		takenBy: text('taken_by'),
		/** Von außen ergänzt */
		external: boolean('external').notNull().default(false),
		createdAt: createdAt()
	},
	(t) => [index('shared_list_items_list_idx').on(t.listId)]
);

/** Fotokalender (ON-19): Daumen je Foto und Person */
export const photoVotes = pgTable(
	'photo_votes',
	{
		photoId: uuid('photo_id')
			.notNull()
			.references(() => photos.id, { onDelete: 'cascade' }),
		memberId: uuid('member_id')
			.notNull()
			.references(() => members.id, { onDelete: 'cascade' }),
		createdAt: createdAt()
	},
	(t) => [primaryKey({ columns: [t.photoId, t.memberId] })]
);

/** Fotokalender: von den Eltern festgelegtes Foto je Monat */
export const photoCalendar = pgTable(
	'photo_calendar',
	{
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		year: integer('year').notNull(),
		month: integer('month').notNull(),
		photoId: uuid('photo_id')
			.notNull()
			.references(() => photos.id, { onDelete: 'cascade' })
	},
	(t) => [primaryKey({ columns: [t.familyId, t.year, t.month] })]
);

/** Babysitter-Stundenkonto (FM-16): aus dem Babysitter-Modus oder von Hand */
export const sitterShifts = pgTable(
	'sitter_shifts',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		startAt: tstz('start_at').notNull(),
		/** Beim Start das geplante Ende; „Beenden“ kürzt auf die echte Zeit */
		endAt: tstz('end_at').notNull(),
		rateCents: integer('rate_cents').notNull().default(0),
		/** mode = aus dem Babysitter-Modus, manual = von Hand */
		source: text('source').notNull().default('manual'),
		note: text('note'),
		paidAt: tstz('paid_at'),
		createdAt: createdAt()
	},
	(t) => [index('sitter_shifts_family_idx').on(t.familyId, t.startAt)]
);

/** Steuer-Mappe (FM-17): Belege je Steuerjahr und Kategorie, nur für Eltern */
export const taxDocs = pgTable(
	'tax_docs',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		year: integer('year').notNull(),
		category: text('category').notNull(),
		title: text('title').notNull(),
		mime: text('mime').notNull(),
		size: integer('size').notNull(),
		data: bytea('data').notNull(),
		addedBy: uuid('added_by').references(() => members.id, { onDelete: 'set null' }),
		createdAt: createdAt()
	},
	(t) => [index('tax_docs_family_year_idx').on(t.familyId, t.year)]
);

/** Steuer-Mappe: Kategorien, die die Familie in einem Jahr nicht braucht */
export const taxSkips = pgTable(
	'tax_skips',
	{
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		year: integer('year').notNull(),
		category: text('category').notNull()
	},
	(t) => [primaryKey({ columns: [t.familyId, t.year, t.category] })]
);

/** Eigene Routinen aus Bausteinen, per Sprache oder Knopf am Tablet ausgelöst */
export const routines = pgTable(
	'routines',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		icon: text('icon').notNull().default('⚡'),
		/** Auslöse-Sätze („Wir haben verschlafen“) */
		phrases: text('phrases')
			.array()
			.notNull()
			.default(sql`'{}'::text[]`),
		/** Bausteine in der Reihenfolge der Ausführung (`RoutineStep[]`) */
		steps: jsonb('steps')
			.notNull()
			.default(sql`'[]'::jsonb`),
		enabled: boolean('enabled').notNull().default(true),
		/** Nur Erwachsene dürfen auslösen */
		parentsOnly: boolean('parents_only').notNull().default(false),
		/** Als Knopf im Schnellzugriff am Tablet */
		onTablet: boolean('on_tablet').notNull().default(true),
		lastRunAt: tstz('last_run_at'),
		createdAt: createdAt()
	},
	(t) => [index('routines_family_idx').on(t.familyId)]
);

/**
 * Gefundene Orte von Terminen (Text → Koordinaten). Nicht Gefundenes steht mit `found = false`
 * hier, damit es nicht bei jedem Seitenaufruf neu gesucht wird.
 */
export const placeGeocodes = pgTable(
	'place_geocodes',
	{
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		/** Normalisierter Ortstext (`placeKey`) */
		query: text('query').notNull(),
		found: boolean('found').notNull(),
		latitude: doublePrecision('latitude'),
		longitude: doublePrecision('longitude'),
		/** Was die Suche daraus gemacht hat, z. B. „Hallenbad, Seedammweg, Bad Homburg“ */
		label: text('label'),
		/** Von Hand auf der Karte gesetzt: wird nie überschrieben */
		manual: boolean('manual').notNull().default(false),
		checkedAt: tstz('checked_at').notNull().defaultNow()
	},
	(t) => [primaryKey({ columns: [t.familyId, t.query] })]
);

/**
 * Gespeicherte Ansagen (ElevenLabs): derselbe Text mit derselben Stimme wird nicht noch einmal
 * erzeugt. Je Familie begrenzt; was am längsten nicht gebraucht wurde, fliegt zuerst raus.
 */
export const speechCache = pgTable(
	'speech_cache',
	{
		familyId: uuid('family_id')
			.notNull()
			.references(() => families.id, { onDelete: 'cascade' }),
		/** sha256 aus Dienst, Stimme, Modell, Tempo und Text */
		hash: text('hash').notNull(),
		voice: text('voice').notNull(),
		text: text('text').notNull(),
		type: text('type').notNull(),
		audio: bytea('audio').notNull(),
		bytes: integer('bytes').notNull(),
		/** So oft wiederverwendet (ohne die erste Erzeugung) */
		hits: integer('hits').notNull().default(0),
		createdAt: tstz('created_at').notNull().defaultNow(),
		usedAt: tstz('used_at').notNull().defaultNow()
	},
	(t) => [
		primaryKey({ columns: [t.familyId, t.hash] }),
		index('speech_cache_used_idx').on(t.familyId, t.usedAt)
	]
);
