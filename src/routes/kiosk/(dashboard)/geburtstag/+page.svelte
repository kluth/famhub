<script lang="ts">
	import { onDestroy } from 'svelte';
	import KioskEmpty from '#lib/components/KioskEmpty.svelte';
	import { kiosk } from '#lib/kiosk.js';
	import { photosTitle, sceneTitle } from '#lib/birthday.js';
	import { melodySeconds, playStandchen } from '#lib/standchen.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const ctx = kiosk();
	let singing = $state(false);
	let stop: (() => void) | null = null;
	let timer: ReturnType<typeof setTimeout> | undefined;

	function sing() {
		stop?.();
		clearTimeout(timer);
		stop = playStandchen();
		singing = true;
		timer = setTimeout(() => {
			singing = false;
			stop = null;
		}, melodySeconds() * 1000);
	}
	function hush() {
		stop?.();
		stop = null;
		clearTimeout(timer);
		singing = false;
	}
	onDestroy(hush);
</script>

<svelte:head><title>Geburtstag · FamHub</title></svelte:head>

<div class="flex min-h-0 grow flex-col gap-4">
	{#if !data.people.length}
		<KioskEmpty
			icon="🎂"
			title="Heute hat niemand Geburtstag."
			text={data.next
				? data.next.days === 0
					? `${data.next.name} hat heute Geburtstag.`
					: `Als Nächstes: ${data.next.name} in ${data.next.days} ${data.next.days === 1 ? 'Tag' : 'Tagen'}.`
				: 'Geburtstage tragt ihr in der App bei jeder Person ein.'}
			app="Familie"
		/>
	{:else}
		<div class="flex items-center justify-between gap-4">
			<p class="sr-only" role="status">{data.speech}</p>
			<h2 class="text-3xl font-black" data-testid="birthday-title">
				<span aria-hidden="true">🎂</span>
				{data.people.map((p) => sceneTitle(p.name, p.age)).join(' · ')}
			</h2>
			{#if singing}
				<button class="btn-secondary min-h-14 px-6 text-xl" onclick={hush}>⏹ Leise</button>
			{:else}
				<button class="btn-primary min-h-14 px-6 text-xl" onclick={sing} data-testid="sing">
					🎵 Ständchen
				</button>
			{/if}
		</div>
		<div class="flex min-h-0 grow gap-4 overflow-x-auto pb-1">
			{#each data.people as p (p.id)}
				<section
					class="flex min-w-96 flex-1 flex-col gap-4 rounded-card border border-line bg-surface p-5"
					aria-label="Geburtstag von {p.name}"
					data-testid="birthday-person"
				>
					{#if p.photos.length && p.photoAge !== null}
						<div>
							<h3 class="text-xl font-bold" data-testid="birthday-photos">
								📸 {photosTitle(p.photoAge, ctx.activeMember?.id === p.id, p.name)}
							</h3>
							<ul class="mt-2 grid grid-cols-3 gap-2">
								{#each p.photos as id (id)}
									<li>
										<img
											src="/media/photo/{id}?thumb"
											alt="Foto mit {p.name}"
											class="aspect-square w-full rounded-control object-cover"
											loading="lazy"
										/>
									</li>
								{/each}
							</ul>
						</div>
					{/if}
					<div class="min-h-0">
						<h3 class="text-xl font-bold">💬 Glückwünsche</h3>
						{#if p.greetings.length}
							<ul class="mt-2 flex flex-col gap-2">
								{#each p.greetings as g (g.id)}
									<li
										class="rounded-control bg-raised px-4 py-3 text-xl"
										data-testid="birthday-greeting"
									>
										„{g.text}“ <span class="text-lg text-muted">– {g.fromName}</span>
									</li>
								{/each}
							</ul>
						{:else}
							<p class="mt-1 text-lg text-muted">
								Glückwünsche kann die Familie in der App schreiben – Verwandte über den
								Wunschzettel-Link.
							</p>
						{/if}
					</div>
				</section>
			{/each}
		</div>
	{/if}
</div>
