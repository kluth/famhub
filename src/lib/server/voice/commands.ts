/**
 * Ausführung der Sprachbefehle aus dem Befehlsregister (`#lib/voice/commands.ts`): je Kennung
 * ein Fall, der die Funktionen der App benutzt – dieselben Regeln wie beim Antippen. Dazu die
 * Einstellungen der Familie (eigene und KI-Alternativwörter, abgeschaltete Befehle).
 */
import { and, eq } from 'drizzle-orm';
import { db } from '../db/index.js';
import { devices, voiceCommandSettings, type Family, type Member } from '../db/schema.js';
import { untilLabel } from '#lib/tv.js';
import { setCandles } from '../candles.js';
import { FormError } from '../validation.js';
import { addDays, isoWeekday } from '#lib/chores/schedule.js';
import type { ChangeUndo } from '#lib/changes.js';
import type { Viewer } from '#lib/calendar/filters.js';
import { DEADLINE_ICONS } from '#lib/deadlines.js';
import { COUNTDOWN_ICONS } from '#lib/special-days.js';
import { hourIn, localTime, startOfLocalDay, zonedToUtc } from '#lib/time.js';
import {
	ALT_SCHEMA,
	ALT_SYSTEM,
	altPrompt,
	commandById,
	commandsFor,
	COMMANDS,
	parseAltAnswer,
	readParams,
	type CommandDef,
	type CommandMatch,
	type MatchOptions,
	type ParamValue
} from '#lib/voice/commands.js';
import { KIOSK_PAGES } from '#lib/voice/intents.js';
import { titleScore, tokenize } from '#lib/voice/text.js';
import { aiAccess, aiJson } from '../ai/access.js';
import { eventsForDays, deleteEvent, getEvent, updateEvent } from '../calendar.js';
import {
	adjustPoints,
	choreBoard,
	claimChore,
	createChore,
	listRewards,
	parseChoreForm,
	redeemReward,
	releaseChore
} from '../chores.js';
import { createDeadline } from '../deadlines.js';
import { clearMeal, setMeal } from '../meals.js';
import { listParcels } from '../parcels.js';
import { cancelContract, listContracts } from '../contracts.js';
import { startResearch } from '../contract-research.js';
import { checkPrices, createAcquisition, listAcquisitions } from '../acquisitions.js';
import { acquisitionAnswer, acquisitionsOverview } from '#lib/acquisitions.js';
import { listCourses } from '../feast.js';
import { parentLoads } from '../load.js';
import { addMilestone } from '../milestones.js';
import { listOccasions } from '../occasions.js';
import { listParties } from '../parties.js';
import { shiftsIn } from '../sitter-hours.js';
import { taxOverview } from '../tax-folder.js';
import { cookPlan } from '#lib/feast.js';
import { totalsByName } from '#lib/sitter-hours.js';
import { taxDeadline, taxYear } from '#lib/tax-folder.js';
import {
	contractsAnswer,
	cookPlanAnswer,
	loadAnswer,
	occasionsAnswer,
	sitterAnswer,
	taxAnswer
} from '#lib/voice/answers-more.js';
import { createPost, listPosts } from '../posts.js';
import { callParent, startQuiet, stopQuiet } from '../quiet.js';
import { quietEnd } from '#lib/quiet.js';
import { listOptions } from '../schoolchange.js';
import { saveSchoolWork } from '../schoolwork.js';
import { clearChecked, deleteItem, listItems, setChecked } from '../shopping.js';
import { createCountdown, parseCountdownForm } from '../special-days.js';
import { listRoutines } from '../routines.js';
import { startBabysitter, stopBabysitter } from '../health.js';
import { upcomingStops } from '../maps.js';
import { distanceSpoken } from '#lib/maps.js';
import { addOuting, addWish, listPolls, listWishes, startEveningEarly } from '../together.js';
import { startMorning, stopMorning } from '../morning.js';
import { addNote, notesOfDay, setNoteDone } from '../morning-notes.js';
import { addItems, loadTemplates } from '../chore-templates.js';
import { listFor, matchTemplate, placeholders } from '#lib/chores/templates.js';
import { rhythmFields, rhythmWords } from '#lib/voice/rhythm.js';
import { weekdaysWords } from '#lib/voice/weekdays.js';
import { cleanNoteText, notesSpoken } from '#lib/morning-notes.js';
import {
	advance as advancePartyRoom,
	closeRoom,
	roomOfDevice,
	startGame as startPartyGame
} from '../spieleabend.js';
import { GAMES, isGameKind, partyStandings } from '#lib/spieleabend.js';

/* ---------- Einstellungen der Familie ---------- */

export type CommandSettings = {
	aliases: Record<string, string[]>;
	disabled: Set<string>;
	rows: { commandId: string; aiPhrases: string[]; ownPhrases: string[]; disabled: boolean }[];
};

export async function commandSettings(familyId: string): Promise<CommandSettings> {
	const rows = await db
		.select({
			commandId: voiceCommandSettings.commandId,
			aiPhrases: voiceCommandSettings.aiPhrases,
			ownPhrases: voiceCommandSettings.ownPhrases,
			disabled: voiceCommandSettings.disabled
		})
		.from(voiceCommandSettings)
		.where(eq(voiceCommandSettings.familyId, familyId));
	const aliases: Record<string, string[]> = {};
	const disabled = new Set<string>();
	for (const r of rows) {
		if (!commandById(r.commandId)) continue;
		aliases[r.commandId] = [...new Set([...r.ownPhrases, ...r.aiPhrases])];
		if (r.disabled) disabled.add(r.commandId);
	}
	return { aliases, disabled, rows };
}

async function upsert(
	familyId: string,
	commandId: string,
	set: Partial<{ aiPhrases: string[]; ownPhrases: string[]; disabled: boolean }>
) {
	await db
		.insert(voiceCommandSettings)
		.values({ familyId, commandId, ...set })
		.onConflictDoUpdate({
			target: [voiceCommandSettings.familyId, voiceCommandSettings.commandId],
			set: { ...set, updatedAt: new Date() }
		});
}

export async function setCommandDisabled(familyId: string, commandId: string, disabled: boolean) {
	if (!commandById(commandId)) throw new FormError('Diesen Befehl gibt es nicht.');
	await upsert(familyId, commandId, { disabled });
}

/** Eigene Alternativwörter (eins je Zeile oder durch Komma getrennt) */
export async function setOwnPhrases(familyId: string, commandId: string, text: string) {
	if (!commandById(commandId)) throw new FormError('Diesen Befehl gibt es nicht.');
	const phrases = [
		...new Set(
			text
				.split(/[\n,;]/)
				.map((p) => p.trim().toLowerCase().replace(/\s+/g, ' '))
				.filter((p) => p.length >= 3 && p.length <= 60)
		)
	].slice(0, 20);
	await upsert(familyId, commandId, { ownPhrases: phrases });
	return phrases.length;
}

