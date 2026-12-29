import type { Actions, PageServerLoad } from './$types';
import { requireDevice } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import {
	answerDrill,
	endDrill,
	getDrill,
	hideDrill,
	listDrillSets,
	selfCheckDrill,
	startDrill,
	stepDrill
} from '#lib/server/drill.js';
import { checkSheet } from '#lib/server/drill-sheet.js';
import { openSchoolWork, setWorkDone, togglePlanStep } from '#lib/server/schoolwork.js';
import { todayFor } from '#lib/server/today.js';
import { daysUntil, dueLabel, todayStep, workName } from '#lib/schoolwork.js';
import { FormError, formFail, raw } from '#lib/server/validation.js';
import { liveKey } from '#lib/live-topics.js';
import { isPracticeMode, roundDone, roundSpeech, type PracticeMode } from '#lib/drill.js';

/** Lern-Übungen am Tablet: Einmaleins, Diktat, Lernwörter */
export const load: PageServerLoad = async (event) => {
	const { family, device } = requireDevice(event);
	event.depends(liveKey('learn'));
	const [sets, people, drill, work] = await Promise.all([
		listDrillSets(family.id),
		listFamilyMembers(family.id),
		getDrill(device.id),
		openSchoolWork(family)
	]);
	const today = todayFor(family);
	const nameOf = new Map(people.map((p) => [p.id, p.displayName]));
	let current = null;
	if (drill) {
		const { session, set, name } = drill;
		const mode = session.mode as PracticeMode;
		const round = session.round;
		const done = roundDone(round);
		const task = round.tasks[round.index] ?? null;
		current = {
			mode,
			title: set.title,
			name,
			done,
			index: Math.min(round.index + 1, round.tasks.length),
			total: round.tasks.length,
			right: round.right,
			// Beim Diktat bleibt das Wort verborgen; bei Lernwörtern nur, solange verdeckt
			question: task && !done ? (mode === 'diktat' || session.hidden ? null : task.q) : null,
			say: task && !done ? task.say : null,
			hidden: session.hidden,
			note: session.note,
			summary: done ? roundSpeech(round, mode) : null,
			words: done && mode !== 'times' ? set.words : [],
			wrong: round.wrong
		};
	}
	return {
		current,
		// Hausaufgaben und Arbeiten der nächsten zwei Wochen, mit Lernschritt für heute
		work: work
			.filter((w) => daysUntil(w.dueOn, today) <= 14)
			.slice(0, 12)
			.map((w) => {
				const step = w.kind === 'exam' ? todayStep(w.plan, today) : null;
				return {
					id: w.id,
					kind: w.kind,
					name: nameOf.get(w.memberId) ?? '',
					label: workName(w),
					due: daysUntil(w.dueOn, today) < 0 ? 'überfällig' : dueLabel(w.dueOn, today),
					days: daysUntil(w.dueOn, today),
					step: step ? { day: step.day, text: step.step, done: step.done } : null
				};
			}),
		sets: sets.map((s) => ({
			id: s.id,
			kind: s.kind,
			title: s.title,
			name: nameOf.get(s.memberId) ?? '',
			count: s.kind === 'times' ? s.rows.length : s.words.length
		}))
	};
};

export const actions: Actions = {
	start: async (event) => {
		const { family, device } = requireDevice(event);
		const form = await event.request.formData();
		const mode = raw(form, 'mode');
		try {
			if (!isPracticeMode(mode)) throw new FormError('Bitte eine Übung wählen.');
			return { say: await startDrill(family.id, device.id, raw(form, 'setId'), mode) };
		} catch (e) {
			return formFail(e);
		}
	},
	answer: async (event) => {
		const { family, device } = requireDevice(event);
		const form = await event.request.formData();
		const value = raw(form, 'value');
		const n = value === '' ? null : Number(value);
		return {
			say: await answerDrill(family.id, device.id, n !== null && Number.isInteger(n) ? n : null)
		};
	},
	self: async (event) => {
		const { family, device } = requireDevice(event);
		const form = await event.request.formData();
		return { say: await selfCheckDrill(family.id, device.id, raw(form, 'ok') === '1') };
	},
	hide: async (event) => {
		const { family, device } = requireDevice(event);
		const form = await event.request.formData();
		return { say: await hideDrill(family.id, device.id, raw(form, 'hidden') === '1') };
	},
	step: async (event) => {
		const { family, device } = requireDevice(event);
		const form = await event.request.formData();
		const delta = Math.sign(Number(raw(form, 'delta')) || 0);
		return { say: await stepDrill(family.id, device.id, delta) };
	},
	sheet: async (event) => {
		const { family, device } = requireDevice(event);
		const form = await event.request.formData();
		try {
			const photo = form.get('photo');
			const result = await checkSheet(family, device.id, photo instanceof File ? photo : null);
			return { say: result.say, items: result.items };
		} catch (e) {
			return formFail(e);
		}
	},
	workDone: async (event) => {
		const { family } = requireDevice(event);
		const form = await event.request.formData();
		try {
			const name = await setWorkDone(family.id, raw(form, 'id'), true);
			return { say: `Super, ${name} ist abgehakt.` };
		} catch (e) {
			return formFail(e);
		}
	},
	planStep: async (event) => {
		const { family } = requireDevice(event);
		const form = await event.request.formData();
		try {
			const done = await togglePlanStep(family.id, raw(form, 'id'), raw(form, 'day'));
			return { say: done ? 'Lernschritt geschafft – stark!' : 'Lernschritt wieder offen.' };
		} catch (e) {
			return formFail(e);
		}
	},
	end: async (event) => {
		const { family, device } = requireDevice(event);
		await endDrill(family.id, device.id);
		return {};
	}
};
