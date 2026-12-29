import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import { aiConfigured } from '#lib/server/ai/access.js';
import {
	commandSettings,
	fillAliases,
	setCommandDisabled,
	setOwnPhrases
} from '#lib/server/voice/commands.js';
import { formFail, raw } from '#lib/server/validation.js';
import { addWord, confirmWord, listWords, removeWord } from '#lib/server/voice/dictionary.js';
import { COMMANDS, commandAreas, type CommandDef } from '#lib/voice/commands.js';

/**
 * Sprachbefehle: alles, was das Tablet per Sprache kann – mit Beispielen, eigenen und
 * KI-Alternativwörtern und zum Abschalten einzelner Befehle (nur Eltern ändern).
 */
export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	const settings = await commandSettings(family.id);
	const byId = new Map(settings.rows.map((r) => [r.commandId, r]));
	const all: readonly CommandDef[] = COMMANDS;
	return {
		isParent: member.role === 'parent',
		ai: aiConfigured(family),
		voice: family.voiceEnabled,
		words: await listWords(family.id),
		areas: commandAreas().map((area) => ({
			area,
			commands: all
				.filter((c) => c.area === area)
				.map((c) => {
					const row = byId.get(c.id);
					return {
						id: c.id,
						label: c.label,
						example: c.example,
						phrases: c.phrases.map((p) => p.replaceAll('+', '')),
						parentOnly: !!c.parentOnly,
						asks: (c.params ?? []).filter((p) => !p.optional).map((p) => p.ask),
						aiPhrases: row?.aiPhrases ?? [],
						ownPhrases: row?.ownPhrases ?? [],
						disabled: row?.disabled ?? false
					};
				})
		}))
	};
};

function parentOnly(role: string) {
	return role === 'parent' ? null : fail(403, { error: 'Das können nur Eltern ändern.' });
}

export const actions: Actions = {
	wordAdd: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const denied = parentOnly(member.role);
		if (denied) return denied;
		const form = await event.request.formData();
		const ok = await addWord(family.id, raw(form, 'heard'), raw(form, 'means'));
		if (!ok)
			return fail(400, {
				error: 'Bitte zwei verschiedene Wörter eintragen (höchstens 200 Einträge).'
			});
		return { saved: 'Ins Wörterbuch eingetragen.' };
	},
	wordConfirm: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const denied = parentOnly(member.role);
		if (denied) return denied;
		await confirmWord(family.id, raw(await event.request.formData(), 'id'));
		return { saved: 'Gemerkt – das Tablet versteht es jetzt.' };
	},
	wordRemove: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const denied = parentOnly(member.role);
		if (denied) return denied;
		await removeWord(family.id, raw(await event.request.formData(), 'id'));
		return { saved: 'Aus dem Wörterbuch entfernt.' };
	},
	toggle: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const denied = parentOnly(member.role);
		if (denied) return denied;
		const form = await event.request.formData();
		try {
			const off = raw(form, 'off') === '1';
			await setCommandDisabled(family.id, raw(form, 'id'), off);
			return { saved: off ? 'Befehl abgeschaltet.' : 'Befehl eingeschaltet.' };
		} catch (e) {
			return formFail(e);
		}
	},
	phrases: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const denied = parentOnly(member.role);
		if (denied) return denied;
		const form = await event.request.formData();
		try {
			const n = await setOwnPhrases(family.id, raw(form, 'id'), raw(form, 'phrases'));
			return { saved: n ? `${n} eigene Wörter gespeichert.` : 'Eigene Wörter entfernt.' };
		} catch (e) {
			return formFail(e);
		}
	},
	fill: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const denied = parentOnly(member.role);
		if (denied) return denied;
		const form = await event.request.formData();
		try {
			const n = await fillAliases(family, { onlyMissing: raw(form, 'all') !== '1' });
			return {
				saved: n
					? `Die KI hat für ${n} Befehle Alternativwörter ergänzt.`
					: 'Die KI hat nichts Neues gefunden.'
			};
		} catch (e) {
			return formFail(e);
		}
	}
};
