import { error } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import {
	addPacking,
	locateOuting,
	outingDetail,
	removePacking,
	resetPacking,
	saveNextTime,
	togglePacking
} from '#lib/server/outing-assist.js';
import { todayFor } from '#lib/server/today.js';
import { formFail, raw } from '#lib/server/validation.js';
import { liveKey } from '#lib/live-topics.js';
import { PACK_TEMPLATES, packProgress } from '#lib/outing-assist.js';

/** Ausflug vorbereiten: Wetter am Zielort, Packliste, Notizen fürs nächste Mal */
export const load: PageServerLoad = async (event) => {
	const { family } = requireFamilyMember(event);
	event.depends(liveKey('together'));
	const today = todayFor(family);
	const found = await outingDetail(family, event.params.id, today);
	if (!found) error(404, 'Ausflug nicht gefunden.');
	const o = found.outing;
	return {
		outing: {
			id: o.id,
			title: o.title,
			place: o.place,
			startOn: o.startOn,
			geoLabel: o.geoLabel,
			packing: o.packing,
			nextTime: o.nextTime,
			doneOn: o.doneOn
		},
		progress: packProgress(o.packing),
		weather: found.weather,
		weatherNote: found.weatherNote,
		templates: Object.entries(PACK_TEMPLATES).map(([key, t]) => ({
			key,
			label: t.label,
			icon: t.icon,
			suggested: found.suggested.includes(key as keyof typeof PACK_TEMPLATES)
		}))
	};
};

const id = (event: { params: { id: string } }) => event.params.id;

export const actions: Actions = {
	locate: async (event) => {
		const { family } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			const label = await locateOuting(family.id, id(event), raw(form, 'where'));
			return { saved: `Zielort: ${label}` };
		} catch (e) {
			return formFail(e, { where: raw(form, 'where') });
		}
	},
	pack: async (event) => {
		const { family } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			const n = await addPacking(family.id, id(event), raw(form, 'template'), raw(form, 'items'));
			return { saved: n === 1 ? '1 Sache dazu.' : `${n} Sachen dazu.` };
		} catch (e) {
			return formFail(e);
		}
	},
	toggle: async (event) => {
		const { family } = requireFamilyMember(event);
		const form = await event.request.formData();
		await togglePacking(family.id, id(event), Number(raw(form, 'index')));
		return {};
	},
	removeItem: async (event) => {
		const { family } = requireFamilyMember(event);
		const form = await event.request.formData();
		await removePacking(family.id, id(event), Number(raw(form, 'index')));
		return {};
	},
	reset: async (event) => {
		const { family } = requireFamilyMember(event);
		await resetPacking(family.id, id(event));
		return { saved: 'Alles wieder offen – die Liste bleibt fürs nächste Mal.' };
	},
	nextTime: async (event) => {
		const { family } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			await saveNextTime(family.id, id(event), raw(form, 'nextTime'));
			return { saved: 'Notiz gespeichert.' };
		} catch (e) {
			return formFail(e);
		}
	}
};
