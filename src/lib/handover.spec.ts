import { describe, expect, it } from 'vitest';
import { imageMime, isSitterTask, sitterTodos } from './handover';

describe('Haussitter-Aufgaben (P16)', () => {
	const pickups = [{ date: '2027-01-05', label: 'Restmüll' }];

	it('gießt jeden zweiten Tag ab dem ersten', () => {
		const keys = (day: string) => sitterTodos(day, '2027-01-02', ['water'], []).map((t) => t.key);
		expect(keys('2027-01-02')).toEqual(['water']);
		expect(keys('2027-01-03')).toEqual([]);
		expect(keys('2027-01-04')).toEqual(['water']);
	});

	it('Tonnen nur am Vorabend raus und am Abholtag wieder rein', () => {
		expect(sitterTodos('2027-01-04', '2027-01-02', ['bins'], pickups)).toEqual([
			{ key: 'bins-out', icon: '🗑️', label: 'Tonne heute Abend rausstellen', detail: 'Restmüll' }
		]);
		expect(sitterTodos('2027-01-05', '2027-01-02', ['bins'], pickups)).toEqual([
			{ key: 'bins-in', icon: '🗑️', label: 'Tonne wieder reinholen', detail: 'Restmüll' }
		]);
		expect(sitterTodos('2027-01-03', '2027-01-02', ['bins'], pickups)).toEqual([]);
	});

	it('Briefkasten, Tier und eigene Aufgaben täglich, Unbekanntes nie', () => {
		expect(
			sitterTodos('2027-01-03', '2027-01-02', ['mail', 'pet', 'custom:Rollläden hoch', 'x'], [])
		).toEqual([
			{ key: 'mail', icon: '📬', label: 'Briefkasten leeren', detail: null },
			{ key: 'pet', icon: '🐱', label: 'Tier füttern', detail: null },
			{ key: 'custom:Rollläden hoch', icon: '✅', label: 'Rollläden hoch', detail: null }
		]);
		expect(isSitterTask('mail')).toBe(true);
		expect(isSitterTask('toString')).toBe(false);
	});

	it('erkennt Fotos an den ersten Bytes', () => {
		expect(imageMime(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
		expect(imageMime(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d]))).toBe('image/png');
		const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
		expect(imageMime(webp)).toBe('image/webp');
		expect(imageMime(new TextEncoder().encode('<svg onload=alert(1)>'))).toBeNull();
	});
});