/** So viele Befehle fragt die KI auf einmal */
const ALT_BATCH = 15;

/**
 * KI-Alternativwörter für alle Befehle (oder nur fehlende). Eigene Wörter bleiben immer; die
 * KI-Wörter eines Befehls werden ersetzt. Gibt die Zahl der ergänzten Befehle zurück.
 */
export async function fillAliases(family: Family, opts: { onlyMissing?: boolean } = {}) {
	const access = await aiAccess(family);
	if (!access) throw new FormError('Für Alternativwörter bitte zuerst die KI einrichten.');
	const { rows } = await commandSettings(family.id);
	const done = new Set(rows.filter((r) => r.aiPhrases.length).map((r) => r.commandId));
	const todo: CommandDef[] = COMMANDS.filter((c) => !opts.onlyMissing || !done.has(c.id));
	let filled = 0;
	for (let i = 0; i < todo.length; i += ALT_BATCH) {
		const batch = todo.slice(i, i + ALT_BATCH);
		const raw = await aiJson(access, ALT_SYSTEM, ALT_SCHEMA, altPrompt(batch)).catch(() => null);
		const answer = parseAltAnswer(
			raw,
			batch.map((c) => c.id)
		);
		for (const [id, phrases] of answer) {
			await upsert(family.id, id, { aiPhrases: phrases });
			filled++;
		}
	}
	return filled;
}

/* ---------- Ausführen ---------- */

export type CommandCtx = {
	family: Family;
	today: string;
	members: Member[];
	lists: { id: string; name: string }[];
	viewer: Viewer;
	activeMember: Member | null;
	/** Das Gerät, an dem gesprochen wird */
	deviceId?: string;
};

export type CommandTools = {
	reply: (say: string, extra?: Record<string, unknown>) => import('./handle.js').VoiceReply;
	record: (
		who: Member | null,
		kind: string,
		summary: string,
		undo: ChangeUndo | null
	) => Promise<string>;
	/** Elternteil, das gerade per Sprache handeln darf (nicht nur am Gesicht erkannt) */
	parent: Member | null;
	/** Wer spricht (Name, Stimme oder angemeldet) */
	speaker: Member | null;
};

export function matchOptions(ctx: CommandCtx, settings: CommandSettings): MatchOptions {
	return {
		today: ctx.today,
		members: ctx.members.map((m) => ({ id: m.id, name: m.displayName, alias: m.callName })),
		aliases: settings.aliases,
		disabled: settings.disabled
	};
}

/** Fehlende Angaben aus dem nächsten Satz ergänzen („Bis wann?“ – „Freitag“) */
export function fillMissing(
	def: CommandDef,
	known: Record<string, ParamValue>,
	missing: string[],
	transcript: string,
	opts: MatchOptions
): { params: Record<string, ParamValue>; missing: string[] } {
	const fresh = readParams(def, tokenize(transcript), opts, new Set()).params;
	const params = { ...known };
	for (const name of missing) {
		if (fresh[name] !== undefined) params[name] = fresh[name];
		// Nur Text fehlte: der ganze Satz ist der Text
		else if (name === 'text' && transcript.trim()) params.text = transcript.trim().slice(0, 120);
	}
	const required = (def.params ?? []).filter((p) => !p.optional).map((p) => p.name);
	return { params, missing: required.filter((n) => params[n] === undefined) };
}

const WEEKDAY = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];

export function dayLabel(day: string, today: string): string {
	if (day === today) return 'heute';
	if (day === addDays(today, 1)) return 'morgen';
	if (day === addDays(today, 2)) return 'übermorgen';
	const [, m, d] = day.split('-').map(Number);
	return `am ${WEEKDAY[isoWeekday(day) - 1]}, ${d}.${m}.`;
}

const str = (v: ParamValue | undefined) => (typeof v === 'string' ? v : undefined);
const num = (v: ParamValue | undefined) => (typeof v === 'number' ? v : undefined);

function form(fields: Record<string, string | string[] | undefined>) {
	const fd = new FormData();
	for (const [k, v] of Object.entries(fields)) {
		if (v === undefined) continue;
		for (const x of Array.isArray(v) ? v : [v]) fd.append(k, x);
	}
	return fd;
}

/** Fragt nach der ersten fehlenden Angabe */
export function askFor(
	def: CommandDef,
	match: Pick<CommandMatch, 'params' | 'missing'>,
	tools: CommandTools
) {
	const param = def.params?.find((p) => p.name === match.missing[0]);
	return tools.reply(param?.ask ?? 'Wie genau?', {
		pending: {
			need: 'params',
			id: def.id,
			params: match.params,
			speakerId: tools.speaker?.id ?? null
		}
	});
}

/** Führt einen erkannten Befehl aus. Fehlen Angaben, fragt das Tablet nach. */
export async function runCommand(
	ctx: CommandCtx,
	match: Pick<CommandMatch, 'id' | 'params' | 'missing'>,
	tools: CommandTools
): Promise<import('./handle.js').VoiceReply> {
	const def = commandById(match.id);
	const { reply } = tools;
	if (!def) return reply('Das kann ich leider noch nicht.', { understood: false });
	if (def.page) return reply(`Ich zeige dir ${KIOSK_PAGES[def.page]}.`, { navigate: def.page });
	if (def.parentOnly && !tools.parent) {
		return reply('Das machen bitte Mama oder Papa – sag kurz deinen Namen oder melde dich an.');
	}
	if (match.missing.length) return askFor(def, match, tools);
	try {
		return await execute(ctx, def, match.params, tools);
	} catch (e) {
		if (e instanceof FormError) return reply(e.message);
		throw e;
	}
}

