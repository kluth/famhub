<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import Avatar from '#lib/components/Avatar.svelte';
	import BackLink from '#lib/components/BackLink.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const isParent = $derived(data.member?.role === 'parent');
	const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
	const keep =
		() =>
		async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) =>
			update({ reset: false });
</script>

<svelte:head><title>Abendroutine · FamHub</title></svelte:head>

<BackLink href="/app/more" label="Mehr" />
<h1 class="text-2xl font-bold">Abendroutine & Aufsteh-Ampel</h1>
<p class="text-sm text-muted">
	Vor der Schlafenszeit zeigt das Tablet jedem Kind seine Abend-Schritte zum Abhaken – wie morgens.
	Nachts zeigt es die Aufsteh-Ampel: <strong>Rot</strong> heißt liegen bleiben,
	<strong>Gelb</strong> kurz vorher, <strong>Grün</strong> ab der Aufstehzeit. Für ein zweites Gerät
	im Kinderzimmer gibt es die Vollbild-Ampel unter <code>/kiosk/ampel</code>.
</p>

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success" role="status">{form.saved}</p>
{/if}

{#if !data.children.length}
	<p class="card text-muted">In der Familie gibt es noch keine Kinder.</p>
{/if}

{#each data.children as child (child.id)}
	<form
		method="POST"
		action="?/save"
		class="space-y-4 card"
		aria-label="Abendroutine von {child.displayName}"
		data-testid="evening-plan"
		{@attach enhanced(keep)}
	>
		<input type="hidden" name="memberId" value={child.id} />
		<h2 class="flex items-center gap-3 text-lg font-bold">
			<Avatar member={child} size="sm" />
			{child.displayName}
			{#if !child.configured}<span class="text-sm font-normal text-muted">
					(noch nicht eingerichtet)
				</span>{/if}
		</h2>
		<div class="grid gap-3 sm:grid-cols-3">
			<div>
				<label class="label" for="bed-{child.id}">Schlafenszeit</label>
				<input
					class="input"
					id="bed-{child.id}"
					name="bedtime"
					type="time"
					value={child.bedtime}
					disabled={!isParent}
				/>
			</div>
			<div>
				<label class="label" for="lead-{child.id}">Routine beginnt (Min. vorher)</label>
				<input
					class="input"
					id="lead-{child.id}"
					name="leadMinutes"
					type="number"
					min="10"
					max="180"
					value={child.leadMinutes}
					disabled={!isParent}
				/>
			</div>
			<div>
				<label class="label" for="yellow-{child.id}">Gelb (Min. vor Grün)</label>
				<input
					class="input"
					id="yellow-{child.id}"
					name="yellowMinutes"
					type="number"
					min="0"
					max="60"
					value={child.yellowMinutes}
					disabled={!isParent}
				/>
			</div>
		</div>
		<div>
			<label class="label" for="steps-{child.id}">
				Abend-Schritte (ein Schritt je Zeile, Symbol vorne)
			</label>
			<textarea class="input min-h-40" id="steps-{child.id}" name="steps" disabled={!isParent}
				>{child.steps}</textarea
			>
		</div>
		<fieldset>
			<legend class="label">Aufstehen erlaubt ab (leer = keine Ampel an dem Tag)</legend>
			<div class="grid grid-cols-4 gap-2 sm:grid-cols-7">
				{#each WEEKDAYS as day, i (day)}
					<div>
						<label class="block text-xs text-muted" for="wake-{child.id}-{i}">{day}</label>
						<input
							class="input px-1.5"
							id="wake-{child.id}-{i}"
							name="wake{i}"
							type="time"
							value={child.wakeTimes[i] ?? ''}
							disabled={!isParent}
						/>
					</div>
				{/each}
			</div>
		</fieldset>
		{#if isParent}
			<button class="btn-primary">Speichern</button>
		{:else}
			<p class="text-sm text-muted">Nur Eltern können das ändern.</p>
		{/if}
	</form>
{/each}
