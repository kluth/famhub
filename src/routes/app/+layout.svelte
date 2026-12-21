<script lang="ts">
	import { beforeNavigate } from '$app/navigation';
	import { page, updated } from '$app/state';
	import { LiveConnection } from '#lib/live.svelte.js';
	import { clearBadge, pwa } from '#lib/pwa/client.svelte.js';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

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
	const nav = [
		{ href: '/app', label: 'Übersicht', icon: '🏠', primary: true },
		{ href: '/app/calendar', label: 'Kalender', icon: '📅', primary: true },
		{ href: '/app/chores', label: 'Aufgaben', icon: '✅', primary: true },
		{ href: '/app/shopping', label: 'Einkauf', icon: '🛒', primary: true },
		{ href: '/app/board', label: 'Pinnwand', icon: '📌', primary: true },
		{ href: '/app/members', label: 'Mitglieder', icon: '👨‍👩‍👧', primary: false },
		{ href: '/app/devices', label: 'Tablets', icon: '📱', primary: false },
		{ href: '/app/meals', label: 'Essensplan', icon: '🍽️', primary: false },
		{ href: '/app/countdowns', label: 'Besondere Tage', icon: '🎂', primary: false },
		{ href: '/app/waste', label: 'Müllabfuhr', icon: '🗑️', primary: false },
		{ href: '/app/notifications', label: 'Mitteilungen', icon: '🔔', primary: false },
		{ href: '/app/settings', label: 'Einstellungen', icon: '⚙️', primary: false }
	];
	const mobileNav = [
		...nav.filter((item) => item.primary),
		{ href: '/app/more', label: 'Mehr', icon: '☰', primary: true }
	];

	function isActive(href: string) {
		if (href === '/app') return page.url.pathname === '/app';
		// „Mehr“ steht für alle Bereiche, die nicht in der Hauptleiste sind
		if (href === '/app/more') {
			return (
				nav.some((item) => !item.primary && page.url.pathname.startsWith(item.href)) ||
				page.url.pathname.startsWith(href)
			);
		}
		return page.url.pathname.startsWith(href);
	}
</script>

<div class="min-h-screen pb-20 md:pb-0">
	<header class="border-b border-stone-200 bg-white">
		<div class="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-3">
			<div class="flex items-center gap-3">
				<span class="text-2xl">🏡</span>
				<div>
					<p class="text-xs font-semibold tracking-wide text-teal-700 uppercase">FamHub</p>
					{#if data.memberships.length > 1 && data.family}
						<form method="POST" action="/app/switch">
							<select
								name="familyId"
								class="-ml-1 border-none bg-transparent py-0 pr-8 pl-1 font-bold focus:ring-0"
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
						<p class="font-bold">{data.family?.name ?? 'Keine Familie'}</p>
					{/if}
				</div>
			</div>
			<div class="flex items-center gap-2">
				{#if data.user.isServerAdmin}
					<a href="/admin" class="btn-secondary">Admin</a>
				{/if}
				<form method="POST" action="/logout">
					<button class="btn-secondary">Abmelden</button>
				</form>
			</div>
		</div>
		{#if data.family}
			<nav class="mx-auto hidden max-w-4xl gap-1 px-4 md:flex">
				{#each mobileNav as item (item.href)}
					<a
						href={item.href}
						class="border-b-2 px-3 py-2 text-sm font-medium {isActive(item.href)
							? 'border-teal-700 text-teal-800'
							: 'border-transparent text-stone-600 hover:text-stone-900'}"
					>
						{item.label}
					</a>
				{/each}
			</nav>
		{/if}
	</header>

	<main class="mx-auto max-w-4xl space-y-6 p-4 md:p-6">
		{#if updated.current}
			<p
				class="flex items-center justify-between gap-3 rounded-xl bg-teal-50 px-4 py-2 text-sm text-teal-900 ring-1 ring-teal-200"
				role="status"
			>
				✨ Es gibt eine neue Version von FamHub.
				<button type="button" class="font-semibold underline" onclick={() => location.reload()}>
					Neu laden
				</button>
			</p>
		{/if}
		{#if !pwa.online}
			<p
				class="rounded-xl bg-stone-800 px-4 py-2 text-sm text-white"
				role="status"
				data-testid="offline"
			>
				📡 <strong>Offline</strong> – du siehst den zuletzt geladenen Stand.
			</p>
		{/if}
		{@render children()}
	</main>

	{#if data.family}
		<!-- Untere Navigation für Handys -->
		<nav
			class="fixed inset-x-0 bottom-0 flex border-t border-stone-200 bg-white md:hidden"
			aria-label="Hauptnavigation"
		>
			{#each mobileNav as item (item.href)}
				<a
					href={item.href}
					class="flex flex-1 flex-col items-center py-2 text-xs {isActive(item.href)
						? 'text-teal-800'
						: 'text-stone-500'}"
				>
					<span class="text-xl">{item.icon}</span>{item.label}
				</a>
			{/each}
		</nav>
	{/if}
</div>
