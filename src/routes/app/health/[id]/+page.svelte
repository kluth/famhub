<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import type { SubmitFunction } from '$app/forms';
	import { enhanced } from '#lib/forms.js';
	import Avatar from '#lib/components/Avatar.svelte';
	import BackLink from '#lib/components/BackLink.svelte';
	import FieldError from '#lib/components/FieldError.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import type { CheckupState } from '#lib/health.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const isParent = $derived(data.member?.role === 'parent');

	function de(day: string | null) {
		return day ? `${day.slice(8, 10)}.${day.slice(5, 7)}.${day.slice(0, 4)}` : '';
	}
	const STATE: Record<CheckupState, { label: string; tone: string }> = {
		done: { label: 'erledigt', tone: 'text-success' },
		due: { label: 'jetzt dran', tone: 'text-accent' },
		grace: { label: 'noch möglich', tone: 'text-warn' },
		upcoming: { label: 'kommt noch', tone: 'text-muted' },
		missed: { label: 'vorbei', tone: 'text-muted' }
	};
	/** Rückmeldung erscheint im Abschnitt, in dem abgeschickt wurde */
	let at = $state<string | null>(null);
	const from =
		(key: string): SubmitFunction =>
		() => {
			at = key;
		};
	const confirmRemove =
		(name: string): SubmitFunction =>
		({ cancel }) => {
			if (!confirm(`„${name}“ löschen?`)) return cancel();
			at = 'vacc';
		};

	const given = $derived(data.vaccinations.filter((v) => v.givenOn && !v.dueOn));
	const due = $derived(
		data.vaccinations
			.filter((v) => v.dueOn)
			.sort((a, b) => (a.dueOn ?? '').localeCompare(b.dueOn ?? ''))
	);
</script>

<svelte:head><title>Vorsorge {data.target.displayName} · FamHub</title></svelte:head>

<BackLink href="/app/health" label="Gesundheit" />
<h1 class="flex items-center gap-3 text-2xl font-bold">
	<Avatar member={data.target} size="md" />{data.target.displayName}
</h1>

