<script lang="ts">
	import { beforeNavigate } from '$app/navigation';
	import { mayOpen } from '#lib/roles.js';
	import { page, updated } from '$app/state';
	import { LiveConnection } from '#lib/live.svelte.js';
	import { clearBadge, pwa } from '#lib/pwa/client.svelte.js';
	import type { LayoutProps } from './$types';
	import logo from '#lib/assets/favicon.svg';
	import Bell from '@lucide/svelte/icons/bell';
	import Cake from '@lucide/svelte/icons/cake';
	import CalendarDays from '@lucide/svelte/icons/calendar-days';
	import House from '@lucide/svelte/icons/house';
	import ListChecks from '@lucide/svelte/icons/list-checks';
	import Menu from '@lucide/svelte/icons/menu';
	import Settings from '@lucide/svelte/icons/settings';
	import ShoppingCart from '@lucide/svelte/icons/shopping-cart';
	import StickyNote from '@lucide/svelte/icons/sticky-note';
	import Tablet from '@lucide/svelte/icons/tablet';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import Users from '@lucide/svelte/icons/users';
	import Utensils from '@lucide/svelte/icons/utensils';
	import WifiOff from '@lucide/svelte/icons/wifi-off';
	import LogOut from '@lucide/svelte/icons/log-out';
	import QuickAddFab from '#lib/components/QuickAddFab.svelte';
	import CircleHelp from '@lucide/svelte/icons/circle-help';
	import { help } from '#lib/help.svelte.js';

	let { data, children }: LayoutProps = $props();

	// Barrierefreiheitsprofil (P14): größere Schrift – alles in rem wächst mit
	const textScale = $derived(data.member?.a11y.textScale ?? 100);
	$effect(() => {
		const root = document.documentElement;
		root.style.fontSize = textScale === 100 ? '' : `${textScale}%`;
		return () => {
			root.style.fontSize = '';
		};
	});

	const live = new LiveConnection();
	$effect(() => live.start());

	// Wer die App öffnet, hat die Benachrichtigungen gesehen: Zähler am App-Symbol zurücksetzen
	$effect(() => {
		const onVisible = () => {
			if (document.visibilityState === 'visible') clearBadge();
		};
		onVisible();
		document.addEventListener('visibilitychange', onVisible);
		return () => document.removeEventListener('visibilitychange', onVisible);
	});

	// Neue Version auf dem Server: beim nächsten Seitenwechsel ganz neu laden
	beforeNavigate(({ willUnload, to }) => {
		if (updated.current && !willUnload && to?.url) location.href = to.url.href;
	});

	/** primary: erscheint auf dem Handy in der unteren Leiste, der Rest unter „Mehr“. */
	const allNav = [
		{ href: '/app', label: 'Übersicht', icon: House, primary: true },
		{ href: '/app/calendar', label: 'Kalender', icon: CalendarDays, primary: true },
		{ href: '/app/chores', label: 'Aufgaben', icon: ListChecks, primary: true },
		{ href: '/app/shopping', label: 'Einkauf', icon: ShoppingCart, primary: true },
		{ href: '/app/board', label: 'Pinnwand', icon: StickyNote, primary: true },
		{ href: '/app/members', label: 'Mitglieder', icon: Users, primary: false },
		{ href: '/app/devices', label: 'Tablets', icon: Tablet, primary: false },
		{ href: '/app/meals', label: 'Essensplan', icon: Utensils, primary: false },
		{ href: '/app/countdowns', label: 'Besondere Tage', icon: Cake, primary: false },
		{ href: '/app/waste', label: 'Müllabfuhr', icon: Trash2, primary: false },
		{ href: '/app/notifications', label: 'Mitteilungen', icon: Bell, primary: false },
		{ href: '/app/settings', label: 'Einstellungen', icon: Settings, primary: false }
	];
	// Gäste und Kinder mit eigenem Handy (P18): nur, was sie öffnen dürfen
	const nav = $derived(allNav.filter((item) => mayOpen(data.member?.role ?? 'parent', item.href)));
	const mobileNav = $derived([
		...nav.filter((item) => item.primary),
		{ href: '/app/more', label: 'Mehr', icon: Menu, primary: true }
	]);

	function isActive(href: string) {
		if (href === '/app') return page.url.pathname === '/app';
		// „Mehr“ steht für alle Bereiche, die nicht in der Hauptleiste sind
		if (href === '/app/more') {
			const path = page.url.pathname;
			if (path === '/app') return false;
			return !nav.some(
				(item) => item.primary && item.href !== '/app' && path.startsWith(item.href)
			);
		}
		return page.url.pathname.startsWith(href);
	}
</script>

<a
	href="#inhalt"
	class="sr-only z-50 rounded-control bg-accent px-4 py-2 font-bold text-on-accent focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
>
	Zum Inhalt springen
</a>

<!--
	Safe Areas: Kopf, Inhalt und untere Leiste weichen Notch, Kamera-Ausschnitt und Home-Balken aus
	(wirkt, sobald der Viewport „viewport-fit=cover“ setzt; sonst sind die Werte 0).
