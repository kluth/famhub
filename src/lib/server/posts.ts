import { and, desc, eq, gt, isNull, or } from 'drizzle-orm';
import { db } from './db/index.js';
import { members, postPhotos, posts, type Member, type NoteColor } from './db/schema.js';
import { publish } from './events.js';
import { notify } from './notify.js';
import { RateLimiter } from './rate-limit.js';
import { FormError, raw, str } from './validation.js';
import { endOfLocalDay } from '#lib/time.js';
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
	return { text, color, expiresAt: computeExpiry(expiry, now, timeZone) };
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

export async function listPosts(familyId: string, limit = 50, now = new Date()) {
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
		.where(and(eq(posts.familyId, familyId), or(isNull(posts.expiresAt), gt(posts.expiresAt, now))))
		.orderBy(desc(posts.pinned), desc(posts.createdAt))
		.limit(limit);

	return rows.map(({ post, author, photo }) => ({
		id: post.id,
		text: post.text,
		color: post.color,
		pinned: post.pinned,
		expiresAt: post.expiresAt,
		createdAt: post.createdAt,
		author: author?.id ? author : null,
		photo: photo?.postId ? { width: photo.width, height: photo.height } : null
	}));
}

export type PublicPost = Awaited<ReturnType<typeof listPosts>>[number];

export async function createPost(input: {
	familyId: string;
	authorMemberId: string;
	text: string;
	color: NoteColor;
	expiresAt: Date | null;
	photo?: PostPhotoInput | null;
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
	const [author] = await db
		.select({ displayName: members.displayName })
		.from(members)
		.where(eq(members.id, input.authorMemberId));
	notify(
		{ familyId: input.familyId, exceptMemberId: input.authorMemberId },
		{
			kind: 'board',
			title: `📌 ${author?.displayName ?? 'Pinnwand'}`,
			body: postSummary(input.text, !!photo),
			url: '/app/board',
			tag: `post-${post.id}`
		}
	);
	return post;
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
