import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { publicMember } from '#lib/server/public.js';
import { raw } from '#lib/server/validation.js';
import { deleteVoiceMessage, voiceForMember } from '#lib/server/together.js';
import { liveKey } from '#lib/live-topics.js';

export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('together'), liveKey('members'));
	const [people, messages] = await Promise.all([
		listFamilyMembers(family.id),
		voiceForMember(family.id, member)
	]);
	return {
		people: people.map(publicMember),
		messages: messages.map((m) => ({
			...m,
			listenedAt: m.listenedAt?.toISOString() ?? null,
			createdAt: m.createdAt.toISOString()
		}))
	};
};

export const actions: Actions = {
	delete: async (event) => {
		const { family } = requireFamilyMember(event);
		const form = await event.request.formData();
		await deleteVoiceMessage(family.id, raw(form, 'id'));
		return {};
	}
};
