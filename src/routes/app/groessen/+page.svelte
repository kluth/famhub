<script lang="ts">
	import type { SubmitFunction } from '$app/forms';
	import { enhanced } from '#lib/forms.js';
	import BackLink from '#lib/components/BackLink.svelte';
	import { SIZE_KINDS, SIZE_VALUE_MAX, type SizeKind } from '#lib/sizes.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const KINDS = Object.entries(SIZE_KINDS) as [SizeKind, (typeof SIZE_KINDS)[SizeKind]][];
	const clear: SubmitFunction =
		() =>
		async ({ update }) =>
			update({ reset: true });
	const keep: SubmitFunction =
		() =>
		async ({ update }) =>
			update({ reset: false });
	const msg = (id: string) => (form && 'at' in form && form.at === id ? form : null);
	const dm = (day: string) =>
		`${Number(day.slice(8, 10))}.${Number(day.slice(5, 7))}.${day.slice(0, 4)}`;
	const kindLabel = (k: string) => (k in SIZE_KINDS ? SIZE_KINDS[k as SizeKind] : null);
</script>

<svelte:head><title>Kleidergrößen · FamHub</title></svelte:head>

<BackLink href="/app/more" label="Mehr" />
<h1 class="text-2xl font-bold">Kleidergrößen</h1>
<p class="hint text-sm text-muted">
	Damit beim Geschenk oder im Laden die richtige Größe klar ist – Großeltern sehen sie auch. Am
	Tablet: „Ben hat jetzt Schuhgröße 32“ oder „Welche Größe hat Lina?“
</p>

{#if !data.kids.length}
	<p class="card">Noch keine Kinder in der Familie.</p>
{/if}

{#each data.kids as kid (kid.id)}
	<section
		class="space-y-3 card"
		aria-labelledby="size-{kid.id}"
		data-testid="sizes-{kid.displayName}"
	>
		<h2 id="size-{kid.id}" class="text-lg font-bold">{kid.displayName}</h2>
		{#if Object.keys(kid.current).length}
			<dl class="grid grid-cols-2 gap-2 sm:grid-cols-3">
				{#each KINDS as [key, k] (key)}
					{#if kid.current[key]}
						<div class="rounded-lg bg-raised p-2" data-testid="size-now">
							<dt class="text-sm text-muted"><span aria-hidden="true">{k.icon}</span> {k.label}</dt>
							<dd class="text-xl font-bold">{kid.current[key]?.value}</dd>
							<dd class="text-xs text-muted">seit {dm(kid.current[key]?.day ?? data.today)}</dd>
						</div>
					{/if}
				{/each}
			</dl>
		{:else}
			<p class="text-muted">Noch keine Größen eingetragen.</p>
		{/if}

		{#if data.canEdit}
			<form
				method="POST"
				action="?/add"
				class="flex flex-wrap items-end gap-2"
				{@attach enhanced(clear)}
			>
				<input type="hidden" name="memberId" value={kid.id} />
				<div>
					<label class="label" for="kind-{kid.id}">Art</label>
					<select id="kind-{kid.id}" name="kind" class="input">
						{#each KINDS as [key, k] (key)}<option value={key}>{k.icon} {k.label}</option>{/each}
					</select>
				</div>
				<div>
					<label class="label" for="value-{kid.id}">Größe</label>
					<input
						id="value-{kid.id}"
						name="value"
						class="input w-28"
						maxlength={SIZE_VALUE_MAX}
						placeholder="134/140"
						required
					/>
				</div>
				<div>
					<label class="label" for="day-{kid.id}">Seit</label>
					<input id="day-{kid.id}" name="day" type="date" class="input" value={data.today} />
				</div>
				<button class="btn-primary">Eintragen</button>
			</form>
		{/if}
		{#if msg(kid.id)}
			<p
				class={msg(kid.id)?.error ? 'alert-error' : 'alert-success'}
				role={msg(kid.id)?.error ? 'alert' : 'status'}
			>
				{msg(kid.id)?.error ?? msg(kid.id)?.saved}
			</p>
		{/if}

		{#if kid.entries.length}
			<details>
				<summary class="cursor-pointer text-sm font-semibold">
					Verlauf ({kid.entries.length})
				</summary>
				<ul class="mt-2 divide-y divide-line">
					{#each kid.entries as e (e.id)}
						<li class="flex items-center justify-between gap-2 py-1.5" data-testid="size-history">
							<span>
								{dm(e.day)} · {kindLabel(e.kind)?.label ?? e.kind}
								<strong>{e.value}</strong>
							</span>
							{#if data.canEdit}
								<form method="POST" action="?/remove" {@attach enhanced(keep)}>
									<input type="hidden" name="id" value={e.id} />
									<input type="hidden" name="memberId" value={kid.id} />
									<button
										class="btn-secondary"
										aria-label="{kindLabel(e.kind)?.label ?? e.kind} {e.value} vom {dm(
											e.day
										)} entfernen"
									>
										Entfernen
									</button>
								</form>
							{/if}
						</li>
					{/each}
				</ul>
			</details>
		{/if}
	</section>
{/each}
