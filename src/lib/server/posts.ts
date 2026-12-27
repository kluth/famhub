import { and, desc, eq, gt, isNotNull, isNull, lte, or } from 'drizzle-orm';
import { canSee } from '#lib/presence.js';
import type { Viewer } from '#lib/calendar/filters.js';
import { db } from './db/index.js';
import { members, postPhotos, posts, type Member, type NoteColor } from './db/schema.js';
import { publish } from './events.js';
import { notify } from './notify.js';
import { RateLimiter } from './rate-limit.js';
import { FormError, raw, str } from './validation.js';
import { endOfLocalDay, zonedToUtc } from '#lib/time.js';
import { NOTE_COLORS, POST_MAX_LENGTH, type ExpiryOption, EXPIRY_OPTIONS } from '#lib/notes.js';
import { postPhotoProblem, postSummary, type PostPhotoInput } from '#lib/post-photo.js';
import { sniffImage } from '#lib/photos.js';

const DAY = 24 * 60 * 60 * 1000;

export function computeExpiry(option: ExpiryOption, now: Date, timeZone: string): Date | null {
	switch (option) {
		case 'none':
			return null;
		case 'today':
			return endOfLocalDay(now, timeZone);
		case '3d':
			return endOfLocalDay(new Date(now.getTime() + 2 * DAY), timeZone);
		case '1w':
			return endOfLocalDay(new Date(now.getTime() + 6 * DAY), timeZone);
	}
}

/** Liest und prüft das Pinnwand-Formular. Mit Foto darf der Text fehlen. */
export function parsePostForm(
	form: FormData,
	timeZone: string,
	now = new Date(),
	withPhoto = false
) {
	const text = str(form, 'text', {
		label: 'Nachricht',
		max: POST_MAX_LENGTH,
		optional: withPhoto
	});
	const color = (raw(form, 'color') || 'yellow') as NoteColor;
	if (!(NOTE_COLORS as readonly string[]).includes(color)) throw new FormError('Ungültige Farbe.');
	const expiry = (raw(form, 'expiry') || 'none') as ExpiryOption;
	if (!EXPIRY_OPTIONS.some((o) => o.value === expiry)) throw new FormError('Ungültige Ablaufzeit.');
	// Zeitversetzte Überraschung: „erscheint am 9.5. um 8 Uhr“
	const showOn = raw(form, 'showOn');
	let showAt: Date | null = null;
	if (showOn) {
		if (!/^\d{4}-\d{2}-\d{2}$/.test(showOn)) throw new FormError('Ungültiges Datum.', 'showOn');
		const time = raw(form, 'showTime') || '08:00';
		if (!/^\d{2}:\d{2}$/.test(time)) throw new FormError('Ungültige Uhrzeit.', 'showTime');
		showAt = zonedToUtc(showOn, time, timeZone);
		if (showAt <= now) showAt = null;
		else if (showAt.getTime() - now.getTime() > 400 * DAY) {
			throw new FormError('Höchstens ein Jahr im Voraus.', 'showOn');
		}
	}
	let expiresAt = computeExpiry(expiry, showAt ?? now, timeZone);
	if (expiresAt && showAt && expiresAt <= showAt) expiresAt = null;
	return { text, color, expiresAt, showAt };
}

/** Foto aus dem Formular (Felder photo, thumb, photoWidth, photoHeight) – oder `null`. */
export async function readPostPhoto(form: FormData): Promise<PostPhotoInput | null> {
	const photo = form.get('photo');
	if (!(photo instanceof Blob) || photo.size === 0) return null;
	const thumb = form.get('thumb');
	if (!(thumb instanceof Blob)) throw new FormError('Das Vorschaubild fehlt.');
	const input: PostPhotoInput = {
		data: new Uint8Array(await photo.arrayBuffer()),
		thumb: new Uint8Array(await thumb.arrayBuffer()),
		width: Number(raw(form, 'photoWidth')),
		height: Number(raw(form, 'photoHeight'))
	};
	const problem = postPhotoProblem(input);
	if (problem) throw new FormError(problem);
	return input;
}

/** Fotos je Familie und Stunde – genug für jeden Familienalltag */
const photoLimiter = new RateLimiter(60, 60 * 60_000);

/**
 * Pinnwand: zeitversetzte Nachrichten sieht vor ihrem Termin nur, wer sie geschrieben hat – am
 * Tablet niemand. „Geheim vor …“ und „Nur für mich“ gelten wie überall (`canSee`).
 */
export async function listPosts(
	familyId: string,
	limit = 50,
	now = new Date(),
	viewer: Viewer = { kind: 'kiosk' }
) {
	const viewerId = viewer.kind === 'member' ? viewer.memberId : null;
	const rows = await db
		.select({
			post: posts,
			author: {
				id: members.id,
				displayName: members.displayName,
				avatar: members.avatar,
				color: members.color
			},
			photo: { postId: postPhotos.postId, width: postPhotos.width, height: postPhotos.height }
		})
		.from(posts)
		.leftJoin(members, eq(posts.authorMemberId, members.id))
		.leftJoin(postPhotos, eq(postPhotos.postId, posts.id))
		.where(
			and(
				eq(posts.familyId, familyId),
				or(isNull(posts.expiresAt), gt(posts.expiresAt, now)),
				or(
					isNull(posts.showAt),
					lte(posts.showAt, now),
					viewerId ? eq(posts.authorMemberId, viewerId) : undefined
				)
			)
		)
		.orderBy(desc(posts.pinned), desc(posts.createdAt))
		.limit(limit + 20);

	return rows
		.filter(({ post }) => canSee(post, viewer))
		.slice(0, limit)
		.map(({ post, author, photo }) => ({
			id: post.id,
			text: post.text,
			color: post.color,
			pinned: post.pinned,
			expiresAt: post.expiresAt,
			/** Noch nicht sichtbar: erscheint dann (nur für die Person, die sie geschrieben hat) */
			showAt: post.showAt && post.showAt > now ? post.showAt : null,
			createdAt: post.createdAt,
			author: author?.id ? author : null,
			photo: photo?.postId ? { width: photo.width, height: photo.height } : null,
			secret: post.hiddenFrom.length > 0,
			private: !!post.privateTo
		}));
}

