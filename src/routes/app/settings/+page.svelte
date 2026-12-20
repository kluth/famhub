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
			<fieldset>
				<legend class="label">Standort für das Wetter (optional)</legend>
				<div class="flex gap-3">
					<input
						class="input"
						name="latitude"
						inputmode="decimal"
						placeholder="Breitengrad, z. B. 52.52"
						value={data.family.latitude ?? ''}
						aria-label="Breitengrad"
					/>
					<input
						class="input"
						name="longitude"
						inputmode="decimal"
						placeholder="Längengrad, z. B. 13.40"
						value={data.family.longitude ?? ''}
						aria-label="Längengrad"
					/>
				</div>
				<p class="mt-1 text-xs text-stone-500">
					Wird ab Meilenstein 1 für die Wetteranzeige genutzt.
				</p>
			</fieldset>
			<button class="btn-primary">Speichern</button>
		</form>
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
