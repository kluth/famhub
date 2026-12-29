/**
 * Vorschlags-Postfach (P12): Kinder schlagen Aufgaben, Gewohnheiten, Belohnungen,
 * Abstimmungen oder Punkte vor. Eltern sagen mit 👍 ja – dann legt FamHub es gleich an.
 */
import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from './db/index.js';
import { members, proposals, type Family, type Member } from './db/schema.js';
import { adjustPoints, createChore, createReward } from './chores.js';
import { createPoll } from './together.js';
import { notify } from './notify.js';
import { publish } from './events.js';
import { todayFor } from './today.js';
import { FormError, raw } from './validation.js';
import {
	MAX_OPEN_PROPOSALS,
	PROPOSAL_DETAIL_MAX,
	PROPOSAL_KINDS,
	PROPOSAL_TITLE_MAX,
	isProposalKind,
	pollOptions,
	type ProposalKind
} from '#lib/motivation/progress.js';

const UUID = /^[0-9a-f-]{36}$/i;
type Actor = Pick<Member, 'id' | 'role' | 'displayName'>;

export type ProposalInput = {
	kind: ProposalKind;
	title: string;
	detail: string | null;
	points: number | null;
};

export function parseProposal(form: FormData): ProposalInput {
	const kind = raw(form, 'kind');
	if (!isProposalKind(kind)) throw new FormError('Was möchtest du vorschlagen?', 'kind');
	const title = raw(form, 'title').trim();
	if (!title || title.length > PROPOSAL_TITLE_MAX) {
		throw new FormError(
			`Bitte kurz beschreiben (höchstens ${PROPOSAL_TITLE_MAX} Zeichen).`,
			'title'
		);
	}
	const detail = raw(form, 'detail').trim().slice(0, PROPOSAL_DETAIL_MAX) || null;
	const pointsText = raw(form, 'points').trim();
	const points = pointsText ? Number(pointsText) : null;
	if (points !== null && (!Number.isInteger(points) || points < 1 || points > 1000)) {
		throw new FormError('Punkte: eine ganze Zahl von 1 bis 1000.', 'points');
	}
	return { kind, title, detail, points };
}

export async function createProposal(family: Pick<Family, 'id'>, by: Actor, input: ProposalInput) {
	const [{ open }] = await db
		.select({ open: sql<number>`count(*)::int` })
		.from(proposals)
		.where(
			and(
				eq(proposals.familyId, family.id),
				eq(proposals.memberId, by.id),
				eq(proposals.status, 'open')
			)
		);
	if (open >= MAX_OPEN_PROPOSALS) {
		throw new FormError('Du hast schon viele offene Vorschläge – warte erst auf eine Antwort.');
	}
	const [row] = await db
		.insert(proposals)
		.values({ familyId: family.id, memberId: by.id, ...input })
		.returning({ id: proposals.id });
	const kind = PROPOSAL_KINDS.find((k) => k.key === input.kind);
	publish(family.id, 'chores');
	notify(
		{ familyId: family.id, onlyParents: true, exceptMemberId: by.id },
		{
			kind: 'chores',
			title: `${kind?.icon ?? '💡'} ${by.displayName} schlägt vor: ${input.title}`,
			body: input.detail ?? `${kind?.label ?? 'Idee'} – du entscheidest.`,
			url: '/app/chores#vorschlaege',
			tag: `proposal-${row.id}`,
			actions: [
				{
					action: 'accept',
					title: '👍 Ja',
					post: '/app/chores?/decide',
					fields: { id: row.id, verdict: 'accept' }
				}
			]
		}
	);
	return row.id;
}

export async function listProposals(familyId: string, limit = 30) {
	return db
		.select({
			id: proposals.id,
			memberId: proposals.memberId,
			kind: proposals.kind,
			title: proposals.title,
			detail: proposals.detail,
			points: proposals.points,
			status: proposals.status,
			note: proposals.note,
			createdAt: proposals.createdAt
		})
		.from(proposals)
		.where(eq(proposals.familyId, familyId))
		.orderBy(sql`${proposals.status} = 'open' desc`, desc(proposals.createdAt))
		.limit(limit);
}

/**
 * Eltern entscheiden. Angenommen wird es gleich angelegt: Aufgabe (einmalig), Gewohnheit
 * (täglich, mit Garten), Belohnung (nur für das Kind), Abstimmung oder Punkte.
 */
