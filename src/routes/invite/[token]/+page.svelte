<script lang="ts">
	import LinkIcon from '@lucide/svelte/icons/link-2-off';
	import AuthShell from '#lib/components/AuthShell.svelte';
	import FieldError from '#lib/components/FieldError.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import PasswordInput from '#lib/components/PasswordInput.svelte';
	import { page } from '$app/state';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const FIELDS = ['familyName', 'displayName', 'email', 'password'];
	const bad = (name: string) => form?.field === name;
	const described = (name: string) => (bad(name) ? `${name}-fehler` : undefined);
	const loginHref = $derived(`/login?redirectTo=${encodeURIComponent(page.url.pathname)}`);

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

<svelte:head><title>{title} · FamHub</title></svelte:head>

{#snippet familyField()}
	<div>
		<label class="label" for="familyName">Name eurer Familie</label>
		<input
			class="input"
			id="familyName"
			name="familyName"
			placeholder="z. B. Familie Müller"
			defaultValue={form?.values?.familyName ?? ''}
			required
			maxlength="60"
			autocomplete="off"
			enterkeyhint="next"
			aria-invalid={bad('familyName') ? true : undefined}
			aria-describedby={described('familyName')}
		/>
		<FieldError {form} name="familyName" />
	</div>
{/snippet}

<AuthShell {title} {subtitle}>
	{#if !data.valid}
		<div class="text-center">
			<span
				class="mx-auto flex size-14 items-center justify-center rounded-full bg-raised text-muted"
				aria-hidden="true"
			>
				<LinkIcon class="size-7" />
			</span>
			<p class="mt-4 text-muted">
				Dieser Link ist abgelaufen, wurde schon verwendet oder ist ungültig. Bitte die Person, die
				dich eingeladen hat, um einen neuen Link – er ist 7 Tage gültig.
			</p>
			<a href="/login" class="mt-6 btn-secondary w-full">Ich habe schon ein Konto</a>
		</div>
	{:else if data.alreadyMember}
		<p class="text-muted">Du bist bereits Mitglied dieser Familie.</p>
		<a href="/app" class="mt-4 btn-primary w-full">Zur App</a>
	{:else}
		<FormError {form} fields={FIELDS} />
		{#if data.currentUser}
			<form method="POST" action="?/accept" class="space-y-4">
				<p class="text-sm text-muted">
					Angemeldet als <strong class="text-fg">{data.currentUser.displayName}</strong>
					({data.currentUser.email}).
				</p>
				{#if data.kind === 'family'}{@render familyField()}{/if}
				<button class="btn-primary w-full">
					{data.kind === 'family' ? 'Familie anlegen' : 'Beitreten'}
				</button>
			</form>
		{:else}
			<form method="POST" action="?/register" class="space-y-4">
				{#if data.kind === 'family'}{@render familyField()}{/if}
				<div>
					<label class="label" for="displayName">Dein Name</label>
					<input
						class="input"
						id="displayName"
						name="displayName"
						defaultValue={form?.values?.displayName ?? ''}
						required
						maxlength="60"
						autocomplete="given-name"
						enterkeyhint="next"
						aria-invalid={bad('displayName') ? true : undefined}
						aria-describedby={described('displayName')}
					/>
					<FieldError {form} name="displayName" />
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
						autocapitalize="none"
						spellcheck="false"
						enterkeyhint="next"
						aria-invalid={bad('email') ? true : undefined}
						aria-describedby={described('email')}
					/>
					<FieldError {form} name="email" />
					{#if bad('email') && form?.error?.includes('schon ein Konto')}
						<a
							class="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-accent"
							href={loginHref}
						>
							Mit diesem Konto anmelden
						</a>
					{/if}
				</div>
				<div>
					<PasswordInput
						id="password"
						label="Passwort"
						hint="Mindestens 10 Zeichen. Ein Satz aus mehreren Wörtern ist leicht zu merken."
						name="password"
						minlength={10}
						required
						autocomplete="new-password"
						enterkeyhint="done"
						invalid={bad('password')}
						errorId="password-fehler"
					/>
					<FieldError {form} name="password" />
				</div>
				<button class="btn-primary w-full">
					{data.kind === 'family' ? 'Konto & Familie anlegen' : 'Konto anlegen & beitreten'}
				</button>
			</form>
		{/if}
	{/if}
	{#snippet footer()}
		{#if data.valid && !data.currentUser && !data.alreadyMember}
			<p>
				Schon ein Konto?
				<a class="inline-flex min-h-11 items-center font-semibold text-accent" href={loginHref}>
					Anmelden
				</a>
			</p>
		{/if}
	{/snippet}
</AuthShell>
