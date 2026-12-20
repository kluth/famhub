<script lang="ts">
	import AuthShell from '#lib/components/AuthShell.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import { page } from '$app/state';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const title = $derived(
		!data.valid
			? 'Einladung ungültig'
			: data.kind === 'family'
				? 'Willkommen bei FamHub'
				: `Einladung: ${data.familyName}`
	);
	const subtitle = $derived(
		!data.valid
			? undefined
			: data.kind === 'family'
				? 'Du wurdest eingeladen, eure Familie anzulegen.'
				: `Du wurdest eingeladen, der Familie „${data.familyName}“ als Elternteil beizutreten.`
	);
</script>

<AuthShell {title} {subtitle}>
	{#if !data.valid}
		<p class="text-stone-600">
			Dieser Link ist abgelaufen, wurde schon verwendet oder ist ungültig. Bitte um eine neue
			Einladung.
		</p>
	{:else if data.alreadyMember}
		<p class="text-stone-600">Du bist bereits Mitglied dieser Familie.</p>
		<a href="/app" class="mt-4 btn-primary w-full">Zur App</a>
	{:else}
		<FormError {form} />
		{#if data.currentUser}
			<form method="POST" action="?/accept" class="space-y-4">
				<p class="text-sm text-stone-600">
					Angemeldet als <strong>{data.currentUser.displayName}</strong> ({data.currentUser.email}).
				</p>
				{#if data.kind === 'family'}
					<div>
						<label class="label" for="familyName">Name eurer Familie</label>
						<input
							class="input"
							id="familyName"
							name="familyName"
							placeholder="z. B. Familie Müller"
							defaultValue={form?.values?.familyName ?? ''}
							required
						/>
					</div>
				{/if}
				<button class="btn-primary w-full">
					{data.kind === 'family' ? 'Familie anlegen' : 'Beitreten'}
				</button>
			</form>
		{:else}
			<form method="POST" action="?/register" class="space-y-4">
				{#if data.kind === 'family'}
					<div>
						<label class="label" for="familyName">Name eurer Familie</label>
						<input
							class="input"
							id="familyName"
							name="familyName"
							placeholder="z. B. Familie Müller"
							defaultValue={form?.values?.familyName ?? ''}
							required
						/>
					</div>
				{/if}
				<div>
					<label class="label" for="displayName">Dein Name</label>
					<input
						class="input"
						id="displayName"
						name="displayName"
						defaultValue={form?.values?.displayName ?? ''}
						required
						autocomplete="given-name"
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
				<button class="btn-primary w-full">
					{data.kind === 'family' ? 'Konto & Familie anlegen' : 'Konto anlegen & beitreten'}
				</button>
			</form>
			<p class="mt-6 text-center text-sm text-stone-500">
				Schon ein Konto?
				<a
					class="font-semibold text-teal-700"
					href="/login?redirectTo={encodeURIComponent(page.url.pathname)}"
				>
					Anmelden
				</a>
			</p>
		{/if}
	{/if}
</AuthShell>
