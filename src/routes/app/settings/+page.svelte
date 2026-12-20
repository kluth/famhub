<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const isParent = $derived(data.member?.role === 'parent');
	const keep =
		() =>
		({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) =>
			update({ reset: false });

	function locationLabel(r: { name: string; region: string | null }) {
		return [r.name, r.region].filter(Boolean).join(', ');
	}
</script>

<h1 class="text-2xl font-bold">Einstellungen</h1>

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success">{form.saved}</p>
{/if}

{#if isParent && data.family}
	<section class="card">
		<form method="POST" action="?/family" {@attach enhanced(keep)} class="space-y-4">
			<h2 class="text-lg font-semibold">Familie</h2>
			<div>
				<label class="label" for="name">Familienname</label>
				<input
					class="input"
					id="name"
					name="name"
					value={data.family.name}
					required
					maxlength="60"
				/>
			</div>
			<div>
				<label class="label" for="timezone">Zeitzone</label>
				<select class="input" id="timezone" name="timezone" value={data.family.timezone}>
					{#each data.timezones as tz (tz)}<option value={tz}>{tz}</option>{/each}
				</select>
			</div>
			<button class="btn-primary">Speichern</button>
		</form>
	</section>

	<section class="space-y-4 card">
		<h2 class="text-lg font-semibold">Standort für das Wetter</h2>
		{#if data.family.locationName}
			<div class="flex items-center justify-between gap-3">
				<p>📍 <strong>{data.family.locationName}</strong></p>
				<form method="POST" action="?/clearLocation" {@attach enhanced()}>
					<button class="btn-secondary">Entfernen</button>
				</form>
			</div>
		{:else}
			<p class="text-sm text-stone-600">
				Noch kein Standort gesetzt – das Tablet zeigt dann kein Wetter an.
			</p>
		{/if}
		<form method="POST" action="?/searchLocation" {@attach enhanced(keep)} class="flex gap-3">
			<input
				class="input"
				name="query"
				placeholder="Ort suchen, z. B. Freiburg"
				aria-label="Ort suchen"
				value={form && 'query' in form ? form.query : ''}
				required
				minlength="2"
			/>
			<button class="btn-secondary">Suchen</button>
		</form>
		{#if form && 'results' in form && form.results}
			{#if form.results.length === 0}
				<p class="text-sm text-stone-600">Kein Ort gefunden.</p>
			{:else}
				<ul class="divide-y divide-stone-200">
					{#each form.results as r, i (i)}
						<li>
							<form
								method="POST"
								action="?/setLocation"
								{@attach enhanced()}
								class="flex items-center justify-between gap-3 py-2"
							>
								<input type="hidden" name="locationName" value={locationLabel(r)} />
								<input type="hidden" name="latitude" value={r.latitude} />
								<input type="hidden" name="longitude" value={r.longitude} />
								<input type="hidden" name="timezone" value={r.timezone ?? ''} />
								<span>{locationLabel(r)}<span class="text-stone-500"> · {r.country}</span></span>
								<button class="btn-secondary">Übernehmen</button>
							</form>
						</li>
					{/each}
				</ul>
			{/if}
		{/if}
		<p class="text-xs text-stone-500">
			Wetterdaten von Open-Meteo.com (CC BY 4.0). Die Zeitzone wird beim Übernehmen angepasst.
		</p>
	</section>
{/if}

<section class="card">
	<form method="POST" action="?/account" {@attach enhanced(keep)} class="space-y-4">
		<h2 class="text-lg font-semibold">Mein Konto</h2>
		<p class="text-sm text-stone-600">{data.user.email}</p>
		<div>
			<label class="label" for="displayName">Name</label>
			<input
				class="input"
				id="displayName"
				name="displayName"
				value={data.user.displayName}
				required
				maxlength="60"
			/>
		</div>
		<button class="btn-primary">Speichern</button>
	</form>
</section>

<section class="card">
	<form method="POST" action="?/password" {@attach enhanced()} class="space-y-4">
		<h2 class="text-lg font-semibold">Passwort ändern</h2>
		<div>
			<label class="label" for="currentPassword">Aktuelles Passwort</label>
			<input
				class="input"
				id="currentPassword"
				name="currentPassword"
				type="password"
				required
				autocomplete="current-password"
			/>
		</div>
		<div>
			<label class="label" for="newPassword">Neues Passwort (mind. 10 Zeichen)</label>
			<input
				class="input"
				id="newPassword"
				name="newPassword"
				type="password"
				minlength="10"
				required
				autocomplete="new-password"
			/>
		</div>
		<button class="btn-primary">Passwort ändern</button>
	</form>
</section>
