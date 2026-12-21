import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import { addPhoto } from '#lib/server/photos.js';
import { RateLimiter } from '#lib/server/rate-limit.js';
import { FormError } from '#lib/server/validation.js';

const limiter = new RateLimiter(300, 60 * 60_000);

async function bytes(value: FormDataEntryValue | null) {
	return value instanceof Blob ? new Uint8Array(await value.arrayBuffer()) : null;
}

/** Ein verkleinertes Foto samt Vorschaubild (siehe photos-client.ts) */
export const POST: RequestHandler = async (event) => {
	const { family, member } = requireFamilyMember(event);
	if (!limiter.consume(member.id)) {
		return json(
			{ error: 'Zu viele Fotos auf einmal – bitte später weitermachen.' },
			{ status: 429 }
		);
	}
	const form = await event.request.formData().catch(() => null);
	const data = await bytes(form?.get('photo') ?? null);
	const thumb = await bytes(form?.get('thumb') ?? null);
	if (!form || !data || !thumb) return json({ error: 'Kein Foto empfangen.' }, { status: 400 });
	const taken = Number(form.get('takenAt'));
	try {
		await addPhoto({
			familyId: family.id,
			memberId: member.id,
			source: 'upload',
			data,
			thumb,
			width: Number(form.get('width')),
			height: Number(form.get('height')),
			takenAt: taken > 0 ? new Date(taken) : null
		});
	} catch (e) {
		if (e instanceof FormError) return json({ error: e.message }, { status: 400 });
		throw e;
	}
	return json({ ok: true });
};
