<script lang="ts">
	import { page } from '$app/state';
	import { LiveConnection } from '#lib/live.svelte.js';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	const live = new LiveConnection();
	$effect(() => live.start());

	const nav = [
		{ href: '/app', label: 'Übersicht', icon: '🏠' },
		{ href: '/app/board', label: 'Pinnwand', icon: '📌' },
		{ href: '/app/members', label: 'Mitglieder', icon: '👨‍👩‍👧' },
		{ href: '/app/devices', label: 'Tablets', icon: '📱' },
		{ href: '/app/settings', label: 'Einstellungen', icon: '⚙️' }
	];

	function isActive(href: string) {
		return href === '/app' ? page.url.pathname === '/app' : page.url.pathname.startsWith(href);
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
				{#each nav as item (item.href)}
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
		{@render children()}
	</main>

	{#if data.family}
		<!-- Untere Navigation für Handys -->
		<nav
			class="fixed inset-x-0 bottom-0 grid grid-cols-5 border-t border-stone-200 bg-white md:hidden"
		>
			{#each nav as item (item.href)}
				<a
					href={item.href}
					class="flex flex-col items-center py-2 text-xs {isActive(item.href)
						? 'text-teal-800'
						: 'text-stone-500'}"
				>
					<span class="text-xl">{item.icon}</span>{item.label}
				</a>
			{/each}
		</nav>
	{/if}
</div>
