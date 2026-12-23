<script lang="ts">
	import Info from '@lucide/svelte/icons/info';
	import AuthShell from '#lib/components/AuthShell.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import PasswordInput from '#lib/components/PasswordInput.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let busy = $state(false);
</script>

<svelte:head><title>Anmelden · FamHub</title></svelte:head>

<AuthShell title="Anmelden" subtitle="Für Eltern auf Handy oder PC">
	{#if data.needsSetup}
		<p
			class="mb-4 flex gap-2 rounded-control border border-info/60 bg-info-soft px-4 py-3 text-sm text-fg"
		>
			<Info class="mt-0.5 size-4 shrink-0 text-info" aria-hidden="true" />
			<span>
				Dieser Server ist noch nicht eingerichtet. Öffne den Einrichtungslink aus dem Server-Log.
			</span>
		</p>
	{/if}
	<FormError {form} />
	<form method="POST" class="space-y-4" onsubmit={() => (busy = true)}>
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
				autocapitalize="none"
				spellcheck="false"
				enterkeyhint="next"
				aria-invalid={form?.error ? true : undefined}
			/>
		</div>
		<div>
			<PasswordInput
				id="password"
				label="Passwort"
				name="password"
				required
				autocomplete="current-password"
				enterkeyhint="go"
				invalid={!!form?.error}
			/>
		</div>
		<button class="btn-primary w-full" aria-disabled={busy}>
			{busy ? 'Wird angemeldet …' : 'Anmelden'}
		</button>
	</form>
	{#snippet footer()}
		<p>Neu hier? FamHub funktioniert nur mit Einladungslink.</p>
		<p class="mt-2">
			Passwort vergessen? Die Person, die euren FamHub-Server betreut, hilft weiter.
		</p>
	{/snippet}
</AuthShell>
