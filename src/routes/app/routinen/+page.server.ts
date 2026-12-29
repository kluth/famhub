import type { Actions, PageServerLoad } from './$types';
import { requireParent } from '#lib/server/auth.js';
import {
	addStep,
	createFromTemplate,
	createRoutine,
	deleteRoutine,
	listRoutines,
	moveStep,
	removeStep,
	toggleTogether,
	updateRoutine
} from '#lib/server/routines.js';
import { formFail, raw } from '#lib/server/validation.js';
import { liveKey } from '#lib/live-topics.js';
import { stepSummary, TEMPLATES } from '#lib/routines.js';
import { COMMANDS } from '#lib/voice/commands.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireParent(event);
	event.depends(liveKey('family'));
	const list = await listRoutines(family.id);
	return {
		routines: list.map((r) => ({
			id: r.id,
			name: r.name,
			icon: r.icon,
			phrases: r.phrases,
			enabled: r.enabled,
			parentsOnly: r.parentsOnly,
			onTablet: r.onTablet,
			lastRunAt: r.lastRunAt?.toISOString() ?? null,
			steps: r.steps.map((s, i) => ({
				kind: s.kind,
				summary: stepSummary(s),
				together: i > 0 && !!s.together
			}))
		})),
		templates: TEMPLATES.map((t) => ({ key: t.key, name: t.name, icon: t.icon })),
		// Jede Funktion der App als Baustein: Beispielsätze aus dem Befehlsregister
		examples: [...new Set(COMMANDS.map((c) => c.example))]
	};
};

function act(
	fn: (familyId: string, form: FormData) => Promise<unknown>,
	saved: string | ((result: unknown) => string)
): Actions[string] {
	return async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const result = await fn(family.id, form);
			return { saved: typeof saved === 'string' ? saved : saved(result), routine: raw(form, 'id') };
		} catch (e) {
			return formFail(e, { routine: raw(form, 'id') });
		}
	};
}

export const actions: Actions = {
	create: act(
		(id, form) => createRoutine(id, form),
		'Routine angelegt – jetzt Bausteine hinzufügen.'
	),
	template: act((id, form) => createFromTemplate(id, raw(form, 'key')), 'Vorlage übernommen.'),
	update: act(updateRoutine, 'Routine gespeichert.'),
	remove: act((id, form) => deleteRoutine(id, raw(form, 'id')), 'Routine gelöscht.'),
	addStep: act(addStep, 'Baustein hinzugefügt.'),
	removeStep: act(removeStep, 'Baustein entfernt.'),
	moveStep: act(moveStep, 'Reihenfolge geändert.'),
	together: act(toggleTogether, (on) =>
		on ? 'Läuft jetzt gleichzeitig mit dem Baustein davor.' : 'Läuft jetzt nach dem Baustein davor.'
	)
};
