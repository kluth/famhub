import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import {
	addEgg,
	addGift,
	addHunt,
	latestWichtel,
	listAdvent,
	listEggs,
	listGifts,
	listHunts,
	newWishLink,
	removeGift,
	saveAdventDoor,
	setHunt,
	startWichtel,
	stopWishLink,
	toggleEgg,
	updateGift
} from '#lib/server/surprises.js';
import { todayFor } from '#lib/server/today.js';
import { formFail, raw } from '#lib/server/validation.js';
import { liveKey } from '#lib/live-topics.js';
import { GIFT_STATUS, giftStatusLabel } from '#lib/surprises.js';

const euro = (cents: number | null) =>
	cents === null
		? null
		: new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(cents / 100);

export const load: PageServerLoad = async (event) => {
	event.depends(liveKey('gifts'), liveKey('members'));
	const { family, member } = requireFamilyMember(event);
	const year = Number(todayFor(family).slice(0, 4));
	const people = await listFamilyMembers(family.id);
	const name = (id: string | null) => people.find((p) => p.id === id)?.displayName ?? null;
	const wichtel = await latestWichtel(family.id);
	const myWichtel = wichtel?.pairs[member.id]
		? {
				title: wichtel.title,
				budget: euro(wichtel.budgetCents),
				receiver: name(wichtel.pairs[member.id])
			}
		: null;
	// Kinder sehen nur ihr eigenes Wichtel-Los – alles andere sind Geheimnisse der Eltern
	if (member.role !== 'parent') return { isParent: false as const, myWichtel };

	const [gifts, doors, eggs, hunts] = await Promise.all([
		listGifts(family.id),
		listAdvent(family.id, year),
		listEggs(family.id, year),
		listHunts(family.id)
	]);
	const children = people.filter((p) => p.role === 'child');
	return {
		isParent: true as const,
		myWichtel,
		year,
		origin: event.url.origin,
		people: people.map((p) => ({ id: p.id, name: p.displayName, role: p.role })),
		statuses: GIFT_STATUS.map((s) => ({ key: s.key, label: s.label })),
		gifts: gifts.map((g) => ({
			id: g.id,
			for: name(g.forMemberId) ?? g.forName ?? '?',
			occasion: g.occasion,
			title: g.title,
			budget: euro(g.budgetCents),
			price: g.priceCents === null ? '' : String(g.priceCents / 100).replace('.', ','),
			status: g.status,
			statusLabel: giftStatusLabel(g.status),
			hiddenAt: g.hiddenAt ?? ''
		})),
		advent: children.map((c) => ({
			id: c.id,
			name: c.displayName,
			doors: Array.from({ length: 24 }, (_, i) => {
				const door = doors.find((d) => d.memberId === c.id && d.day === i + 1);
				return { day: i + 1, text: door?.text ?? '', opened: !!door?.openedAt };
			})
		})),
		eggs: eggs.map((e) => ({ id: e.id, spot: e.spot, found: !!e.foundAt })),
		wichtel: wichtel
			? {
					title: wichtel.title,
					budget: euro(wichtel.budgetCents),
					count: Object.keys(wichtel.pairs).length,
					at: wichtel.createdAt.toISOString().slice(0, 10)
				}
			: null,
		hunts: hunts.map((h) => ({
			id: h.id,
			title: h.title,
			steps: h.steps.length,
			solved: h.solved,
			active: h.active
		})),
		wishLinks: children.map((c) => ({ id: c.id, name: c.displayName, token: c.wishToken }))
	};
};

async function parent(event: Parameters<Actions[string]>[0]) {
	const { family, member } = requireParent(event);
	return { family, member, form: await event.request.formData() };
}

export const actions: Actions = {
	addGift: async (event) => {
		const { family, member, form } = await parent(event);
		try {
			await addGift(family.id, member, form, await listFamilyMembers(family.id));
			return { saved: 'Geschenk notiert.' };
		} catch (e) {
			return formFail(e);
		}
	},
	updateGift: async (event) => {
		const { family, form } = await parent(event);
		try {
			await updateGift(family.id, form);
			return { saved: 'Gespeichert.' };
		} catch (e) {
			return formFail(e);
		}
	},
	removeGift: async (event) => {
		const { family, form } = await parent(event);
		try {
			await removeGift(family.id, form);
			return { saved: 'Entfernt.' };
		} catch (e) {
			return formFail(e);
		}
	},
	door: async (event) => {
		const { family, form } = await parent(event);
		try {
			await saveAdventDoor(family.id, Number(todayFor(family).slice(0, 4)), form);
			return { saved: 'Türchen gefüllt.' };
		} catch (e) {
			return formFail(e);
		}
	},
	addEgg: async (event) => {
		const { family, form } = await parent(event);
		try {
			await addEgg(family.id, Number(todayFor(family).slice(0, 4)), form);
			return { saved: 'Versteck notiert.' };
		} catch (e) {
			return formFail(e);
		}
	},
	egg: async (event) => {
		const { family, form } = await parent(event);
		try {
			await toggleEgg(family.id, form);
			return { saved: 'Gespeichert.' };
		} catch (e) {
			return formFail(e);
		}
	},
	wichtel: async (event) => {
		const { family, form } = await parent(event);
		try {
			await startWichtel(family.id, form, await listFamilyMembers(family.id));
			return { saved: 'Gelost! Jede Person sieht ihr Los hier oder am Tablet.' };
		} catch (e) {
			return formFail(e);
		}
	},
	addHunt: async (event) => {
		const { family, form } = await parent(event);
		try {
			await addHunt(family.id, form);
			return { saved: 'Schatzsuche angelegt.' };
		} catch (e) {
			return formFail(e);
		}
	},
	hunt: async (event) => {
		const { family, form } = await parent(event);
		try {
			await setHunt(family.id, form);
			return {
				saved:
					raw(form, 'active') === 'true'
						? 'Los geht’s! Am Tablet: „Schatzsuche“ sagt den ersten Hinweis.'
						: 'Beendet.'
			};
		} catch (e) {
			return formFail(e);
		}
	},
	wishLink: async (event) => {
		const { family, form } = await parent(event);
		try {
			if (raw(form, 'stop') === 'true') {
				await stopWishLink(family.id, raw(form, 'memberId'));
				return { saved: 'Link gelöscht – er funktioniert nicht mehr.' };
			}
			await newWishLink(family.id, raw(form, 'memberId'));
			return { saved: 'Neuer Link erstellt.' };
		} catch (e) {
			return formFail(e);
		}
	}
};
