import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { listDrillSets, removeDrillSet, saveDrillSet } from '#lib/server/drill.js';
import { scanWordList } from '#lib/server/drill-sheet.js';
import { formFail, raw } from '#lib/server/validation.js';
import { liveKey } from '#lib/live-topics.js';

/** Lern-Übungen (P13): Lernwörter und Einmaleins-Reihen je Kind fürs Tablet */
export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('learn'));
	const [sets, people] = await Promise.all([
		listDrillSets(family.id),
		listFamilyMembers(family.id)
	]);
	const kids = people.filter((p) => p.role === 'child');
	// Kinder sehen und bearbeiten nur ihre eigenen Listen
	const visible = member.role === 'parent' ? sets : sets.filter((s) => s.memberId === member.id);
	const nameOf = new Map(people.map((p) => [p.id, p.displayName]));
	return {
		isParent: member.role === 'parent',
		me: member.id,
		kids: (member.role === 'parent' ? kids : kids.filter((k) => k.id === member.id)).map((k) => ({
			id: k.id,
			name: k.displayName
		})),
		sets: visible.map((s) => ({
			id: s.id,
			kind: s.kind,
			title: s.title,
			words: s.words,
			rows: s.rows,
			tricky: s.tricky,
			memberId: s.memberId,
			name: nameOf.get(s.memberId) ?? ''
		}))
	};
};

export const actions: Actions = {
	save: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			await saveDrillSet(family, member, form);
			return { saved: 'Gespeichert – am Tablet: „Frag mich das Einmaleins“ oder „Diktat üben“.' };
		} catch (e) {
			return formFail(e, { words: raw(form, 'words'), title: raw(form, 'title') });
		}
	},
	/** Lernwörter-Liste abfotografieren: die Wörter landen zum Prüfen im Formular */
	scan: async (event) => {
		const { family } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			const photo = form.get('photo');
			const words = await scanWordList(family, photo instanceof File ? photo : null);
			return { scanned: words.join('\n'), count: words.length };
		} catch (e) {
			return formFail(e);
		}
	},
	remove: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			await removeDrillSet(family, member, raw(form, 'id'));
			return { saved: 'Liste gelöscht.' };
		} catch (e) {
			return formFail(e);
		}
	}
};