export async function decideProposal(
	family: Pick<Family, 'id' | 'timezone'>,
	parent: Member,
	id: string,
	input: { verdict: string; points?: string; note?: string }
) {
	if (parent.role !== 'parent') throw new FormError('Entscheiden dürfen nur Eltern.');
	if (!UUID.test(id)) throw new FormError('Vorschlag nicht gefunden.');
	const [p] = await db
		.select()
		.from(proposals)
		.where(and(eq(proposals.id, id), eq(proposals.familyId, family.id)));
	if (!p) throw new FormError('Vorschlag nicht gefunden.');
	if (p.status !== 'open') throw new FormError('Darüber ist schon entschieden.');
	const note = (input.note ?? '').trim().slice(0, 120) || null;
	const [kid] = await db
		.select({ id: members.id, name: members.displayName })
		.from(members)
		.where(eq(members.id, p.memberId));
	const pointsText = (input.points ?? '').trim();
	const points = pointsText ? Number(pointsText) : (p.points ?? null);
	if (points !== null && (!Number.isInteger(points) || points < 0 || points > 1000)) {
		throw new FormError('Punkte: eine ganze Zahl von 0 bis 1000.', 'points');
	}
	let body: string;
	if (input.verdict === 'decline') {
		body = note ? `Diesmal nicht: ${note}` : 'Diesmal nicht – aber danke für die Idee!';
	} else if (input.verdict === 'accept') {
		body = await carryOut(family, parent, p, points, kid?.name ?? '');
	} else {
		throw new FormError('Bitte ja oder nein wählen.');
	}
	await db
		.update(proposals)
		.set({
			status: input.verdict === 'accept' ? 'accepted' : 'declined',
			note,
			points,
			decidedBy: parent.id,
			decidedAt: new Date()
		})
		.where(eq(proposals.id, p.id));
	publish(family.id, 'chores');
	notify(
		{ familyId: family.id, memberIds: [p.memberId], exceptMemberId: parent.id },
		{
			kind: 'chores',
			title: `${input.verdict === 'accept' ? '👍' : '💬'} ${p.title}`,
			body,
			url: '/app/chores#vorschlaege',
			tag: `proposal-${p.id}`
		}
	);
	return body;
}

async function carryOut(
	family: Pick<Family, 'id' | 'timezone'>,
	parent: Member,
	p: typeof proposals.$inferSelect,
	points: number | null,
	kidName: string
) {
	const today = todayFor(family);
	const base = {
		icon: '⭐',
		weekdays: [],
		assigneeIds: [p.memberId],
		everyDays: null,
		anchor: null,
		months: [],
		until: null,
		skipRain: false,
		project: null,
		proof: 'none' as const,
		spotCheck: 0
	};
	switch (p.kind) {
		case 'chore':
			await createChore(
				family.id,
				{
					...base,
					title: p.title,
					points: points ?? 5,
					recurrence: 'once',
					assignment: 'each',
					habit: false
				},
				today
			);
			return `Ja! „${p.title}“ steht jetzt bei deinen Aufgaben.`;
		case 'habit':
			await createChore(
				family.id,
				{
					...base,
					icon: '🌱',
					title: p.title,
					points: points ?? 2,
					recurrence: 'daily',
					assignment: 'each',
					habit: true
				},
				today
			);
			return `Ja! „${p.title}“ wächst ab heute in deinem Garten.`;
		case 'reward':
			await createReward(family.id, {
				title: p.title,
				icon: '🎁',
				cost: points ?? 50,
				memberIds: [p.memberId],
				minAge: null,
				perDay: null,
				perWeek: null,
				fromTime: null,
				toTime: null,
				bedLock: null,
				mediaMinutes: null
			});
			return `Ja! Für „${p.title}“ kannst du jetzt ${points ?? 50} Sterne sammeln.`;
		case 'poll': {
			const form = new FormData();
			form.set('question', p.title.slice(0, 120));
			form.set('options', pollOptions(p.detail, p.title).join('\n'));
			await createPoll(family, parent, form);
			return `Ja! Die Familie stimmt jetzt ab: ${p.title}`;
		}
		case 'points':
			if (points) await adjustPoints(family.id, p.memberId, points, `💡 ${p.title}`, parent);
			return points
				? `Ja! ${points} Sterne für „${p.title}“, ${kidName}.`
				: `Ja – danke für „${p.title}“!`;
		default:
			return `Ja! Gute Idee: ${p.title}`;
	}
}

/** Vorschlag per Sprache („Ich schlage vor …“) – die Art errät FamHub aus den Worten */
export function guessKind(text: string): ProposalKind {
	const t = text.toLowerCase();
	if (/abstimm|abstimmen|wer ist dafür|lasst uns abstimmen/.test(t)) return 'poll';
	if (/belohnung|wünsch|sterne sammeln für/.test(t)) return 'reward';
	if (/jeden tag|jeden abend|jeden morgen|gewohnheit|täglich/.test(t)) return 'habit';
	if (/punkte|sterne für/.test(t)) return 'points';
	if (/aufgabe|ich (kann|könnte|will|möchte) .*(helfen|machen|aufräumen|putzen)/.test(t))
		return 'chore';
	return 'other';
}
