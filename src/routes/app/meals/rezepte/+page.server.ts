import { eq } from 'drizzle-orm';
import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireParent } from '#lib/server/auth.js';
import { db } from '#lib/server/db/index.js';
import { families } from '#lib/server/db/schema.js';
import { encryptToken } from '#lib/server/google/crypto.js';
import { RateLimiter } from '#lib/server/rate-limit.js';
import { RecipeError, searchRecipes } from '#lib/server/recipes/index.js';
import { checkSpoonKey } from '#lib/server/recipes/spoonacular.js';
import { encodeWebId, getWebRecipe } from '#lib/server/recipes/web.js';
import { normalizeFeedUrl } from '#lib/server/safe-fetch.js';
import { FormError, formFail, raw } from '#lib/server/validation.js';
import { todayFor } from '#lib/server/today.js';
import { planTarget } from './plan.js';

/** Fremde Dienste nicht überlasten: 30 Suchen je Familie in 5 Minuten */
const limiter = new RateLimiter(30, 5 * 60 * 1000);

export const load: PageServerLoad = async (event) => {
	const { family } = requireParent(event);
	const query = (event.url.searchParams.get('q') ?? '').trim().slice(0, 80);
	const plan = planTarget(event.url.searchParams);
	const base = { query, plan, today: todayFor(family), hasSpoonKey: !!family.recipeSpoonKey };
	if (query.length < 2) return { ...base, results: null, errors: [] as string[] };
	if (!limiter.consume(family.id)) {
		return { ...base, results: [], errors: ['Zu viele Suchen. Bitte kurz warten.'] };
	}
	return { ...base, ...(await searchRecipes(family, query)) };
};

export const actions: Actions = {
	/** Rezept von einer Webseite (Adresse einfügen) */
	import: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		const input = raw(form, 'url').trim();
		let target: string;
		try {
			if (!input) throw new FormError('Bitte die Adresse eines Rezepts einfügen.', 'url');
			const url = normalizeFeedUrl(input).href;
			if (!limiter.consume(family.id)) throw new FormError('Zu viele Anfragen. Bitte kurz warten.');
			// Schon hier laden: Fehler („kein Rezept gefunden“) gleich auf dieser Seite zeigen
			await getWebRecipe(url);
			const plan = planTarget(event.url.searchParams);
			const params = plan ? `?date=${plan.date}&slot=${plan.slot}` : '';
			target = `/app/meals/rezepte/web/${encodeWebId(url)}${params}`;
		} catch (e) {
			if (e instanceof RecipeError)
				return formFail(new FormError(e.message, 'url'), { url: input });
			return formFail(e, { url: input });
		}
		redirect(303, target);
	},

	spoonKey: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const key = raw(form, 'spoonKey').trim();
			if (!/^[\x21-\x7e]{10,100}$/.test(key)) {
				throw new FormError('Der API-Schlüssel sieht nicht vollständig aus.', 'spoonKey');
			}
			try {
				await checkSpoonKey(key);
			} catch (e) {
				if (e instanceof RecipeError) throw new FormError(e.message, 'spoonKey');
				throw e;
			}
			await db
				.update(families)
				.set({ recipeSpoonKey: await encryptToken(key) })
				.where(eq(families.id, family.id));
			return {
				saved: 'Spoonacular-Schlüssel geprüft und gespeichert. Die Suche findet jetzt mehr.'
			};
		} catch (e) {
			return formFail(e);
		}
	},

	forgetSpoonKey: async (event) => {
		const { family } = requireParent(event);
		await db.update(families).set({ recipeSpoonKey: null }).where(eq(families.id, family.id));
		return { saved: 'Spoonacular-Schlüssel gelöscht.' };
	}
};
