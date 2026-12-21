<script lang="ts">
	import InstallCard from '#lib/components/InstallCard.svelte';

	const links = [
		{ href: '/app/members', label: 'Mitglieder', icon: '👨‍👩‍👧', hint: 'Kinder, Eltern, Einladungen' },
		{ href: '/app/devices', label: 'Tablets', icon: '📱', hint: 'Kiosk-Tablets koppeln' },
		{
			href: '/app/meals',
			label: 'Essensplan',
			icon: '🍽️',
			hint: 'Was gibt es diese Woche?'
		},
		{
			href: '/app/countdowns',
			label: 'Besondere Tage',
			icon: '🎂',
			hint: 'Geburtstage, Urlaub, Countdowns'
		},
		{
			href: '/app/waste',
			label: 'Müllabfuhr',
			icon: '🗑️',
			hint: 'Abfuhrkalender, welche Tonne wann raus muss'
		},
		{
			href: '/app/notifications',
			label: 'Mitteilungen',
			icon: '🔔',
			hint: 'Push auf Handy oder PC, Erinnerungen'
		},
		{ href: '/app/settings', label: 'Einstellungen', icon: '⚙️', hint: 'Familie, Ort, Konto' }
	];
</script>

<svelte:head><title>Mehr · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">Mehr</h1>
<InstallCard />
<ul class="divide-y divide-stone-100 card p-0">
	{#each links as link (link.href)}
		<li>
			<a href={link.href} class="flex items-center gap-4 p-4 hover:bg-stone-50">
				<span class="text-2xl" aria-hidden="true">{link.icon}</span>
				<span>
					<span class="block font-semibold">{link.label}</span>
					<span class="block text-sm text-stone-500">{link.hint}</span>
				</span>
			</a>
		</li>
	{/each}
</ul>