{#if at === null}{@render feedback()}{/if}

{#if data.target.role === 'child'}
	<section class="card p-0" aria-labelledby="u-heading" data-testid="checkups">
		<div class="px-4 pt-4">
			<h2 id="u-heading" class="text-lg font-bold">Vorsorge-Untersuchungen</h2>
			<p class="hint text-sm text-muted">
				Zeiträume aus der Kinder-Richtlinie (gelbes Heft) und der Jugend-Richtlinie (J1). FamHub
				erinnert, wenn eine Untersuchung dran ist und zwei Wochen bevor sie zu spät wäre.
			</p>
		</div>
		{#if at === 'checkups'}<div class="px-4 pt-3">{@render feedback()}</div>{/if}
		{#if !data.plan}
			<p class="p-4 text-sm">
				Bitte zuerst den Geburtstag eintragen:
				<a class="font-semibold text-accent underline" href="/app/members/{data.target.id}">
					Profil von {data.target.displayName}
				</a>.
			</p>
		{:else}
			<ul class="mt-2 divide-y divide-line">
				{#each data.plan as c (c.code)}
					<li
						class="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5"
						data-testid="checkup-{c.code}"
					>
						<span class="w-12 shrink-0 text-lg font-bold">{c.code}</span>
						<span class="min-w-0 grow">
							<span class="block text-sm">{c.period}</span>
							<span class="text-xs text-muted">
								{de(c.from)}–{de(c.to)} · spätestens {de(c.tolTo)}
							</span>
						</span>
						<span class="text-sm font-semibold {STATE[c.state].tone}" data-testid="state">
							{#if c.state === 'done'}
								<Check class="inline size-4" aria-hidden="true" />
								{c.doneOn ? `am ${de(c.doneOn)}` : STATE.done.label}
							{:else}
								{STATE[c.state].label}
							{/if}
						</span>
						{#if isParent}
							<form
								method="POST"
								action="?/checkup"
								class="flex w-full items-center gap-2 sm:w-auto"
								{@attach enhanced(from('checkups'))}
							>
								<input type="hidden" name="code" value={c.code} />
								{#if c.state === 'done'}
									<input type="hidden" name="done" value="false" />
									<button class="ml-auto btn-ghost px-3" aria-label="Zurücknehmen: {c.code}">
										Zurücknehmen
									</button>
								{:else if c.state !== 'upcoming'}
									<input type="hidden" name="done" value="true" />
									<label class="sr-only" for="done-{c.code}">{c.code} am</label>
									<input
										class="input min-w-0 grow sm:w-40 sm:grow-0"
										id="done-{c.code}"
										type="date"
										name="doneOn"
										max={data.today}
									/>
									<button class="btn-secondary shrink-0" aria-label="Erledigt: {c.code}">
										Erledigt
									</button>
								{/if}
							</form>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
	</section>
{/if}

<section class="card p-0" aria-labelledby="v-heading" data-testid="vaccinations">
	<div class="px-4 pt-4">
		<h2 id="v-heading" class="text-lg font-bold">Impfungen</h2>
		<p class="text-sm text-muted">
			Was im Impfpass steht und was als Nächstes fällig ist. Welche Impfung wann ansteht, sagt der
			Kinderarzt oder der <a
				class="underline"
				href="https://www.rki.de/impfkalender"
				rel="noopener"
				target="_blank"
			>
				Impfkalender der STIKO
			</a>.
		</p>
	</div>
	{#if at === 'vacc'}<div class="px-4 pt-3">{@render feedback(['givenOn'])}</div>{/if}
	{#if due.length}
		<h3 class="px-4 pt-3 text-sm font-semibold text-muted">Fällig</h3>
		<ul class="divide-y divide-line">
			{#each due as v (v.id)}
				<li class="flex items-center gap-3 px-4 py-2.5" data-testid="vaccination-due">
					<span class="min-w-0 grow">
						<span class="block font-semibold">{v.name}</span>
						<span class="text-sm {v.dueOn && v.dueOn <= data.today ? 'text-warn' : 'text-muted'}">
							fällig am {de(v.dueOn)}{v.givenOn ? ` · zuletzt am ${de(v.givenOn)}` : ''}{v.note
								? ` · ${v.note}`
								: ''}
						</span>
					</span>
					{#if isParent}
						<form method="POST" action="?/vaccinationDone" {@attach enhanced(from('vacc'))}>
							<input type="hidden" name="id" value={v.id} />
							<button class="btn-secondary px-3">Geimpft</button>
						</form>
						{@render remove(v.id, v.name)}
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
	{#if given.length}
		<h3 class="px-4 pt-3 text-sm font-semibold text-muted">Bekommen</h3>
		<ul class="divide-y divide-line">
			{#each given as v (v.id)}
				<li class="flex items-center gap-3 px-4 py-2.5" data-testid="vaccination">
					<span class="min-w-0 grow">
						<span class="block">{v.name}</span>
						<span class="text-sm text-muted">am {de(v.givenOn)}{v.note ? ` · ${v.note}` : ''}</span>
					</span>
					{#if isParent}{@render remove(v.id, v.name)}{/if}
				</li>
			{/each}
		</ul>
	{/if}
	{#if !due.length && !given.length}
		<p class="px-4 pt-3 text-sm text-muted">
			Noch nichts eingetragen. Übertragt, was im Impfpass steht, und tragt die nächste fällige
			Impfung ein – dann erinnert FamHub rechtzeitig.
		</p>
	{/if}

	{#if isParent}
		<form
			method="POST"
			action="?/vaccination"
			class="mt-3 grid gap-3 border-t border-line p-4 sm:grid-cols-2"
			{@attach enhanced(from('vacc'))}
		>
			<div class="sm:col-span-2">
				<label class="label" for="v-name">Impfung</label>
				<input
					class="input"
					id="v-name"
					name="name"
					list="v-suggestions"
					required
					maxlength="80"
					autocomplete="off"
					enterkeyhint="next"
				/>
				<datalist id="v-suggestions">
					{#each data.suggestions as s (s)}<option value={s}></option>{/each}
				</datalist>
			</div>
			<div>
				<label class="label" for="v-given">Geimpft am</label>
				<input class="input" id="v-given" name="givenOn" type="date" max={data.today} />
				{#if at === 'vacc'}<FieldError {form} name="givenOn" />{/if}
			</div>
			<div>
				<label class="label" for="v-due">Nächste fällig am</label>
				<input class="input" id="v-due" name="dueOn" type="date" />
			</div>
			<div class="sm:col-span-2">
				<label class="label" for="v-note">Hinweis (optional)</label>
				<input
					class="input"
					id="v-note"
					name="note"
					maxlength="120"
					placeholder="z. B. 2. Dosis"
					enterkeyhint="done"
				/>
			</div>
			<div class="sm:col-span-2">
				<button class="btn-primary w-full sm:w-auto">Eintragen</button>
			</div>
		</form>
	{/if}
</section>

{#snippet remove(id: string, name: string)}
	<form method="POST" action="?/removeVaccination" {@attach enhanced(confirmRemove(name))}>
		<input type="hidden" name="id" value={id} />
		<button class="btn-ghost px-2 text-danger" aria-label="{name} löschen"> Löschen </button>
	</form>
{/snippet}

{#snippet feedback(fields: string[] = [])}
	<FormError {form} {fields} />
	{#if form && 'saved' in form}
		<p class="alert-success" role="status">{form.saved}</p>
	{/if}
{/snippet}
