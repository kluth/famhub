import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import {
	knownRetailers,
	offersForItems,
	saveOfferSettings,
	searchOffers
} from '#lib/server/offers/index.js';
import { RateLimiter } from '#lib/server/rate-limit.js';
import { shoppingActions } from '#lib/server/shopping-actions.js';
import { ensureLists, listLists, topCatalog } from '#lib/server/shopping.js';
import { todayFor } from '#lib/server/today.js';
import { formFail, raw } from '#lib/server/validation.js';
import { liveKey } from '#lib/live-topics.js';
import { offerFits, relevantOffers, type OfferLike } from '#lib/shopping/offers.js';
import { offerAliasesFor } from '#lib/server/shopping-aliases.js';

/** marktguru nicht überlasten: 20 freie Suchen je Familie in 5 Minuten */
const limiter = new RateLimiter(20, 5 * 60 * 1000);

export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('shopping'));
	const today = todayFor(family);
	const query = (event.url.searchParams.get('q') ?? '').trim().slice(0, 60);
	await ensureLists(family.id);
	const lists = (await listLists(family.id)).map((l) => ({ id: l.id, name: l.name, icon: l.icon }));
	const opts = { day: today, retailers: family.offersRetailers };
	const base = {
		today,
		query,
		lists,
		canManage: member.role === 'parent',
		zip: family.offersZip,
		selected: family.offersRetailers
	};
	if (!family.offersZip) {
		return { ...base, retailers: [], results: null, favourites: [], loading: false, error: null };
	}

	let results: OfferLike[] | null = null;
	let error: string | null = null;
	if (query.length >= 2) {
		if (!limiter.consume(family.id)) error = 'Zu viele Suchen. Bitte kurz warten.';
		else {
			const found = await searchOffers(family, query);
			results = relevantOffers(found.offers, opts).slice(0, 60);
			error = found.error;
		}
	}

	// Ohne Suche: Angebote zu dem, was die Familie oft kauft
	const top = (await topCatalog(family.id, 12)).map((c) => c.name);
	const aliases = await offerAliasesFor(family.id, top);
	const { byName, loading } = offersForItems(family, top, aliases);
	const favourites = top
		.map((name) => {
			const offers = relevantOffers(byName.get(name) ?? [], opts)
				.filter((o) => offerFits(name, aliases.get(name) ?? [], o))
				.slice(0, 4);
			return { name, offers };
		})
		.filter((f) => f.offers.length > 0);

	const seen = knownRetailers(family.offersZip);
	const retailers = [
		...seen,
		...family.offersRetailers
			.filter((k) => !seen.some((r) => r.key === k))
			.map((key) => ({ key, name: key }))
	];
	return { ...base, retailers, results, favourites, loading, error };
};

const shop = shoppingActions((event) => {
	const { family, member } = requireFamilyMember(event);
	return { familyId: family.id, memberId: member.id, canManage: member.role === 'parent' };
});

export const actions: Actions = {
	settings: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const zip = raw(form, 'zip');
			const retailers = form.getAll('retailer').filter((v): v is string => typeof v === 'string');
			await saveOfferSettings(family.id, zip, retailers);
			return { saved: zip.trim() ? 'Gespeichert.' : 'Angebote ausgeschaltet.' };
		} catch (e) {
			return formFail(e);
		}
	},
	takeOffer: shop.takeOffer
};
