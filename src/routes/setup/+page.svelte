<script lang="ts">
	import AuthShell from '#lib/components/AuthShell.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<AuthShell title="Ersteinrichtung" subtitle="Lege das Administrator-Konto für diesen Server an.">
	<FormError {form} />
	<form method="POST" class="space-y-4">
		<div>
			<label class="label" for="token">Einrichtungs-Token (aus dem Server-Log)</label>
			<input class="input font-mono" id="token" name="token" value={data.token} required />
		</div>
		<div>
			<label class="label" for="displayName">Dein Name</label>
			<input
				class="input"
				id="displayName"
				name="displayName"
				defaultValue={form?.values?.displayName ?? ''}
				required
				autocomplete="name"
			/>
		</div>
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
			<label class="label" for="password">Passwort (mind. 10 Zeichen)</label>
			<input
				class="input"
				id="password"
				name="password"
				type="password"
				minlength="10"
				required
				autocomplete="new-password"
			/>
		</div>
		<button class="btn-primary w-full">Konto anlegen</button>
	</form>
</AuthShell>
