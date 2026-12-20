<script lang="ts">
	import AuthShell from '#lib/components/AuthShell.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<AuthShell title="Anmelden" subtitle="Für Eltern auf Handy oder PC">
	{#if data.needsSetup}
		<p class="mb-4 alert-success">
			Dieser Server ist noch nicht eingerichtet. Öffne den Einrichtungslink aus dem Server-Log.
		</p>
	{/if}
	<FormError {form} />
	<form method="POST" class="space-y-4">
		<div>
			<label class="label" for="email">E-Mail</label>
			<input
				class="input"
				id="email"
				name="email"
				type="email"
				defaultValue={form?.values?.email ?? ''}
				required
				autocomplete="email"
			/>
		</div>
		<div>
			<label class="label" for="password">Passwort</label>
			<input
				class="input"
				id="password"
				name="password"
				type="password"
				required
				autocomplete="current-password"
			/>
		</div>
		<button class="btn-primary w-full">Anmelden</button>
	</form>
	<p class="mt-6 text-center text-sm text-stone-500">
		Neu hier? FamHub funktioniert nur mit Einladungslink.
	</p>
</AuthShell>
