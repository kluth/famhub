import {
	pgTable,
	pgEnum,
	uuid,
	text,
	boolean,
	integer,
	doublePrecision,
	timestamp,
	uniqueIndex,
	index
} from 'drizzle-orm/pg-core';

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const tstz = (name: string) => timestamp(name, { withTimezone: true });

export const memberRole = pgEnum('member_role', ['parent', 'child']);
export const inviteKind = pgEnum('invite_kind', ['family', 'member']);
export const noteColor = pgEnum('note_color', ['yellow', 'pink', 'blue', 'green']);

/** Login-fähige Konten (Erwachsene). Kinder haben kein Konto, nur ein Mitgliedsprofil. */
export const users = pgTable('users', {
	id: uuid('id').primaryKey().defaultRandom(),
	email: text('email').notNull().unique(),
	passwordHash: text('password_hash').notNull(),
	displayName: text('display_name').notNull(),
	isServerAdmin: boolean('is_server_admin').notNull().default(false),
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
		lastSeenAt: tstz('last_seen_at'),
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
		createdAt: createdAt()
	},
	(t) => [index('posts_family_idx').on(t.familyId, t.createdAt)]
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
		addedByMemberId: uuid('added_by_member_id').references(() => members.id, {
			onDelete: 'set null'
		}),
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
		lastUsedAt: tstz('last_used_at').notNull().defaultNow()
	},
	(t) => [uniqueIndex('shopping_catalog_family_key_uq').on(t.familyId, t.key)]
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
