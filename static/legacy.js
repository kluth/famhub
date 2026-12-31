/*
 * FamHub für ältere Browser (z. B. Fernseher ab etwa 2021).
 * Läuft vor dem eigentlichen Programm und ist bewusst in altem JavaScript (ES5) geschrieben.
 *  1. Ergänzt ein paar neuere Funktionen, die FamHub nutzt.
 *  2. Lädt in alten Browsern die vereinfachten Stylesheets (*.legacy.css).
 *  3. Zeigt einen Hinweis, wenn FamHub in diesem Browser gar nicht startet.
 * Zum Testen in einem modernen Browser: ?famhub-legacy=1 an die Adresse hängen.
 */
(function () {
	'use strict';
	var w = window;
	var d = document;

	function add(target, name, fn) {
		if (!target || name in target) return;
		try {
			Object.defineProperty(target, name, { value: fn, writable: true, configurable: true });
		} catch (e) {
			/* nicht ergänzbar */
		}
	}

	function at(i) {
		var n = Math.trunc(i) || 0;
		if (n < 0) n += this.length;
		return n < 0 || n >= this.length ? undefined : this[n];
	}
	add(Array.prototype, 'at', at);
	add(String.prototype, 'at', at);
	add(Object, 'hasOwn', function (o, k) {
		return Object.prototype.hasOwnProperty.call(o, k);
	});
	add(String.prototype, 'replaceAll', function (search, replacement) {
		if (search instanceof RegExp) return this.replace(search, replacement);
		var escaped = String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
		return this.replace(new RegExp(escaped, 'g'), replacement);
	});
	add(Array.prototype, 'toSorted', function (compare) {
		return Array.prototype.slice.call(this).sort(compare);
	});
	add(Array.prototype, 'toReversed', function () {
		return Array.prototype.slice.call(this).reverse();
	});
	add(Array.prototype, 'findLast', function (fn, self) {
		for (var i = this.length - 1; i >= 0; i--) if (fn.call(self, this[i], i, this)) return this[i];
		return undefined;
	});
	if (w.crypto && w.crypto.getRandomValues) {
		add(w.crypto, 'randomUUID', function () {
			var b = w.crypto.getRandomValues(new Uint8Array(16));
			b[6] = (b[6] & 15) | 64;
			b[8] = (b[8] & 63) | 128;
			var h = '';
			for (var i = 0; i < 16; i++) {
				h += (b[i] + 256).toString(16).slice(1);
				if (i === 3 || i === 5 || i === 7 || i === 9) h += '-';
			}
			return h;
		});
	}
	if (w.AbortSignal && w.AbortController) {
		add(w.AbortSignal, 'timeout', function (ms) {
			var c = new AbortController();
			setTimeout(function () {
				c.abort();
			}, ms);
			return c.signal;
		});
	}

	// Moderne Stylesheets brauchen color-mix() und :where() (Chrome 111, Safari 16.4)
	var force = /[?&]famhub-legacy=1/.test(location.search);
	try {
		if (force) sessionStorage.setItem('famhub-legacy', '1');
		force = force || sessionStorage.getItem('famhub-legacy') === '1';
	} catch (e) {
		/* kein Speicher */
	}
	var supports = w.CSS && typeof w.CSS.supports === 'function';
	var modern =
		supports &&
		w.CSS.supports('color', 'color-mix(in srgb, red, red)') &&
		w.CSS.supports('selector(:where(a))');
	var legacy = force || !modern;
	if (!legacy) return;
	d.documentElement.setAttribute('data-legacy', '');

	function swap(link) {
		if (!link || link.tagName !== 'LINK' || link.rel !== 'stylesheet') return;
		var href = link.getAttribute('href') || '';
		if (href.indexOf('_app/immutable/') < 0) return;
		if (!/\.css$/.test(href) || /\.legacy\.css$/.test(href)) return;
		link.setAttribute('href', href.replace(/\.css$/, '.legacy.css'));
	}
	function scan(node) {
		if (!node || node.nodeType !== 1) return;
		swap(node);
		if (node.querySelectorAll) {
			var links = node.querySelectorAll('link[rel="stylesheet"]');
			for (var i = 0; i < links.length; i++) swap(links[i]);
		}
	}
	scan(d.documentElement);
	if (w.MutationObserver) {
		new MutationObserver(function (records) {
			for (var i = 0; i < records.length; i++) {
				var added = records[i].addedNodes;
				for (var j = 0; j < added.length; j++) scan(added[j]);
			}
		}).observe(d.documentElement, { childList: true, subtree: true });
	}

	// Startet FamHub hier gar nicht, einen verständlichen Hinweis zeigen statt einer toten Seite
	var modules = 'noModule' in d.createElement('script');
	function hint() {
		if (d.documentElement.hasAttribute('data-hydrated') || d.getElementById('famhub-old')) return;
		var engine = /Chrome\/(\d+)/.exec(navigator.userAgent);
		var box = d.createElement('div');
		box.id = 'famhub-old';
		box.setAttribute('role', 'alertdialog');
		box.setAttribute('aria-labelledby', 'famhub-old-title');
		box.style.cssText =
			'position:fixed;top:0;right:0;bottom:0;left:0;z-index:2147483647;background:#121312;' +
			'color:#e8e7e0;font:24px/1.4 sans-serif;padding:48px;overflow:auto';
		box.innerHTML =
			'<h1 id="famhub-old-title" style="font-size:40px;margin:0 0 24px">' +
			'Dieser Browser ist zu alt für FamHub</h1>' +
			'<p style="margin:0 0 16px">So geht es trotzdem:</p>' +
			'<ul style="margin:0 0 24px;padding-left:32px">' +
			'<li>Bildschirm von Handy, Tablet oder Laptop auf den Fernseher spiegeln ' +
			'(AirPlay, Chromecast oder HDMI-Kabel).</li>' +
			'<li>Einen aktuellen Browser verwenden, falls der Fernseher einen anbietet.</li>' +
			'<li>Das Handy als Fernbedienung nutzen: In der FamHub-App unter Mehr → Fernbedienung.</li>' +
			'</ul>' +
			'<p style="margin:0 0 24px;color:#a9a89f">' +
			(engine
				? 'Erkannt: Browser-Version ' + engine[1] + ' – nötig ist mindestens 76.'
				: 'Nötig ist ein Browser von etwa 2020 oder neuer.') +
			'</p>' +
			'<button type="button" style="font:inherit;padding:12px 28px;border-radius:12px;' +
			'border:0;background:#7ee0a8;color:#121312">Trotzdem weiter</button>';
		d.body.appendChild(box);
		var button = box.getElementsByTagName('button')[0];
		button.onclick = function () {
			box.parentNode.removeChild(box);
		};
		button.focus();
	}
	function later() {
		setTimeout(hint, modules ? 15000 : 0);
	}
	if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', later);
	else later();
})();