async function execute(
	ctx: CommandCtx,
	def: CommandDef,
	p: Record<string, ParamValue>,
	tools: CommandTools
): Promise<import('./handle.js').VoiceReply> {
	const { family, today } = ctx;
	const { reply, record, parent, speaker } = tools;
	const text = str(p.text);
	const day = str(p.day);
	const memberId = str(p.member);
	const member = memberId ? (ctx.members.find((m) => m.id === memberId) ?? null) : null;
	const actor = parent ?? speaker;

	if (def.id.startsWith('party.play.')) {
		const kind = def.id.slice('party.play.'.length);
		const room = ctx.deviceId ? roomOfDevice(ctx.deviceId) : null;
		if (!isGameKind(kind)) return reply('Das Spiel kenne ich nicht.');
		if (!room) {
			return reply('Erst den Spieleabend öffnen – sag „Spieleabend starten“.', {
				navigate: '/kiosk/spiele'
			});
		}
		if (room.phase !== 'lobby') {
			return reply('Es läuft schon ein Spiel. Sag „Spieleabend beenden“ oder spielt erst fertig.');
		}
		const problem = startPartyGame(room, kind, 5, 'alle');
		return reply(problem ?? `${GAMES[kind].title} – los geht’s!`, { navigate: '/kiosk/spiele' });
	}
	switch (def.id) {
		case 'shopping.check':
		case 'shopping.remove': {
			const found = await findItem(ctx, text ?? '', def.id === 'shopping.check');
			if (!found) return reply(`„${text}“ finde ich auf keiner Einkaufsliste.`);
			if (def.id === 'shopping.check') {
				await setChecked(family.id, found.id, true);
				await record(actor, 'shopping.check', `Abgehakt: ${found.name}`, null);
				return reply(`Abgehakt: ${found.name}.`);
			}
			await deleteItem(family.id, found.id);
			await record(actor, 'shopping.delete', `Von der Liste genommen: ${found.name}`, null);
			return reply(`${found.name} ist von der Liste.`);
		}
		case 'shopping.clear': {
			let n = 0;
			for (const list of ctx.lists) n += await clearChecked(family.id, list.id);
			if (!n) return reply('Es ist nichts abgehakt.');
			await record(actor, 'shopping.clear', `${n} abgehakte Artikel entfernt`, null);
			return reply(
				n === 1 ? 'Ein abgehakter Artikel ist weg.' : `${n} abgehakte Artikel sind weg.`
			);
		}

		case 'event.delete':
		case 'event.move': {
			const from = def.id === 'event.delete' && day ? day : today;
			const span = def.id === 'event.delete' && day ? 1 : 30;
			const spoken = tokenize(text ?? '');
			const hit = (await eventsForDays(family, from, span, ctx.viewer))
				.map((e) => ({ e, score: titleScore(e.title, spoken) }))
				.filter((x) => x.score > 0)
				.sort((a, b) => b.score - a.score || a.e.startAt.getTime() - b.e.startAt.getTime())[0]?.e;
			if (!hit) return reply(`Ich finde keinen Termin „${text}“ in den nächsten Wochen.`);
			if (def.id === 'event.delete') {
				const { trash } = await deleteEvent(family.id, hit.id, ctx.viewer, {
					memberId: parent?.id ?? null,
					source: 'voice'
				});
				const undoId = await record(parent, 'event.delete', `Termin gelöscht: ${hit.title}`, {
					type: 'event.restore',
					trashId: trash.id
				});
				return reply(`„${hit.title}“ ist gelöscht. Sag „zurück“, wenn das falsch war.`, { undoId });
			}
			return moveEvent(ctx, hit.id, day!, str(p.time), tools);
		}

		case 'event.where': {
			if (!family.mapsEnabled) {
				const next = (await eventsForDays(family, today, 14, ctx.viewer)).find(
					(e) => e.location && e.endAt.getTime() > Date.now()
				);
				if (!next) return reply('In den nächsten zwei Wochen hat kein Termin einen Ort.');
				return reply(`„${next.title}“ ist hier: ${next.location}.`);
			}
			const stops = await upcomingStops(family, ctx.viewer, 14);
			const spoken = tokenize(text ?? '');
			const hit = text
				? stops
						.map((s) => ({ s, score: titleScore(s.title, spoken) }))
						.filter((x) => x.score > 0)
						.sort((a, b) => b.score - a.score)[0]?.s
				: stops[0];
			if (!hit) {
				return reply(
					text
						? `Ich finde keinen Termin „${text}“ mit Ort in den nächsten zwei Wochen.`
						: 'In den nächsten zwei Wochen hat kein Termin einen Ort.'
				);
			}
			const far =
				hit.place?.km != null ? ` – ${distanceSpoken(hit.place.km)} Luftlinie von zu Hause` : '';
			const unsure = hit.place?.far
				? ' Gefunden habe ich den Ort aber weit weg – schaut lieber nach, ob er stimmt.'
				: '';
			return reply(
				`„${hit.title}“ ${hit.when.replace(/ (\d{1,2}:\d{2})$/, ' um $1 Uhr')}: ${hit.location}${far}.${unsure}`,
				{
					navigateTo: '/kiosk/karte'
				}
			);
		}

		case 'deadline.add': {
			await createDeadline(family.id, {
				title: text!.slice(0, 80),
				icon: DEADLINE_ICONS[0],
				due: day!,
				memberId: member?.id ?? null,
				note: null,
				leadDays: [14, 3],
				repeatMonths: null
			});
			await record(parent, 'deadline.add', `Frist: ${text} bis ${day}`, null);
			return reply(
				`Frist eingetragen: ${text}, ${dayLabel(day!, today)}. Ich erinnere zwei Wochen und drei Tage vorher.`
			);
		}

		case 'countdown.add': {
			const input = parseCountdownForm(
				form({ title: text!.slice(0, 40), icon: COUNTDOWN_ICONS[1], date: day, kind: 'once' })
			);
			await createCountdown(family.id, input);
			await record(actor, 'countdown.add', `Countdown: ${text}`, null);
			return reply(`Countdown „${text}“ läuft – ${dayLabel(day!, today)}.`);
		}

		case 'morning.start': {
			const kids = member ? [member.id] : null;
			const { started, leaveAt } = await startMorning(family, kids, str(p.time) ?? null);
			if (!started.length) {
				return reply(
					member
						? `${member.displayName} hat keine Morgenroutine. Die richtest du in der App unter Morgen ein.`
						: 'Es ist noch keine Morgenroutine eingestellt. Das geht in der App unter Morgen.'
				);
			}
			const who = joinNames(
				started.map((id) => ctx.members.find((m) => m.id === id)?.displayName ?? '')
			);
			await record(
				actor,
				'morning.start',
				`Morgenroutine gestartet: ${who}, los um ${leaveAt}`,
				null
			);
			return reply(`Okay, Morgenroutine für ${who}: los um ${leaveAt}. 🎒`, {
				navigate: '/kiosk?show=morning'
			});
		}
		case 'morning.note.add': {
			const note = cleanNoteText(text ?? '');
			if (!note || /^(mich|uns|alle)$/i.test(note)) return reply('Woran soll ich erinnern?');
			// „mich“: wer gerade spricht; „uns“/„alle“ oder niemand erkannt: für alle
			const self = /\bmich\b/i.test(text ?? '') ? (speaker?.id ?? null) : null;
			const who = member?.id ?? self;
			// „jeden Montag“, „werktags“: wiederkehrend statt einmal
			const weekdays =
				typeof p.weekdays === 'string' ? p.weekdays.split(',').map(Number).filter(Boolean) : [];
			const morning = weekdays.length
				? null
				: (day ?? (hourIn(new Date(), family.timezone) < 10 ? today : addDays(today, 1)));
			await addNote(
				family.id,
				{ memberId: who, text: note, icon: '📌', day: morning, weekdays },
				actor?.id ?? null
			);
			const name = who ? (ctx.members.find((m) => m.id === who)?.displayName ?? '') : '';
			await record(actor, 'morning.note', `Morgen-Erinnerung: ${note}`, null);
			const when = morning
				? morning === today
					? 'heute'
					: `${dayLabel(morning, today)} früh`
				: `${weekdaysWords(weekdays)} früh`;
			const phone = family.notePushAt
				? ` Um ${family.notePushAt.replace(/^0/, '')} Uhr kommt sie aufs Handy.`
				: '';
			return reply(
				`Okay – ${when} steht am Tablet groß: „${note}“${name ? ` für ${name}` : ''}.${phone}`
			);
		}
		case 'morning.note.list': {
			const notes = await notesOfDay(family.id, today);
			const names = new Map(ctx.members.map((m) => [m.id, m.displayName]));
			return reply(notesSpoken(notes, names) ?? 'Für heute ist keine Erinnerung offen.');
		}
		case 'morning.note.done': {
			const open = (await notesOfDay(family.id, today)).filter((n) => !n.done);
			if (!open.length) return reply('Für heute ist keine Erinnerung offen.');
			const spoken = tokenize(text ?? '');
			const hit = text
				? open
						.map((n) => ({ n, score: titleScore(n.text, spoken) }))
						.filter((x) => x.score > 0)
						.sort((a, b) => b.score - a.score)[0]?.n
				: open.length === 1
					? open[0]
					: null;
			if (!hit) {
				return reply(`Welche? Offen sind: ${open.map((n) => n.text).join(', ')}.`);
			}
			await setNoteDone(family.id, hit.id, today, true);
			await record(actor, 'morning.note.done', `Erinnerung erledigt: ${hit.text}`, null);
			return reply(`Abgehakt: ${hit.text}.`);
		}
		case 'party.start': {
			const room = ctx.deviceId ? roomOfDevice(ctx.deviceId) : null;
			return reply(
				room
					? `Der Spieleabend läuft schon – Code ${room.code.split('').join(' ')}.`
					: 'Spieleabend! Scannt den QR-Code mit dem Handy, dann seid ihr dabei.',
				{ navigate: '/kiosk/spiele' }
			);
		}
		case 'party.next': {
			const room = ctx.deviceId ? roomOfDevice(ctx.deviceId) : null;
			if (!room || room.phase === 'lobby') {
				return reply('Gerade läuft kein Spiel. Sag „Spieleabend starten“.');
			}
			const before = room.phase;
			advancePartyRoom(room);
			return reply(
				before === 'question'
					? 'Auflösung!'
					: room.phase === 'podium'
						? 'Siegerehrung!'
						: 'Weiter geht’s!',
				{ navigate: '/kiosk/spiele' }
			);
		}
		case 'party.score': {
			const room = ctx.deviceId ? roomOfDevice(ctx.deviceId) : null;
			if (!room || !room.players.length) return reply('Gerade spielt niemand mit.');
			return reply(partyStandings(room.players));
		}
		case 'party.end': {
			const room = ctx.deviceId ? roomOfDevice(ctx.deviceId) : null;
			if (!room) return reply('Es läuft gerade kein Spieleabend.');
			const standings = room.players.length ? ` ${partyStandings(room.players)}` : '';
			closeRoom(room.code);
			return reply(`Der Spieleabend ist beendet.${standings} Danke fürs Mitspielen!`, {
				navigate: '/kiosk'
			});
		}
		case 'morning.stop': {
			const stopped = await stopMorning(family, member ? [member.id] : null);
			if (!stopped.length) return reply('Es läuft gerade keine von Hand gestartete Morgenroutine.');
			await record(actor, 'morning.stop', 'Morgenroutine beendet', null);
			return reply('Okay, die Morgenroutine ist beendet.', { navigate: '/kiosk' });
		}
		case 'evening.start': {
			const kids = member ? [member.id] : null;
			const { started, running, planned } = await startEveningEarly(family, kids);
			const names = (ids: string[]) =>
				joinNames(ids.map((id) => ctx.members.find((m) => m.id === id)?.displayName ?? ''));
			if (!planned.length) {
				return reply(
					member
						? `${member.displayName} hat heute keine Abendroutine.`
						: 'Heute ist keine Abendroutine eingestellt.'
				);
			}
			if (!started.length) {
				return running.length
					? reply(`Die Abendroutine läuft schon für ${names(running)}.`, { navigate: '/kiosk' })
					: reply('Für heute ist die Abendroutine schon vorbei.');
			}
			await record(actor, 'evening.start', `Abendroutine früher: ${names(started)}`, null);
			return reply(`Okay, die Abendroutine für ${names(started)} geht jetzt los. 🌙`, {
				navigate: '/kiosk'
			});
		}

		case 'quiet.start': {
			const adult = [member, speaker, ctx.activeMember, parent].find(
				(m): m is Member => !!m && m.role !== 'child'
			);
			if (!adult) return reply('Den Leise-Modus schalten Mama oder Papa ein.');
			const until = quietEnd(new Date(), family.timezone, {
				time: str(p.time),
				amount: num(p.number)
			});
			if (!until) {
				return reply('Bis wann genau? Sag zum Beispiel „bis 10 Uhr“ oder „für eine Stunde“.');
			}
			const who = member && member.role !== 'child' ? member : adult;
			await startQuiet(family.id, who.id, until);
			const at = localTime(until, family.timezone);
			await record(who, 'quiet.start', `Leise-Modus bis ${at}`, null);
			return reply(
				`Okay, ich bin leise bis ${at}. Wer etwas braucht, tippt auf die Karte am Tablet.`,
				{ quiet: true }
			);
		}
		case 'quiet.stop': {
			await stopQuiet(family.id);
			await record(actor ?? ctx.activeMember, 'quiet.stop', 'Leise-Modus beendet', null);
			return reply('Okay, ich spreche wieder laut.');
		}
		case 'call.parent': {
			const target = member && member.role !== 'child' ? member : null;
			// „Mama, kannst du kommen?“ – der Name vorne ist die Gerufene, nicht wer spricht
			const from = [speaker, ctx.activeMember].find((m) => !!m && m.id !== target?.id) ?? null;
			const sent = await callParent(family, 'voice', from, target);
			const name = target?.displayName ?? 'Mama und Papa';
			if (sent === null) return reply(`${name} weiß schon Bescheid und kommt gleich.`);
			if (!sent) {
				return reply(`${name} haben kein Handy mit Benachrichtigungen. Geh bitte kurz hin.`);
			}
			return reply(`Ich sage ${name} leise Bescheid. 🌙`, { quiet: true });
		}

		case 'device.stay': {
			const [d] = ctx.deviceId
				? await db
						.select({ lastDay: devices.lastDay, name: devices.name })
						.from(devices)
						.where(eq(devices.id, ctx.deviceId))
				: [];
			if (!d?.lastDay)
				return reply(`${d?.name ?? 'Dieses Gerät'} ist dauerhaft gekoppelt – ohne Ablaufdatum.`);
			return reply(
				`${d.name} ist auf Zeit gekoppelt, letzter Tag: ${untilLabel(d.lastDay, ctx.today)}. Danach löscht FamHub die Kopplung von selbst.`
			);
		}
		case 'device.help': {
			return reply(
				'Mit den Pfeiltasten der Fernbedienung wählen, OK öffnet, Zurück geht zurück. Die Farbtasten öffnen Start, Termine, Aufgaben und Einkauf. Oder mit dem Handy: in der App unter Mehr die Fernbedienung öffnen.'
			);
		}
		case 'candles.on': {
			await setCandles(family.id, true);
			return reply(
				'Okay, ich passe auf. Sehe ich zehn Minuten niemanden, frage ich nach den Kerzen.'
			);
		}
		case 'candles.off': {
			await setCandles(family.id, false);
			return reply('Danke! Kerzen-Wächter ist aus.');
		}
		case 'board.post': {
			const author = speaker ?? ctx.activeMember;
			if (!author) return reply('Von wem ist die Nachricht? Sag bitte deinen Namen dazu.');
			await createPost({
				familyId: family.id,
				authorMemberId: author.id,
				text: text!.slice(0, 280),
				color: 'yellow',
				expiresAt: new Date(Date.now() + 7 * 86_400_000)
			});
			await record(author, 'board.post', `Pinnwand: ${text}`, null);
			return reply('Hängt an der Pinnwand.');
		}
		case 'board.read': {
			const posts = (await listPosts(family.id, 5, new Date(), ctx.viewer)).filter((x) => x.text);
			if (!posts.length) return reply('An der Pinnwand hängt gerade nichts.');
			return reply(posts.map((x) => `${x.author?.displayName ?? 'Jemand'}: ${x.text}`).join(' '));
		}

		case 'wish.add': {
			const by = speaker ?? ctx.activeMember;
			if (!by) return reply('Wer wünscht sich das? Sag bitte deinen Namen dazu.');
			await addWish(
				family.id,
				by,
				form({ title: text!.slice(0, 80), memberId: (member ?? by).id })
			);
			await record(by, 'wish.add', `Wunsch: ${text}`, null);
			return reply(
				`Steht auf dem Wunschzettel${member && member.id !== by.id ? ` von ${member.displayName}` : ''}: ${text}.`
			);
		}
		case 'wish.read': {
			const who = member ?? speaker ?? ctx.activeMember;
			if (!who) return reply('Wessen Wunschzettel? Sag bitte den Namen.');
			const list = (await listWishes(family.id)).filter((w) => w.memberId === who.id);
			if (!list.length) return reply(`${who.displayName} hat gerade keine Wünsche eingetragen.`);
			return reply(
				`${who.displayName} wünscht sich: ${list
					.slice(0, 8)
					.map((w) => w.title)
					.join(', ')}.`
			);
		}

		case 'poll.query': {
			const open = (await listPolls(family.id)).filter((x) => !x.closedAt);
			if (!open.length) return reply('Gerade läuft keine Abstimmung.');
			return reply(
				`Offene Abstimmung${open.length > 1 ? 'en' : ''}: ${open.map((x) => x.question).join(', ')}.`
			);
		}
		case 'outing.add': {
			await addOuting(family.id, speaker ?? ctx.activeMember, form({ title: text!.slice(0, 80) }));
			await record(actor, 'outing.add', `Ausflugsidee: ${text}`, null);
			return reply(`Ausflugsidee gemerkt: ${text}.`);
		}

		case 'chore.add': {
			// Passt es zu einer Vorlage („Bad und Flur aufräumen“)? Dann deren Bild und Punkte
			const { templates, lists } = await loadTemplates(family.id);
			const hit = matchTemplate(text!, templates, lists);
			const titles = hit ? hit.titles : [text!.slice(0, 60)];
			const points = num(p.number) ?? hit?.template.points ?? 1;
			const rhythm = typeof p.rhythm === 'string' ? p.rhythm : null;
			const urgent = p.urgent === 1;
			for (const title of titles) {
				const input = parseChoreForm(
					form({
						title,
						icon: hit?.template.icon ?? '⭐',
						points: String(Math.max(0, Math.min(1000, points))),
						...(rhythm ? rhythmFields(rhythm) : { recurrence: 'once' }),
						anchor: day ?? today,
						assignment: member ? 'each' : 'anyone',
						assigneeIds: member ? [member.id] : undefined,
						...(urgent ? { urgent: 'on' } : {})
					}),
					ctx.members.map((m) => m.id)
				);
				await createChore(family.id, input, today);
			}
			const named = titles.join(', ');
			await record(parent, 'chore.add', `Aufgabe: ${named}`, null);
			return reply(
				`${titles.length > 1 ? `${titles.length} neue ${urgent ? 'dringende ' : ''}Aufgaben` : `Neue ${urgent ? 'dringende ' : ''}Aufgabe`}: ${named}${member ? ` für ${member.displayName}` : ' für alle'}${rhythm ? `, ${rhythmWords(rhythm)}` : day ? `, ${dayLabel(day, today)}` : ''}.`
			);
		}
		case 'chore.count': {
			const spoken = tokenize(text ?? '');
			const chore = (await choreBoard(family.id, today))
				.map((c) => ({ c, score: titleScore(c.title, spoken) }))
				.filter((x) => x.score > 0)
				.sort((a, b) => b.score - a.score)[0]?.c;
			if (!chore) return reply(`„${text}“ finde ich heute nicht bei den Aufgaben.`);
			const done = chore.slots.flatMap((sl) => (sl.done ? [sl.done] : []));
			if (!done.length) return reply(`„${chore.title}“ ist heute noch nicht erledigt.`);
			const names = [
				...new Set(
					done.map((d) => ctx.members.find((m) => m.id === d.memberId)?.displayName ?? 'jemand')
				)
			];
			return reply(
				`„${chore.title}“ heute ${done.length === 1 ? 'einmal' : `${done.length} Mal`} – von ${names.join(' und ')}.`
			);
		}
		case 'chore.option.add': {
			const { lists } = await loadTemplates(family.id);
			if (!lists.length) return reply('Es gibt noch keine Auswahlliste – leg eine in der App an.');
			// Liste im Satz genannt („… zu den Dingen“, „Räume“)? Sonst die Räume
			const words = tokenize(text ?? '');
			const base = (w: string) =>
				w
					.replace(/ae/g, 'a')
					.replace(/oe/g, 'o')
					.replace(/ue/g, 'u')
					.replace(/(en|e|n|s)$/, '');
			const isList = (w: string, name: string) => base(w) === base(tokenize(name)[0]?.norm ?? '');
			const named = lists.find((l) => words.some((w) => isList(w.norm, l.name)));
			const list = named ?? listFor('Raum', lists) ?? lists[0];
			const skip = new Set([
				'fuege',
				'fueg',
				'hinzu',
				'zur',
				'zu',
				'zum',
				'den',
				'der',
				'die',
				'liste',
				'bitte'
			]);
			const item = words
				.filter((w) => !skip.has(w.norm) && !(named && isList(w.norm, named.name)))
				.map((w) => w.raw)
				.join(' ');
			if (!item) return reply(`Was soll in die Liste „${list.name}“?`);
			const r = await addItems(
				family.id,
				list.id,
				item[0].toLocaleUpperCase('de-DE') + item.slice(1)
			);
			await record(parent, 'chore.option.add', `${r.list}: ${r.added.join(', ')}`, null);
			return reply(`${r.added.join(', ')} steht jetzt in der Liste „${r.list}“.`);
		}
		case 'chore.templates': {
			const { templates, lists } = await loadTemplates(family.id);
			const slotted = templates.filter((t) => placeholders(t.title).length);
			if (!slotted.length) return reply('Es gibt noch keine Vorlagen mit Auswahl.');
			const spoken = slotted.map((t) => t.title.replace(/[{}]/g, '')).join(', ');
			const choices = lists
				.filter((l) => l.items.length)
				.map(
					(l) =>
						`${l.name}: ${l.items.slice(0, 6).join(', ')}${l.items.length > 6 ? ' und mehr' : ''}`
				)
				.join('. ');
			return reply(`Vorlagen mit Auswahl: ${spoken}. ${choices}.`);
		}
		case 'points.give': {
			const delta = Math.trunc(num(p.number) ?? 0);
			if (!member || !delta) return reply('Wie viele Punkte für wen?');
			await adjustPoints(family.id, member.id, delta, text ?? 'per Sprache', parent!);
			await record(
				parent,
				'points.adjust',
				`${delta > 0 ? '+' : ''}${delta} Punkte für ${member.displayName}`,
				null
			);
			return reply(
				delta > 0
					? `${member.displayName} bekommt ${delta} ${delta === 1 ? 'Punkt' : 'Punkte'}.`
					: `${member.displayName} hat ${-delta} ${delta === -1 ? 'Punkt' : 'Punkte'} weniger.`
			);
		}
		case 'chore.pool': {
			const pool = (await choreBoard(family.id, today)).filter((c) => c.pool);
			const free = pool.filter((c) => c.slots.some((sl) => !sl.done && !sl.claimed));
			if (!pool.length) return reply('Im Aufgaben-Pool liegt gerade nichts.');
			if (!free.length)
				return reply('Der Pool ist leer – alles ist genommen oder erledigt. Danke!');
			const names = free.slice(0, 6).map((c) => {
				const open = c.slots.filter((sl) => !sl.done && !sl.claimed).length;
				return open > 1 ? `${c.title} (noch ${open} Mal)` : c.title;
			});
			return reply(
				`Im Pool: ${names.join(', ')}. Sag zum Beispiel „Ich übernehme ${free[0].title}“.`,
				{ navigateTo: '/kiosk/chores' }
			);
		}
		case 'chore.claim':
		case 'chore.release': {
			const who = member ?? speaker ?? ctx.activeMember;
			if (!who) return reply('Wer bist du? Sag bitte deinen Namen dazu.');
			// Kinder nehmen nur für sich selbst; ohne erkannten Sprecher gilt der genannte Name
			if (speaker && speaker.role === 'child' && who.id !== speaker.id) {
				return reply('Nehmen und abgeben kann jeder nur für sich selbst.');
			}
			const spoken = tokenize(text ?? '');
			const chore = (await choreBoard(family.id, today))
				.filter((c) => c.pool)
				.map((c) => ({ c, score: titleScore(c.title, spoken) }))
				.filter((x) => x.score > 0)
				.sort((a, b) => b.score - a.score)[0]?.c;
			if (!chore) return reply(`„${text}“ finde ich nicht im Aufgaben-Pool.`);
			if (def.id === 'chore.claim') {
				await claimChore({
					familyId: family.id,
					choreId: chore.id,
					actor: actor ?? who,
					forMemberId: who.id,
					date: today
				});
				await record(who, 'chore.claim', `Genommen: ${chore.title}`, null);
				return reply(`Super, ${who.displayName}! „${chore.title}“ ist für dich reserviert.`);
			}
			await releaseChore({
				familyId: family.id,
				choreId: chore.id,
				actor: actor ?? who,
				forMemberId: who.id,
				date: today
			});
			await record(who, 'chore.release', `Zurück in den Pool: ${chore.title}`, null);
			return reply(`Okay, „${chore.title}“ ist wieder für alle frei.`);
		}
		case 'reward.list': {
			const who = member ?? speaker;
			const list = (await listRewards(family.id)).filter(
				(r) => !who || !r.memberIds?.length || r.memberIds.includes(who.id)
			);
			if (!list.length) return reply('Es sind noch keine Belohnungen eingetragen.');
			return reply(
				list
					.slice(0, 8)
					.map((r) => `${r.title} für ${r.cost} Punkte`)
					.join(', ') + '.'
			);
		}
		case 'reward.redeem': {
			const who = member ?? speaker ?? ctx.activeMember;
			if (!who) return reply('Wer möchte die Belohnung? Sag bitte deinen Namen dazu.');
			if (who.id !== speaker?.id && !parent) return reply('Belohnungen löst jeder für sich ein.');
			const spoken = tokenize(text ?? '');
			const reward = (await listRewards(family.id))
				.map((r) => ({ r, score: titleScore(r.title, spoken) }))
				.filter((x) => x.score > 0)
				.sort((a, b) => b.score - a.score)[0]?.r;
			if (!reward) return reply(`Eine Belohnung „${text}“ finde ich nicht.`);
			await redeemReward(family.id, reward.id, who);
			await record(who, 'reward.redeem', `Belohnung: ${reward.title}`, null);
			return reply(`${who.displayName} löst „${reward.title}“ ein.`);
		}

		case 'meal.set': {
			const lunch = /mittag/i.test(text ?? '');
			const title = (text ?? '')
				.replace(/\b(zum|zu|als|fürs?|am)?\s*mittag(essen)?\b/gi, '')
				.replace(/\b(zum|als|fürs?)?\s*abend(essen|brot)?\b/gi, '')
				.trim();
			if (!title) return reply('Was gibt es?');
			const date = day ?? today;
			await setMeal(family.id, { date, slot: lunch ? 'lunch' : 'dinner', title, icon: null });
			await record(actor, 'meal.set', `Essen ${date}: ${title}`, null);
			return reply(
				`${dayLabel(date, today)} gibt es ${title}${lunch ? ' zum Mittag' : ''}.`.replace(
					/^./,
					(c) => c.toUpperCase()
				)
			);
		}
		case 'meal.clear': {
			const date = day ?? today;
			await clearMeal(family.id, date, 'lunch');
			await clearMeal(family.id, date, 'dinner');
			await record(actor, 'meal.clear', `Essen ${date} gestrichen`, null);
			return reply(`Das Essen ${dayLabel(date, today)} ist gestrichen.`);
		}

		case 'homework.add':
		case 'exam.add': {
			const by = parent ?? speaker ?? ctx.activeMember;
			if (!by) return reply('Für wen? Sag bitte den Namen dazu.');
			const exam = def.id === 'exam.add';
			await saveSchoolWork(
				family,
				by,
				form({
					kind: exam ? 'exam' : 'homework',
					subject: exam ? text!.slice(0, 40) : undefined,
					title: exam ? undefined : text!.slice(0, 120),
					dueOn: day,
					memberId: (member ?? by).id
				})
			);
			await record(
				by,
				exam ? 'exam.add' : 'homework.add',
				`${exam ? 'Klassenarbeit' : 'Hausaufgabe'}: ${text}`,
				null
			);
			return reply(
				exam
					? `Klassenarbeit ${text} ${dayLabel(day!, today)} ist eingetragen – mit Lernplan.`
					: `Hausaufgabe eingetragen: ${text}, bis ${dayLabel(day!, today)}.`
			);
		}
		case 'schoolchange.query': {
			const list = await listOptions(family.id, member?.id);
			if (!list.length) return reply('Es sind noch keine Schulen zur Auswahl eingetragen.');
			return reply(`Zur Auswahl: ${list.map((o) => o.name).join(', ')}.`);
		}
		case 'parcel.query': {
			const open = (await listParcels(family.id, ctx.viewer)).filter(
				(x) => x.status !== 'delivered'
			);
			if (!open.length) return reply('Es ist kein Paket unterwegs.');
			const out = open.filter((x) => x.status === 'out').length;
			return reply(
				`${open.length === 1 ? 'Ein Paket ist' : `${open.length} Pakete sind`} unterwegs${out ? `, ${out} davon heute in der Zustellung` : ''}.`
			);
		}

		case 'contracts.query':
			return reply(contractsAnswer(await listContracts(family.id), today));

		case 'contract.cancel': {
			const list = (await listContracts(family.id)).filter((c) => !c.cancelledAt);
			const spoken = tokenize(text ?? '');
			const hit = list
				.map((c) => ({ c, score: titleScore(c.name, spoken) }))
				.filter((x) => x.score > 0)
				.sort((a, b) => b.score - a.score)[0]?.c;
			if (!hit) return reply(`Einen laufenden Vertrag „${text}“ finde ich nicht.`);
			await cancelContract(family.id, hit.id);
			await record(actor, 'contract', `${hit.name} gekündigt`, null);
			return reply(`Notiert: ${hit.name} ist gekündigt. Die Kündigungsfrist ist erledigt.`);
		}

		case 'contracts.research': {
			try {
				await startResearch(family);
			} catch (e) {
				if (e instanceof FormError) return reply(e.message);
				throw e;
			}
			return reply(
				'Mach ich – die KI sucht die aktuellen Preise. In ein, zwei Minuten steht es bei den Verträgen.'
			);
		}

		case 'acquisition.query': {
			const list = (await listAcquisitions(family.id)).filter((a) => a.status === 'planning');
			const spoken = tokenize(text ?? '');
			const hit = list
				.map((a) => ({
					a,
					score: Math.max(
						titleScore(a.name, spoken),
						...a.parts.map((p) => titleScore(p.name, spoken))
					)
				}))
				.filter((x) => x.score > 0)
				.sort((x, y) => y.score - x.score)[0]?.a;
			return reply(hit ? acquisitionAnswer(hit) : acquisitionsOverview(list));
		}

		case 'acquisition.add': {
			const name = (text ?? '').trim().slice(0, 60);
			if (!name) return reply('Was wollt ihr anschaffen?');
			const clean = name.charAt(0).toLocaleUpperCase('de-DE') + name.slice(1);
			await createAcquisition(family.id, clean, null);
			await record(actor, 'acquisition', `Anschaffung ${clean} angelegt`, null);
			return reply(
				`Notiert: ${clean} steht bei den Anschaffungen. Modelle und Links tragt ihr in der App ein.`
			);
		}

		case 'acquisition.check': {
			const list = (await listAcquisitions(family.id)).filter((a) => a.status === 'planning');
			if (!list.length) return reply('Es ist gerade keine Anschaffung geplant.');
			await checkPrices(family);
			const fresh = (await listAcquisitions(family.id)).filter((a) => a.status === 'planning');
			return reply(`Preise geprüft. ${acquisitionsOverview(fresh)}`);
		}

		case 'tax.query': {
			const year = taxYear(today);
			const o = await taxOverview(family, year);
			return reply(taxAnswer(year, o.missing, o.docs.length, taxDeadline(year), today));
		}

		case 'sitter.hours': {
			const now = new Date();
			const month = today.slice(0, 7);
			const shifts = (await shiftsIn(family, month)).map((x) => ({
				...x,
				endAt: x.endAt > now ? now : x.endAt
			}));
			const name = new Date(`${month}-15T12:00:00Z`).toLocaleString('de-DE', { month: 'long' });
			return reply(sitterAnswer(totalsByName(shifts), name));
		}

		case 'load.query': {
			const { summary } = await parentLoads(family, ctx.members, today);
			return reply(loadAnswer(summary));
		}

		case 'occasions.query':
			return reply(occasionsAnswer(await listOccasions(family.id, today), today));

		case 'babysitter.start': {
			const until = str(p.time);
			if (!until) return reply('Bis wann? Zum Beispiel „bis 23 Uhr“.');
			const end = await startBabysitter(family, until);
			const at = localTime(end, family.timezone);
			await record(actor, 'babysitter.start', `Babysitter-Modus bis ${at}`, null);
			return reply(
				`Babysitter-Modus ist an bis ${at} Uhr. Das Tablet zeigt Notfallnummern und die Infos zu den Kindern. Viel Spaß!`,
				{ navigate: '/kiosk/health' }
			);
		}

		case 'babysitter.stop':
			if (!family.babysitterUntil) return reply('Der Babysitter-Modus ist gar nicht an.');
			await stopBabysitter(family.id);
			await record(actor, 'babysitter.stop', 'Babysitter-Modus beendet', null);
			return reply('Willkommen zurück! Der Babysitter-Modus ist aus.');

		case 'board.photo':
			if (!ctx.activeMember) {
				return reply('Wer schreibt? Tippe unten auf dein Bild, dann mache ich die Kamera an.');
			}
			return reply('Kamera an – lächeln! Danach kannst du noch etwas dazuschreiben.', {
				navigateTo: '/kiosk?notiz=foto'
			});

		case 'tax.photo':
			return reply('Halt den Beleg vor die Kamera und tipp auf „Beleg fotografieren“.', {
				navigateTo: '/kiosk/steuer'
			});

		case 'routines.list': {
			const on = (await listRoutines(family.id)).filter((r) => r.enabled);
			if (!on.length)
				return reply(
					'Noch keine eigenen Routinen. Eltern bauen sie in der App unter „Eigene Routinen“.'
				);
			return reply(
				`Ihr habt ${on.length === 1 ? 'eine Routine' : `${on.length} Routinen`}: ${on
					.map((r) => `„${r.phrases[0] ?? r.name}“`)
					.join(', ')}.`
			);
		}

		case 'milestone.add': {
			if (!actor) return reply('Wer bist du? Sag kurz deinen Namen.');
			if (!member) return reply('Für wen?');
			await addMilestone(
				family.id,
				{ id: actor.id, role: actor.role },
				form({ memberId: member.id, title: text }),
				today
			);
			await record(actor, 'milestone', `Meilenstein für ${member.displayName}: ${text}`, null);
			return reply(`Toll! Auf ${member.displayName}s Erfolge-Wand: ${text}.`);
		}

		case 'feast.plan': {
			const next = (await listParties(family.id))
				.filter((x) => x.day >= today)
				.sort((a, b) => a.day.localeCompare(b.day))[0];
			if (!next)
				return reply('Gerade ist kein Fest geplant. Feste legst du in der App unter „Feste“ an.');
			const { steps } = cookPlan(await listCourses(next.id));
			const [h, m] = localTime(new Date(), family.timezone).split(':').map(Number);
			return reply(cookPlanAnswer(next.title, next.day, today, steps, h * 60 + m));
		}

		case 'commands.help': {
			const list = text ? commandsFor(text) : [];
			if (list.length) {
				return reply(
					`Zum Beispiel: ${list
						.slice(0, 4)
						.map((c) => `„${c.example}“`)
						.join(', ')}.`
				);
			}
			return reply(
				'Du kannst fast alles sagen: „Hak die Milch ab“, „Verschieb den Zahnarzt auf Freitag“, „Neue Frist: Reisepass bis 15. März“, „Gib Ben 5 Punkte“. Alle Befehle stehen in der App unter Sprachbefehle.'
			);
		}
	}
	return reply('Das kann ich leider noch nicht.', { understood: false });
}