export type PublicPost = Awaited<ReturnType<typeof listPosts>>[number];

export async function createPost(input: {
	familyId: string;
	authorMemberId: string;
	text: string;
	color: NoteColor;
	expiresAt: Date | null;
	showAt?: Date | null;
	photo?: PostPhotoInput | null;
	hiddenFrom?: string[];
	privateTo?: string | null;
}) {
	const { photo, ...values } = input;
	if (photo && !photoLimiter.consume(input.familyId)) {
		throw new FormError('Gerade kamen sehr viele Fotos – bitte später nochmal.');
	}
	if (!photo && !values.text) throw new FormError('Nachricht fehlt.', 'text');
	const post = await db.transaction(async (tx) => {
		const [row] = await tx.insert(posts).values(values).returning();
		if (photo) {
			await tx.insert(postPhotos).values({
				postId: row.id,
				familyId: input.familyId,
				mime: sniffImage(photo.data) ?? 'image/jpeg',
				width: photo.width,
				height: photo.height,
				data: Buffer.from(photo.data),
				thumb: Buffer.from(photo.thumb)
			});
		}
		return row;
	});
	publish(input.familyId, 'posts');
	// Zeitversetzt: die Mitteilung kommt erst, wenn die Nachricht erscheint
	if (values.showAt) return post;
	await announcePost(post, !!photo);
	return post;
}

async function announcePost(post: typeof posts.$inferSelect, hasPhoto: boolean) {
	// Privates kündigt niemand an; Geheimes nicht denen, vor denen es geheim ist
	if (post.privateTo) return;
	const hidden = new Set(post.hiddenFrom);
	const audience = hidden.size
		? (await db.select({ id: members.id }).from(members).where(eq(members.familyId, post.familyId)))
				.map((m) => m.id)
				.filter((id) => !hidden.has(id) && id !== post.authorMemberId)
		: undefined;
	if (audience && audience.length === 0) return;
	const [author] = post.authorMemberId
		? await db
				.select({ displayName: members.displayName })
				.from(members)
				.where(eq(members.id, post.authorMemberId))
		: [];
	notify(
		{
			familyId: post.familyId,
			exceptMemberId: post.authorMemberId ?? undefined,
			memberIds: audience
		},
		{
			kind: 'board',
			title: `📌 ${author?.displayName ?? 'Pinnwand'}`,
			body: postSummary(post.text, hasPhoto),
			url: '/app/board',
			tag: `post-${post.id}`
		}
	);
}

/** Minütlich: zeitversetzte Nachrichten, deren Termin da ist, erscheinen jetzt überall */
export async function releaseScheduledPosts(now = new Date()) {
	const due = await db
		.update(posts)
		.set({ announcedAt: now })
		.where(and(isNotNull(posts.showAt), lte(posts.showAt, now), isNull(posts.announcedAt)))
		.returning();
	for (const post of due) {
		publish(post.familyId, 'posts');
		const [photo] = await db
			.select({ id: postPhotos.postId })
			.from(postPhotos)
			.where(eq(postPhotos.postId, post.id));
		await announcePost(post, !!photo);
	}
}

function isUuid(value: string) {
	return /^[0-9a-f-]{36}$/i.test(value);
}

/** Löschen darf, wer die Nachricht geschrieben hat, und jedes Elternteil. */
export async function deletePost(
	familyId: string,
	postId: string,
	actor: Member
): Promise<boolean> {
	if (!isUuid(postId)) return false;
	const [post] = await db
		.select()
		.from(posts)
		.where(and(eq(posts.id, postId), eq(posts.familyId, familyId)));
	if (!post) return false;
	if (actor.role !== 'parent' && post.authorMemberId !== actor.id) {
		throw new FormError('Du kannst nur eigene Nachrichten löschen.');
	}
	await db.delete(posts).where(and(eq(posts.id, postId), eq(posts.familyId, familyId)));
	publish(familyId, 'posts');
	return true;
}

/** Anheften dürfen nur Eltern. */
export async function setPinned(familyId: string, postId: string, pinned: boolean, actor: Member) {
	if (actor.role !== 'parent') throw new FormError('Nur Eltern können Nachrichten anheften.');
	if (!isUuid(postId)) return false;
	const updated = await db
		.update(posts)
		.set({ pinned })
		.where(and(eq(posts.id, postId), eq(posts.familyId, familyId)))
		.returning({ id: posts.id });
	if (updated.length) publish(familyId, 'posts');
	return updated.length === 1;
}

/** Foto bzw. Vorschaubild einer Nachricht – nur innerhalb der eigenen Familie. */
export async function getPostPhoto(familyId: string, postId: string, thumb: boolean) {
	if (!isUuid(postId)) return null;
	const [row] = await db
		.select({ mime: postPhotos.mime, bytes: thumb ? postPhotos.thumb : postPhotos.data })
		.from(postPhotos)
		.where(and(eq(postPhotos.postId, postId), eq(postPhotos.familyId, familyId)));
	if (!row) return null;
	return { mime: sniffImage(row.bytes) ?? row.mime, bytes: row.bytes };
}
