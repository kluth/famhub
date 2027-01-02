import type { RequestEvent } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import type { Family } from '#lib/server/db/schema.js';
import { requireParent } from '#lib/server/auth.js';
import { liveKey } from '#lib/live-topics.js';
import { formFail, raw } from '#lib/server/validation.js';
import { aiConfigured } from '#lib/server/ai/access.js';
import { listContracts } from '#lib/server/contracts.js';
import {
	addAcquisition,
	addModel,
	addPart,
	addSaving,
	analyzePurpose,
	checkPrices,
	chooseModel,
	listAcquisitions,
	markBought,
	removeAcquisition,
	removeModel,
	removePart,
	removeSaving,
	reopenAcquisition,
	startPriceSearch,
	updateAcquisition,
	updateModel,
	updatePart
} from '#lib/server/acquisitions.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireParent(event);
	event.depends(liveKey('money'));
	const [list, contracts] = await Promise.all([
		listAcquisitions(family.id),
		listContracts(family.id)
	]);
	return {
		acquisitions: list.map((a) => ({
			...a,
			savings: a.savings.map((s) => ({
				...s,
				contract: contracts.find((c) => c.id === s.contractId)?.name ?? null
			}))
		})),
		ai: aiConfigured(family),
		webSearch: !!family.voiceAiKey,
		offersZip: family.offersZip
	};
};

type Handler = (family: Family, form: FormData) => Promise<unknown>;

/** Gemeinsamer Rahmen: Eltern, Formular lesen, Fehler als Formularfehler zurück */
function action(saved: string | ((result: unknown) => string), run: Handler) {
	return async (event: RequestEvent) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const result = await run(family, form);
			return { saved: typeof saved === 'string' ? saved : saved(result), id: raw(form, 'id') };
		} catch (e) {
			return formFail(e, { name: raw(form, 'name') });
		}
	};
}

export const actions: Actions = {
	add: action('Anschaffung angelegt.', (f, form) => addAcquisition(f.id, form)),
	update: action('Gespeichert.', (f, form) => updateAcquisition(f.id, form)),
	remove: action('Anschaffung entfernt.', (f, form) => removeAcquisition(f.id, raw(form, 'id'))),
	bought: action('Als gekauft vermerkt.', (f, form) => markBought(f, form)),
	reopen: action('Wieder offen.', (f, form) => reopenAcquisition(f.id, raw(form, 'id'))),
	addPart: action('Komponente hinzugefügt.', (f, form) => addPart(f.id, form)),
	updatePart: action('Komponente gespeichert.', (f, form) => updatePart(f.id, form)),
	removePart: action('Komponente entfernt.', (f, form) => removePart(f.id, raw(form, 'id'))),
	addModel: action('Modell hinzugefügt – FamHub prüft den Preis.', (f, form) => addModel(f, form)),
	updateModel: action('Modell gespeichert.', (f, form) => updateModel(f, form)),
	removeModel: action('Modell entfernt.', (f, form) => removeModel(f.id, raw(form, 'id'))),
	choose: action('Auswahl gespeichert.', (f, form) => chooseModel(f.id, raw(form, 'id'))),
	addSaving: action('Einsparung eingetragen.', (f, form) => addSaving(f.id, form)),
	removeSaving: action('Einsparung entfernt.', (f, form) => removeSaving(f.id, form)),
	check: action('Preise geprüft.', (f, form) => checkPrices(f, raw(form, 'id'))),
	purpose: action(
		(how) => (how === 'ai' ? 'Die KI hat den Zweck erkannt.' : 'Nach Faustregeln eingeschätzt.'),
		(f, form) => analyzePurpose(f, raw(form, 'id'))
	),
	search: action('Die KI sucht Preise im Netz – das dauert etwa eine Minute.', (f, form) =>
		startPriceSearch(f, raw(form, 'id'))
	)
};