async function findItem(ctx: CommandCtx, text: string, open: boolean) {
	const spoken = tokenize(text);
	const all = (await Promise.all(ctx.lists.map((l) => listItems(ctx.family.id, l.id)))).flat();
	return (
		all
			.filter((i) => (open ? !i.checked : true))
			.map((i) => ({ i, score: titleScore(i.name, spoken) }))
			.filter((x) => x.score > 0)
			.sort((a, b) => b.score - a.score)[0]?.i ?? null
	);
}

async function moveEvent(
	ctx: CommandCtx,
	id: string,
	day: string,
	time: string | undefined,
	tools: CommandTools
) {
	const { family, today } = ctx;
	const found = await getEvent(family.id, id, ctx.viewer);
	if (!found) return tools.reply('Den Termin finde ich nicht mehr.');
	const e = found.event;
	if (e.recurring)
		return tools.reply(`„${e.title}“ wiederholt sich – den verschiebst du bitte in der App.`);
	const tz = family.timezone;
	let startAt: Date;
	let endAt: Date;
	let startDate: string | null = null;
	let endDate: string | null = null;
	if (e.allDay && e.startDate && e.endDate && !time) {
		const len = Math.round(
			(new Date(e.endDate).getTime() - new Date(e.startDate).getTime()) / 86_400_000
		);
		startDate = day;
		endDate = addDays(day, Math.max(1, len));
		startAt = startOfLocalDay(startDate, tz);
		endAt = startOfLocalDay(endDate, tz);
	} else {
		const duration = e.allDay ? 3_600_000 : e.endAt.getTime() - e.startAt.getTime();
		startAt = zonedToUtc(day, time ?? localTime(e.startAt, tz), tz);
		endAt = new Date(startAt.getTime() + duration);
	}
	await updateEvent(
		family,
		e.id,
		{
			calendarId: e.calendarId,
			title: e.title,
			location: e.location,
			description: e.description,
			allDay: !!startDate,
			startDate,
			endDate,
			startAt,
			endAt,
			memberIds: e.memberIds,
			hiddenFrom: e.hiddenFrom,
			privateTo: e.privateTo
		},
		ctx.viewer
	);
	await tools.record(tools.parent, 'event.move', `Termin verschoben: ${e.title} auf ${day}`, null);
	return tools.reply(
		`„${e.title}“ ist jetzt ${dayLabel(day, today)}${startDate ? '' : ` um ${localTime(startAt, tz)} Uhr`}.`
	);
}

/** Für Tests: Einstellungen einer Familie löschen */
export async function resetCommandSettings(familyId: string, commandId?: string) {
	await db
		.delete(voiceCommandSettings)
		.where(
			commandId
				? and(
						eq(voiceCommandSettings.familyId, familyId),
						eq(voiceCommandSettings.commandId, commandId)
					)
				: eq(voiceCommandSettings.familyId, familyId)
		);
}

/** „Lina“, „Lina und Ben“, „Lina, Ben und Tom“ */
function joinNames(list: string[]): string {
	const xs = list.filter(Boolean);
	return xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} und ${xs[xs.length - 1]}`;
}
