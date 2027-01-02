import { untrack } from 'svelte';
import { replaceState } from '$app/navigation';
import { page } from '$app/state';

/**
 * Einmal-Parameter wie ?neu=aufgabe aus der Adresse nehmen, ohne neu zu laden. `untrack`: sonst
 * hinge der aufrufende Effekt an `page.state`, und jedes replaceState löste ihn erneut aus.
 */
export function dropParam(name: string) {
	untrack(() => {
		const url = new URL(page.url.href);
		url.searchParams.delete(name);
		void replaceState(url, page.state);
	});
}
