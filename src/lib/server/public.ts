import type { Family, Member, User } from './db/schema';

/** Nur unkritische Felder an den Browser geben – niemals Hashes. */
export function publicUser(user: User) {
	return {
		id: user.id,
		email: user.email,
		displayName: user.displayName,
		isServerAdmin: user.isServerAdmin
	};
}

export function publicMember(member: Member) {
	return {
		id: member.id,
		displayName: member.displayName,
		avatar: member.avatar,
		color: member.color,
		role: member.role,
		userId: member.userId,
		birthday: member.birthday,
		/** Startseite am Tablet (null: Vorlage nach Rolle und Alter) */
		startTopics: member.startTopics,
		hasPin: !!member.pinHash,
		/** „Ab 10“: Punkte und Sterne für diese Person ausblenden (P18) */
		hidePoints: member.hidePoints,
		/** Kann noch nicht lesen (P12): das Tablet liest vor */
		readAloud: member.readAloud,
		/** Barrierefreiheitsprofil (P14) */
		a11y: {
			textScale: member.textScale,
			slowSpeech: member.slowSpeech,
			loudSpeech: member.loudSpeech
		}
	};
}

export function publicFamily(family: Family) {
	return {
		id: family.id,
		name: family.name,
		timezone: family.timezone,
		locationName: family.locationName,
		latitude: family.latitude,
		longitude: family.longitude,
		voiceEnabled: family.voiceEnabled,
		voiceWakeWord: family.voiceWakeWord,
		whisperAtNight: family.whisperAtNight,
		state: family.state,
		schoolStartList: family.schoolStartList,
		weatherWarnings: family.weatherWarnings,
		clearingDuty: family.clearingDuty,
		/** Vorlauf der Morgenansicht (Minuten) – „Morgenroutine starten“ schlägt ihn vor */
		morningLeadMinutes: family.morningLeadMinutes
	};
}

export type PublicMember = ReturnType<typeof publicMember>;
