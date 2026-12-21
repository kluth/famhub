<script lang="ts">
	import BackLink from '#lib/components/BackLink.svelte';
	import { enhanced } from '#lib/forms.js';
	import Avatar from '#lib/components/Avatar.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import ProfilePicker from '#lib/components/ProfilePicker.svelte';
	import { PIN_HTML_PATTERN } from '#lib/profile.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// Formularzustand aus den Daten ableiten; nach Navigation zu einem anderen Mitglied neu setzen
	let avatar = $derived(data.target.avatar);
	let color = $derived(data.target.color);
	const preview = $derived({ ...data.target, avatar, color });
</script>

<BackLink href="/app/members" label="Mitglieder" />

<div class="flex items-center gap-4">
	<Avatar member={preview} size="lg" />
	<div>
		<h1 class="text-2xl font-bold">{data.target.displayName}</h1>
		<p class="text-muted">{data.target.role === 'parent' ? 'Elternteil' : 'Kind'}</p>
	</div>
</div>

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success">{form.saved}</p>
{/if}

{#if data.can.edit}
	<section class="card">
		<form
			method="POST"
			action="?/update"
			{@attach enhanced(
				() =>
					({ update }) =>
						update({ reset: false })
			)}
			class="space-y-4"
		>
			<h2 class="text-lg font-bold">Profil</h2>
			<div>
				<label class="label" for="displayName">Name</label>
				<input
					class="input"
					id="displayName"
					name="displayName"
					value={data.target.displayName}
					required
					maxlength="40"
				/>
			</div>
			<div>
				<label class="label" for="birthday">Geburtstag (optional)</label>
				<input
					class="input max-w-xs"
					id="birthday"
					name="birthday"
					type="date"
					value={data.target.birthday ?? ''}
				/>
			</div>
			<ProfilePicker bind:avatar bind:color />
			<button class="btn-primary">Speichern</button>
		</form>
	</section>
{/if}

{#if data.can.setPin}
	<section class="space-y-4 card">
		<h2 class="text-lg font-bold">Tablet-PIN</h2>
		<p class="text-sm text-muted">
			{#if data.target.hasPin}
				Eine PIN ist gesetzt.
			{:else if data.target.role === 'parent'}
				Noch keine PIN – ohne PIN ist keine Anmeldung am Tablet möglich.
			{:else}
				Keine PIN – das Kind meldet sich am Tablet durch Antippen des Avatars an.
			{/if}
			{#if data.pinLocked}<strong class="text-danger">
					Wegen Fehlversuchen vorübergehend gesperrt. Eine neue PIN hebt die Sperre auf.
				</strong>{/if}
		</p>
		<form
			method="POST"
			action="?/setPin"
			{@attach enhanced()}
			class="flex flex-wrap items-end gap-3"
		>
			<div>
				<label class="label" for="pin">Neue PIN</label>
				<input
					class="input w-36"
					id="pin"
					name="pin"
					type="password"
					inputmode="numeric"
					pattern={PIN_HTML_PATTERN}
					maxlength="6"
					required
					autocomplete="off"
				/>
			</div>
			<div>
				<label class="label" for="pinConfirm">Wiederholen</label>
				<input
					class="input w-36"
					id="pinConfirm"
					name="pinConfirm"
					type="password"
					inputmode="numeric"
					pattern={PIN_HTML_PATTERN}
					maxlength="6"
					required
					autocomplete="off"
				/>
			</div>
			<button class="btn-primary">PIN speichern</button>
		</form>
		{#if data.can.clearPin}
			<form method="POST" action="?/clearPin" {@attach enhanced()}>
				<button class="btn-secondary">PIN entfernen</button>
			</form>
		{/if}
	</section>
{/if}

{#if data.can.edit}
	<section class="card">
		<form method="POST" action="?/voice" {@attach enhanced()} class="space-y-3">
			<h2 class="text-lg font-bold">Sprachsteuerung</h2>
			<label class="flex items-start gap-3">
				<input
					type="checkbox"
					name="voiceByName"
					class="mt-1 size-5 rounded"
					checked={data.voiceByName || (data.target.role === 'child' && !data.target.hasPin)}
					disabled={data.target.role === 'child' && !data.target.hasPin}
					data-testid="voice-by-name"
				/>
				<span>
					Darf am Tablet per Sprache Aufgaben abhaken, wenn {data.target.displayName} den eigenen Namen
					sagt („Ich bin {data.target.displayName}, ich habe Zähne geputzt“) – ohne PIN.
					{#if data.target.role === 'child' && !data.target.hasPin}
						<span class="block text-sm text-muted">
							Gilt automatisch, weil {data.target.displayName} keine PIN hat.
						</span>
					{/if}
				</span>
			</label>
			{#if !(data.target.role === 'child' && !data.target.hasPin)}
				<button class="btn-secondary">Speichern</button>
			{/if}
		</form>
	</section>
{/if}

{#if data.can.remove}
	<section class="space-y-3 card">
		<h2 class="text-lg font-bold">Aus der Familie entfernen</h2>
		<p class="text-sm text-muted">
			{data.target.role === 'parent'
				? 'Das Konto bleibt bestehen, verliert aber den Zugriff auf diese Familie.'
				: 'Das Profil und später alle zugehörigen Daten werden gelöscht.'}
		</p>
		<form
			method="POST"
			action="?/remove"
			{@attach enhanced(({ cancel }) => {
				if (!confirm(`${data.target.displayName} wirklich entfernen?`)) cancel();
			})}
		>
			<button class="btn-danger">Entfernen</button>
		</form>
	</section>
{/if}
