import { and, desc, eq, gt, isNull, or } from 'drizzle-orm';
import { db } from './db/index.js';
import { members, posts, type Member, type NoteColor } from './db/schema.js';
import { publish } from './events.js';
import { notify } from './notify.js';
import { FormError, raw, str } from './validation.js';
import { endOfLocalDay } from '#lib/time.js';
import { NOTE_COLORS, POST_MAX_LENGTH, type ExpiryOption, EXPIRY_OPTIONS } from '#lib/notes.js';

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

/** Liest und prüft das Pinnwand-Formular. */
export function parsePostForm(form: FormData, timeZone: string, now = new Date()) {
	const text = str(form, 'text', { label: 'Nachricht', max: POST_MAX_LENGTH });
	const color = (raw(form, 'color') || 'yellow') as NoteColor;
	if (!(NOTE_COLORS as readonly string[]).includes(color)) throw new FormError('Ungültige Farbe.');
	const expiry = (raw(form, 'expiry') || 'none') as ExpiryOption;
	if (!EXPIRY_OPTIONS.some((o) => o.value === expiry)) throw new FormError('Ungültige Ablaufzeit.');
	return { text, color, expiresAt: computeExpiry(expiry, now, timeZone) };
}

export async function listPosts(familyId: string, limit = 50, now = new Date()) {
	const rows = await db
		.select({
			post: posts,
			author: {
				id: members.id,
				displayName: members.displayName,
				avatar: members.avatar,
				color: members.color
			}
		})
		.from(posts)
		.leftJoin(members, eq(posts.authorMemberId, members.id))
		.where(and(eq(posts.familyId, familyId), or(isNull(posts.expiresAt), gt(posts.expiresAt, now))))
		.orderBy(desc(posts.pinned), desc(posts.createdAt))
		.limit(limit);

	return rows.map(({ post, author }) => ({
		id: post.id,
		text: post.text,
		color: post.color,
		pinned: post.pinned,
		expiresAt: post.expiresAt,
		createdAt: post.createdAt,
		author: author?.id ? author : null
	}));
}

export type PublicPost = Awaited<ReturnType<typeof listPosts>>[number];

export async function createPost(input: {
	familyId: string;
	authorMemberId: string;
	text: string;
	color: NoteColor;
	expiresAt: Date | null;
}) {
	const [post] = await db.insert(posts).values(input).returning();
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
			body: input.text.length > 140 ? `${input.text.slice(0, 139)}…` : input.text,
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
