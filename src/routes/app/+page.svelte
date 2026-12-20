<script lang="ts">
	import Avatar from '#lib/components/Avatar.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const parentsWithoutPin = $derived(data.members.filter((m) => m.role === 'parent' && !m.hasPin));
	const meWithoutPin = $derived(data.member && !data.member.hasPin);
</script>

<h1 class="text-2xl font-bold">Hallo {data.user.displayName} 👋</h1>

{#if data.deviceCount === 0 || meWithoutPin || data.members.length < 2}
	<section class="space-y-3 card">
		<h2 class="text-lg font-semibold">Erste Schritte</h2>
		<ol class="space-y-2 text-sm">
			<li class={data.members.length >= 2 ? 'text-stone-400 line-through' : ''}>
				1. <a class="font-semibold text-teal-700" href="/app/members">
					Kinder und weitere Erwachsene hinzufügen
				</a>
			</li>
			<li class={meWithoutPin ? '' : 'text-stone-400 line-through'}>
				2. <a class="font-semibold text-teal-700" href="/app/members/{data.member?.id}">
					Eigene PIN für das Tablet festlegen
				</a>
			</li>
			<li class={data.deviceCount === 0 ? '' : 'text-stone-400 line-through'}>
				3. <a class="font-semibold text-teal-700" href="/app/devices">Tablet koppeln</a>
			</li>
		</ol>
	</section>
{/if}

<section class="card">
	<h2 class="mb-4 text-lg font-semibold">{data.family?.name}</h2>
	<div class="flex flex-wrap gap-4">
		{#each data.members as m (m.id)}
			<a
				href="/app/members/{m.id}"
				class="flex w-20 flex-col items-center gap-1 text-center text-sm"
			>
				<Avatar member={m} size="lg" />
				<span class="font-medium">{m.displayName}</span>
			</a>
		{/each}
	</div>
	{#if parentsWithoutPin.length > 0}
		<p class="mt-4 text-sm text-stone-500">
			Ohne PIN können sich Eltern nicht am Tablet anmelden: {parentsWithoutPin
				.map((m) => m.displayName)
				.join(', ')}
		</p>
	{/if}
</section>

<section class="card text-sm text-stone-600">
	<p>Kalender, Aufgaben, Einkaufslisten und Pinnwand folgen in den nächsten Meilensteinen.</p>
</section>
