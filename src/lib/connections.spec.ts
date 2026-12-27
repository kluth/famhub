import { describe, expect, it } from 'vitest';
import {
	connectionIssue,
	issueKey,
	statusText,
	worthTelling,
	type ConnectionState
} from './connections';

const now = new Date('2026-12-27T12:00:00Z');
const base: ConnectionState = {
	key: 'google',
	id: 'g1',
	label: 'Google-Kalender (papa@…)',
	okAt: new Date('2026-12-27T11:50:00Z'),
	error: null,
	href: '/app/calendar/settings',
	ownerId: 'p'
};

describe('Verbindungswächter', () => {
	it('Fehler oder lange kein Abgleich ist eine Störung', () => {
		expect(connectionIssue(base, now)).toBeNull();
		expect(connectionIssue({ ...base, error: 'Zugriff entzogen' }, now)?.problem).toBe(
			'Zugriff entzogen'
		);
		expect(
			connectionIssue({ ...base, okAt: new Date('2026-12-27T05:00:00Z') }, now)?.problem
		).toContain('kein Abgleich');
		expect(
			connectionIssue({ ...base, key: 'waste', okAt: new Date('2026-12-20T05:00:00Z') }, now)
		).toBeNull();
	});

	it('kurze Aussetzer bleiben still', () => {
		const issue = connectionIssue({ ...base, error: 'Zeitüberschreitung' }, now)!;
		expect(worthTelling(issue, now)).toBe(false);
		expect(worthTelling({ ...issue, okAt: new Date('2026-12-27T10:00:00Z') }, now)).toBe(true);
		expect(worthTelling({ ...issue, okAt: null }, now)).toBe(true);
	});

	it('Statuspunkt und einmaliger Hinweis', () => {
		expect(statusText([])).toBeNull();
		expect(statusText([{ label: 'Picnic' }, { label: 'Wetter' }])).toBe(
			'Verbindung gestört: Picnic, Wetter'
		);
		expect(issueKey({ key: 'google', id: 'g1', okAt: base.okAt })).toBe(
			'conn:google:g1:2026-12-27T11:50:00.000Z'
		);
	});
});
