/**
 * Erklärtexte in der App (Klasse `hint`): standardmäßig aus, damit jede Seite knapp bleibt. Das „?“
 * oben schaltet sie für dieses Gerät ein (gemerkt im Browser, als `data-help` am <html>).
 */
const KEY = 'famhub-help';

class Help {
	on = $state(false);

	constructor() {
		if (typeof localStorage === 'undefined') return;
		this.on = localStorage.getItem(KEY) === '1';
		this.apply();
	}

	toggle() {
		this.on = !this.on;
		this.apply();
		try {
			localStorage.setItem(KEY, this.on ? '1' : '0');
		} catch {
			// privater Modus: nur für diese Sitzung
		}
	}

	private apply() {
		document.documentElement.toggleAttribute('data-help', this.on);
	}
}

export const help = new Help();
