import { describe, expect, it } from 'vitest';
import {
	dueLabel,
	examPlan,
	examSpeech,
	homeworkSpeech,
	missedSteps,
	openWork,
	parseWeekPlan,
	replan,
	sameSubject,
	subjectIn,
	todayStep,
	workName,
	type Work
} from './schoolwork';

// 2026-12-29 ist ein Dienstag
const TODAY = '2026-12-29';

const work = (over: Partial<Work>): Work => ({
	id: over.id ?? 'w',
	kind: 'homework',
	subject: 'Mathe',
	title: 'S. 34',
	dueOn: '2026-12-30',
	doneAt: null,
	plan: [],
	...over
});

describe('Lernplan', () => {
	it('verteilt höchstens fünf Schritte auf die Tage vor der Arbeit', () => {
		const plan = examPlan(TODAY, '2027-01-08');
		expect(plan.map((s) => s.day)).toEqual([
			'2027-01-03',
			'2027-01-04',
			'2027-01-05',
			'2027-01-06',
			'2027-01-07'
		]);
		expect(plan[0].step).toBe('Stoff durchlesen und Fragen sammeln');
		expect(plan.at(-1)?.step).toBe('Kurz wiederholen und früh schlafen');
	});
	it('bei wenig Zeit bleiben Probetest und Wiederholen', () => {
		expect(examPlan(TODAY, '2026-12-31').map((s) => [s.day, s.step])).toEqual([
			['2026-12-29', 'Probetest machen'],
			['2026-12-30', 'Kurz wiederholen und früh schlafen']
		]);
		expect(examPlan(TODAY, TODAY)).toEqual([]);
		expect(examPlan(TODAY, '2026-12-01')).toEqual([]);
	});
	it('behält Erledigtes beim Verschieben', () => {
		const old = examPlan(TODAY, '2027-01-01').map((s, i) => ({ ...s, done: i === 0 }));
		const next = replan(old, TODAY, '2027-01-05');
		expect(next.find((s) => s.step === old[0].step)?.done).toBe(true);
		expect(next.filter((s) => s.done)).toHaveLength(1);
	});
	it('findet den Schritt von heute und Verpasstes', () => {
		const plan = examPlan('2026-12-26', '2026-12-31');
		expect(todayStep(plan, TODAY)?.step).toBe('Probetest machen');
		expect(missedSteps(plan, TODAY).map((s) => s.day)).toEqual([
			'2026-12-26',
			'2026-12-27',
			'2026-12-28'
		]);
	});
});

describe('Anzeige und Sprache', () => {
	it('beschriftet Fälligkeiten', () => {
		expect(dueLabel(TODAY, TODAY)).toBe('heute');
		expect(dueLabel('2026-12-30', TODAY)).toBe('morgen');
		expect(dueLabel('2027-01-01', TODAY)).toBe('am Freitag');
		expect(dueLabel('2027-01-12', TODAY)).toBe('in 14 Tagen');
		expect(dueLabel('2026-12-28', TODAY)).toBe('gestern');
		expect(dueLabel('2026-12-25', TODAY)).toBe('vor 4 Tagen');
	});
	it('benennt Aufgaben und Arbeiten', () => {
		expect(workName(work({}))).toBe('Mathe – S. 34');
		expect(workName(work({ subject: '', title: '' }))).toBe('Hausaufgabe');
		expect(workName(work({ kind: 'exam', title: '' }))).toBe('Mathe-Arbeit');
		expect(workName(work({ kind: 'exam', title: 'Brüche' }))).toBe('Mathe-Arbeit (Brüche)');
	});
	it('sortiert offene, Arbeiten nur bis zum Tag selbst', () => {
		const list = [
			work({ id: 'a', dueOn: '2027-01-02' }),
			work({ id: 'b', dueOn: '2026-12-28' }),
			work({ id: 'c', doneAt: new Date() }),
			work({ id: 'd', kind: 'exam', dueOn: '2026-12-28' }),
			work({ id: 'e', kind: 'exam', dueOn: TODAY })
		];
		expect(openWork(list, TODAY).map((w) => w.id)).toEqual(['b', 'e', 'a']);
	});
	it('sagt Hausaufgaben an', () => {
		expect(homeworkSpeech('Ben', [], TODAY)).toBe('Ben hat gerade keine Hausaufgaben eingetragen.');
		expect(
			homeworkSpeech(
				'Ben',
				[
					work({}),
					work({ id: 'x', subject: 'Deutsch', title: 'Gedicht', dueOn: '2027-01-01' }),
					work({ id: 'y', subject: 'Englisch', title: 'Vokabeln', dueOn: '2026-12-28' })
				],
				TODAY
			)
		).toBe(
			'Ben hat auf: Englisch – Vokabeln (überfällig), Mathe – S. 34 bis morgen und Deutsch – Gedicht bis am Freitag.'
		);
	});
	it('sagt die nächste Arbeit mit Lernschritt an', () => {
		expect(examSpeech('Ben', [], TODAY)).toBe('Für Ben ist keine Klassenarbeit eingetragen.');
		const plan = examPlan('2026-12-27', '2027-01-01');
		const say = examSpeech(
			'Ben',
			[
				work({ kind: 'exam', dueOn: '2027-01-01', title: '', plan }),
				work({ id: 'z', kind: 'exam', subject: 'Deutsch', title: '', dueOn: '2027-01-20' })
			],
			TODAY
		);
		expect(say).toBe(
			'Bens Mathe-Arbeit ist am Freitag. Heute im Lernplan: Schwieriges nochmal üben. Nachholen: Stoff durchlesen und Fragen sammeln, Aufgaben üben. Danach: Deutsch-Arbeit in 22 Tagen.'
		);
	});
});

describe('Fächer', () => {
	it('erkennt Fächer im Satz', () => {
		expect(subjectIn(['die', 'mathehausaufgabe', 'ist', 'fertig'])).toBe('Mathe');
		expect(subjectIn(['in', 'deutsch'])).toBe('Deutsch');
		expect(subjectIn(['heute'])).toBeNull();
		expect(sameSubject('Mathematik', 'mathe')).toBe(true);
		expect(sameSubject('Kunst', 'Musik')).toBe(false);
	});
});

describe('Wochenplan vom Foto', () => {
	it('übernimmt nur gültige, nahe Termine', () => {
		expect(
			parseWeekPlan(
				{
					items: [
						{ kind: 'homework', subject: 'Mathe', title: 'AH  S. 34', dueOn: '2026-12-30' },
						{ kind: 'homework', subject: 'Mathe', title: 'AH S. 34', dueOn: '2026-12-30' },
						{ kind: 'exam', subject: 'Deutsch', title: 'Diktat', dueOn: '2027-01-15' },
						{ kind: 'exam', subject: 'Sport', title: '', dueOn: '2027-13-01' },
						{ kind: 'quiz', subject: 'Kunst', title: 'x', dueOn: '2027-01-02' },
						{ kind: 'homework', subject: 'Alt', title: 'x', dueOn: '2026-12-01' },
						{ kind: 'homework', subject: 'Fern', title: 'x', dueOn: '2027-09-01' },
						{ kind: 'homework', subject: '', title: '', dueOn: '2027-01-02' }
					]
				},
				TODAY
			)
		).toEqual([
			{ kind: 'homework', subject: 'Mathe', title: 'AH S. 34', dueOn: '2026-12-30' },
			{ kind: 'exam', subject: 'Deutsch', title: 'Diktat', dueOn: '2027-01-15' }
		]);
		expect(parseWeekPlan(null, TODAY)).toEqual([]);
	});
});