-->
<div
	class="min-h-dvh pr-[env(safe-area-inset-right)] pb-[calc(9rem+env(safe-area-inset-bottom))] pl-[env(safe-area-inset-left)] md:pb-[calc(5.5rem+env(safe-area-inset-bottom))]"
>
	<header
		class="border-b border-line bg-canvas/95 pt-[env(safe-area-inset-top)] backdrop-blur supports-[backdrop-filter]:bg-canvas/80"
	>
		<div class="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-2.5">
			<div class="flex min-w-0 items-center gap-3">
				<img src={logo} alt="" class="size-9 shrink-0 rounded-[0.6rem]" />
				<div class="min-w-0">
					<p class="eyebrow">FamHub</p>
					{#if data.memberships.length > 1 && data.family}
						<form method="POST" action="/app/switch">
							<select
								name="familyId"
								class="-ml-1 max-w-full border-none bg-transparent py-0 pr-8 pl-1 font-bold text-fg focus:ring-0"
								value={data.family.id}
								onchange={(e) => e.currentTarget.form?.requestSubmit()}
								aria-label="Familie wechseln"
							>
								{#each data.memberships as m (m.id)}
									<option value={m.id}>{m.name}</option>
								{/each}
							</select>
						</form>
					{:else}
						<p class="truncate font-bold">{data.family?.name ?? 'Keine Familie'}</p>
					{/if}
				</div>
			</div>
			<div class="flex items-center gap-2">
				<!-- Erklärtexte ein/aus: die Seiten bleiben sonst knapp -->
				<button
					type="button"
					class="btn-ghost px-2 {help.on ? 'text-accent' : ''}"
					aria-pressed={help.on}
					onclick={() => help.toggle()}
					data-testid="help-toggle"
				>
					<CircleHelp class="size-5" aria-hidden="true" /><span class="sr-only">Erklärungen</span>
				</button>
				{#if data.user.isServerAdmin}
					<a href="/admin" class="btn-ghost">Admin</a>
				{/if}
				<form method="POST" action="/logout">
					<button class="btn-ghost" aria-label="Abmelden">
						<LogOut class="size-4" aria-hidden="true" /><span class="hidden sm:inline">
							Abmelden
						</span>
					</button>
				</form>
			</div>
		</div>
		{#if data.family}
			<nav class="mx-auto hidden max-w-4xl gap-1 px-2 md:flex" aria-label="Hauptnavigation">
				{#each mobileNav as item (item.href)}
					<a
						href={item.href}
						aria-current={isActive(item.href) ? 'page' : undefined}
						class="flex min-h-11 items-center gap-2 border-b-2 px-3 text-sm font-semibold transition-colors {isActive(
							item.href
						)
							? 'border-accent text-fg'
							: 'border-transparent text-muted hover:text-fg'}"
					>
						<item.icon class="size-4" aria-hidden="true" />
						{item.label}
					</a>
				{/each}
			</nav>
		{/if}
	</header>

	<main id="inhalt" tabindex="-1" class="mx-auto max-w-4xl space-y-6 p-4 outline-none md:p-6">
		{#if updated.current}
			<p
				class="flex items-center justify-between gap-3 rounded-control border border-accent/40 bg-accent-soft px-4 py-2 text-sm text-fg"
				role="status"
			>
				Es gibt eine neue Version von FamHub.
				<button
					type="button"
					class="font-bold text-accent underline"
					onclick={() => location.reload()}
				>
					Neu laden
				</button>
			</p>
		{/if}
		{#if !pwa.online}
			<p
				class="flex items-center gap-2 rounded-control border border-line bg-raised px-4 py-2 text-sm"
				role="status"
				data-testid="offline"
			>
				<WifiOff class="size-4 shrink-0 text-warn" aria-hidden="true" />
				<span>
					<strong>Kein Netz</strong> – du siehst den zuletzt geladenen Stand. Die Einkaufsliste geht weiter,
					Änderungen werden nachgereicht.
				</span>
			</p>
		{/if}
		{@render children()}
	</main>

	{#if data.family}
		<QuickAddFab role={data.member?.role ?? 'parent'} />
		<!-- Untere Navigation für Handys -->
		<nav
			class="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-canvas/95 pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] backdrop-blur md:hidden"
			aria-label="Hauptnavigation"
		>
			{#each mobileNav as item (item.href)}
				<a
					href={item.href}
					aria-current={isActive(item.href) ? 'page' : undefined}
					class="flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 pt-1 pb-1.5 text-xs font-semibold {isActive(
						item.href
					)
						? 'text-accent'
						: 'text-muted'}"
				>
					<span
						class="flex h-7 w-12 items-center justify-center rounded-full transition-colors {isActive(
							item.href
						)
							? 'bg-accent-soft'
							: ''}"
					>
						<item.icon class="size-5" aria-hidden="true" />
					</span>
					{item.label}
				</a>
			{/each}
		</nav>
	{/if}
</div>
