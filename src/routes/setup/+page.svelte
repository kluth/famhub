<script lang="ts">
	import AuthShell from '#lib/components/AuthShell.svelte';
	import FieldError from '#lib/components/FieldError.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import PasswordInput from '#lib/components/PasswordInput.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const FIELDS = ['token', 'displayName', 'email', 'password'];
	const bad = (name: string) => form?.field === name;
	const described = (name: string) => (bad(name) ? `${name}-fehler` : undefined);
</script>

<svelte:head><title>Ersteinrichtung · FamHub</title></svelte:head>

<AuthShell title="Ersteinrichtung" subtitle="Lege das Administrator-Konto für diesen Server an.">
	<FormError {form} fields={FIELDS} />
	<form method="POST" class="space-y-4">
		<div>
			<label class="label" for="token">Einrichtungs-Token (aus dem Server-Log)</label>
			<input
				class="input font-mono"
				id="token"
				name="token"
				value={data.token}
				required
				autocomplete="off"
				autocapitalize="none"
				spellcheck="false"
				enterkeyhint="next"
				aria-invalid={bad('token') ? true : undefined}
				aria-describedby={described('token')}
			/>
			<FieldError {form} name="token" />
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
		<button class="btn-primary w-full">Konto anlegen</button>
	</form>
</AuthShell>
