<script lang="ts">
	import type { PageProps } from './$types';
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';

	let { data, form }: PageProps = $props();
	const values = $derived((form && 'values' in form ? form.values : undefined) ?? {});
	const kidName = (id: string) => data.kids.find((k) => k.id === id)?.displayName ?? '';
	const de = (day: string) => `${day.slice(8, 10)}.${day.slice(5, 7)}.`;
	const STATUS: Record<string, string> = {
		asked: 'gefragt',
		yes: '✓ steht',
		no: 'diesmal nicht'
	};
</script>

<svelte:head><title>Freunde · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">🤝 Freunde</h1>
<p class="hint text-muted">
	Freunde mit dem Kontakt ihrer Eltern – und Verabredungen, die die Eltern mit einem Tipp zusagen.
</p>

<FormError {form} />
{#if form && 'saved' in form}<p class="alert-success" role="status">{form.saved}</p>{/if}

<section class="space-y-3 card" aria-labelledby="dates-heading" data-testid="playdates">
	<h2 id="dates-heading" class="text-lg font-bold">Verabredungen</h2>
	{#if data.playdates.length}
		<ul class="divide-y divide-line">
			{#each data.playdates as p (p.id)}
				<li class="flex flex-wrap items-center gap-2 py-2" data-testid="playdate">
					<span class="grow">
						<span class="font-semibold">
							{data.isParent ? `${kidName(p.memberId)}: ` : ''}{p.place === 'there'
								? `zu ${p.friend}`
								: `${p.friend} kommt zu uns`}
						</span>
						<span class="block text-sm text-muted">
							{de(p.day)} · {p.fromTime}–{p.toTime} · {STATUS[p.status]}
							{#if p.parentPhone}· Eltern: {p.parentName ?? ''} {p.parentPhone}{/if}
						</span>
					</span>
					{#if data.isParent && p.status === 'asked'}
						<form method="POST" action="?/decide" {@attach enhanced()}>
							<input type="hidden" name="id" value={p.id} />
							<input type="hidden" name="ok" value="1" />
							<button class="btn-primary">Ja</button>
						</form>
						<form method="POST" action="?/decide" {@attach enhanced()}>
							<input type="hidden" name="id" value={p.id} />
							<input type="hidden" name="ok" value="0" />
							<button class="btn-ghost">Nein</button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
	{:else}
		<p class="text-sm text-muted">Gerade keine Verabredung.</p>
	{/if}

	{#if data.friends.length}
		<form method="POST" action="?/ask" class="grid gap-3 sm:grid-cols-2" {@attach enhanced()}>
			<h3 class="font-bold sm:col-span-2">
				{data.isParent ? 'Verabredung eintragen' : 'Darf ich mich verabreden?'}
			</h3>
			<label class="label">
				Mit wem?
				<select class="input" name="friendId" required>
					{#each data.friends as f (f.id)}
						<option value={f.id} selected={values.friendId === f.id}>
							{f.name}{data.isParent ? ` (${kidName(f.memberId)})` : ''}
						</option>
					{/each}
				</select>
			</label>
			{#if data.isParent}
				<label class="label">
					Kind
					<select class="input" name="memberId" required>
						{#each data.kids as k (k.id)}<option value={k.id}>{k.displayName}</option>{/each}
					</select>
				</label>
			{/if}
			<label class="label">
				Wo?
				<select class="input" name="place">
					<option value="there">Dort</option>
					<option value="here" selected={values.place === 'here'}>Bei uns</option>
				</select>
			</label>
			<label class="label">
				Tag
				<input
					class="input"
					type="date"
					name="day"
					min={data.today}
					required
					value={values.day ?? ''}
				/>
			</label>
			<label class="label">
				Von
				<input
					class="input"
					type="time"
					name="fromTime"
					required
					value={values.fromTime ?? '15:00'}
				/>
			</label>
			<label class="label">
				Bis
				<input class="input" type="time" name="toTime" required value={values.toTime ?? '18:00'} />
			</label>
			<div class="sm:col-span-2">
				<button class="btn-primary">{data.isParent ? 'Eintragen' : 'Eltern fragen'}</button>
			</div>
		</form>
	{/if}
</section>

<section class="space-y-3 card" aria-labelledby="friends-heading" data-testid="friends">
	<h2 id="friends-heading" class="text-lg font-bold">Freunde</h2>
	{#if data.friends.length}
		<ul class="divide-y divide-line">
			{#each data.friends as f (f.id)}
				<li class="flex flex-wrap items-center gap-2 py-2">
					<span class="grow">
						<span class="font-semibold">{f.name}</span>
						{#if data.isParent}<span class="text-sm text-muted"> · {kidName(f.memberId)}</span>{/if}
						{#if f.parentName || f.parentPhone}
							<span class="block text-sm text-muted">
								Eltern: {f.parentName ?? ''}
								{#if f.parentPhone}<a class="text-accent underline" href="tel:{f.parentPhone}">
										{f.parentPhone}
									</a>{/if}
							</span>
						{/if}
						{#if f.notes}<span class="block text-sm">{f.notes}</span>{/if}
					</span>
					<form method="POST" action="?/unfriend" {@attach enhanced()}>
						<input type="hidden" name="id" value={f.id} />
						<button class="btn-ghost" aria-label="{f.name} entfernen">Entfernen</button>
					</form>
				</li>
			{/each}
		</ul>
	{/if}
	<form method="POST" action="?/friend" class="grid gap-3 sm:grid-cols-2" {@attach enhanced()}>
		<h3 class="font-bold sm:col-span-2">Freund hinzufügen</h3>
		{#if data.isParent}
			<label class="label">
				Freund von
				<select class="input" name="memberId" required>
					{#each data.kids as k (k.id)}<option value={k.id}>{k.displayName}</option>{/each}
				</select>
			</label>
		{/if}
		<label class="label">
			Name
			<input class="input" name="name" required maxlength="60" value={values.name ?? ''} />
		</label>
		<label class="label">
			Eltern (Name)
			<input class="input" name="parentName" maxlength="60" value={values.parentName ?? ''} />
		</label>
		<label class="label">
			Telefon der Eltern
			<input
				class="input"
				type="tel"
				name="parentPhone"
				maxlength="40"
				value={values.parentPhone ?? ''}
			/>
		</label>
		<label class="label sm:col-span-2">
			Notiz (z. B. Allergien, Adresse)
			<input class="input" name="notes" maxlength="300" value={values.notes ?? ''} />
		</label>
		<div class="sm:col-span-2"><button class="btn-secondary">Hinzufügen</button></div>
	</form>
</section>
