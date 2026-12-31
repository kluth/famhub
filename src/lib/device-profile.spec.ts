import { describe, expect, it } from 'vitest';
import {
	DEFAULT_PROFILE,
	profileForKind,
	allowsMember,
	effectiveProfile,
	normalizeProfile,
	profileFromForm,
	showsArea
} from './device-profile.js';

describe('Geräteprofil', () => {
	it('fehlend oder kaputt: wie bisher', () => {
		expect(normalizeProfile(null)).toEqual(DEFAULT_PROFILE);
		expect(normalizeProfile('x')).toEqual(DEFAULT_PROFILE);
		expect(
			normalizeProfile({ areas: ['chores', 'nope', 'chores'], camera: 0, nightFrom: '25:00' })
		).toEqual({ ...DEFAULT_PROFILE, areas: ['chores'] });
		expect(normalizeProfile({ room: '  ' + 'K'.repeat(40) }).room).toHaveLength(30);
		expect(normalizeProfile({ camera: false, mic: false })).toMatchObject({
			camera: false,
			mic: false
		});
	});
	it('aus dem Formular', () => {
		const f = new FormData();
		f.set('room', 'Kinderzimmer');
		f.append('areas', 'chores');
		f.append('areas', 'garden');
		f.append('members', 'a');
		f.append('members', 'fremd');
		f.set('nightFrom', '20:00');
		f.set('nightTo', '07:00');
		f.set('camera', 'on');
		expect(profileFromForm(f, ['a', 'b'])).toEqual({
			kind: 'tablet',
			room: 'Kinderzimmer',
			areas: ['chores', 'garden'],
			members: ['a'],
			nightFrom: '20:00',
			nightTo: '07:00',
			camera: true,
			mic: false
		});
		const half = new FormData();
		half.set('nightFrom', '20:00');
		expect(profileFromForm(half, [])).toMatchObject({ nightFrom: null, nightTo: null });
	});
	it('Nachtruhe schaltet Kamera und Mikro ab', () => {
		const p = { ...DEFAULT_PROFILE, nightFrom: '20:00', nightTo: '07:00' };
		expect(effectiveProfile(p, '21:30')).toEqual({ night: true, camera: false, mic: false });
		expect(effectiveProfile(p, '07:00')).toEqual({ night: false, camera: true, mic: true });
		expect(effectiveProfile({ ...p, mic: false }, '12:00').mic).toBe(false);
	});
	it('Bereiche und Personen', () => {
		expect(showsArea(DEFAULT_PROFILE, 'chores')).toBe(true);
		expect(showsArea({ areas: ['garden'] }, 'chores')).toBe(false);
		expect(showsArea({ areas: ['garden'] }, 'garden')).toBe(true);
		expect(allowsMember({ members: [] }, 'x')).toBe(true);
		expect(allowsMember({ members: ['y'] }, 'x')).toBe(false);
		expect(allowsMember({ members: ['x'] }, 'x')).toBe(true);
	});
});

describe('Fernseher', () => {
	it('startet ohne Kamera und Mikro', () => {
		expect(profileForKind('tv')).toEqual({
			...DEFAULT_PROFILE,
			kind: 'tv',
			camera: false,
			mic: false
		});
		expect(profileForKind('tablet')).toEqual(DEFAULT_PROFILE);
	});

	it('Geräteart bleibt erhalten, Unbekanntes wird Tablet', () => {
		expect(normalizeProfile({ kind: 'tv' }).kind).toBe('tv');
		expect(normalizeProfile({ kind: 'radio' }).kind).toBe('tablet');
	});
});
