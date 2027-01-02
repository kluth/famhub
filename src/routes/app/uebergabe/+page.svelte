<script lang="ts">
	import { page } from '$app/state';
	import { enhanced } from '#lib/forms.js';
	import BackLink from '#lib/components/BackLink.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import { SITTER_TASKS } from '#lib/handover.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const dm = (d: string) => `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.`;
	const full = (path: string) => `${page.url.origin}${path}`;
	const taskLabel = (key: string) =>
		key.startsWith('custom:')
			? key.slice(7)
			: key === 'bins-out'
				? 'Tonne rausgestellt'
				: key === 'bins-in'
					? 'Tonne reingeholt'
					: (SITTER_TASKS[key as keyof typeof SITTER_TASKS]?.label ?? key);
	const pathOf = (l: { kind: string; token: string }) =>
		(l.kind === 'sitter' ? '/haus/' : '/uebergabe/') + l.token;
	let copied = $state<string | null>(null);
	async function copy(path: string) {
		await navigator.clipboard?.writeText(full(path)).catch(() => {});
		copied = path;
	}
</script>

<svelte:head><title>Übergabe & Haussitter · FamHub</title></svelte:head>

<BackLink href="/app/more" label="Mehr" />
<h1 class="text-2xl font-bold">Übergabe & Haussitter</h1>
<p class="hint text-sm text-muted">
	Ein Link für Oma, Babysitter oder die Nachbarin – ohne Konto, nur im gewählten Zeitraum. FamHub
	stellt alles aus euren Daten zusammen.
</p>

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success" role="status">
		{form.saved}
		{#if 'link' in form && form.link}
			<a class="font-semibold underline" href={form.link} data-testid="new-link">
				{full(form.link)}
			</a>
		{/if}
	</p>
{/if}

<section class="space-y-3 card" aria-labelledby="ueb-h">
	<h2 id="ueb-h" class="text-lg font-bold">🧾 Übergabe-Briefing</h2>
	<p class="hint text-sm text-muted">
		Für Vertretung, Oma-Woche oder Babysitter: Tag für Tag Aufstehen, Losgehen, Bringen und Abholen,
		Hort, Termine und Schlafenszeit – dazu Medizin, Allergien, Kontakte, Regeln und was die Kinder
		noch glauben.
	</p>
	<form method="POST" action="?/handover" class="grid gap-3 sm:grid-cols-2" {@attach enhanced()}>
		<div class="sm:col-span-2">
			<label class="label" for="h-name">An wen</label>
			<input class="input" id="h-name" name="name" maxlength="40" required />
		</div>
		<div>
			<label class="label" for="h-from">Von</label>
			<input
				class="input"
				id="h-from"
				name="from"
				type="date"
				min={data.today}
				value={data.today}
				required
			/>
		</div>
		<div>
			<label class="label" for="h-to">Bis</label>
			<input class="input" id="h-to" name="to" type="date" min={data.today} />
		</div>
		<fieldset class="sm:col-span-2">
			<legend class="label">Kinder</legend>
			<div class="flex flex-wrap gap-4">
				{#each data.children as c (c.id)}
					<label class="flex items-center gap-2">
						<input type="checkbox" name="childId" value={c.id} checked />
						{c.displayName}
					</label>
				{/each}
			</div>
		</fieldset>
		<div class="sm:col-span-2">
			<label class="label" for="h-note">Hinweis (optional)</label>
			<textarea class="input" id="h-note" name="note" rows="2" maxlength="300"></textarea>
		</div>
		<div class="sm:col-span-2">
			<button class="btn-primary">Briefing-Link erstellen</button>
		</div>
	</form>
</section>

<section class="space-y-3 card" aria-labelledby="haus-h">
	<h2 id="haus-h" class="text-lg font-bold">🏡 Haussitter</h2>
	<p class="text-sm text-muted">
		Für die Nachbarin, wenn ihr verreist seid: nur die Aufgaben, die heute anstehen – die Tonnen
		nach dem Müllkalender. Abgehakt (gern mit Foto) meldet sich sofort bei euch.
	</p>
	<form method="POST" action="?/sitter" class="grid gap-3 sm:grid-cols-2" {@attach enhanced()}>
		<div class="sm:col-span-2">
			<label class="label" for="s-name">An wen</label>
			<input class="input" id="s-name" name="name" maxlength="40" required />
		</div>
		<div>
			<label class="label" for="s-from">Von</label>
			<input
				class="input"
				id="s-from"
				name="from"
				type="date"
				min={data.today}
				value={data.today}
				required
			/>
		</div>
		<div>
			<label class="label" for="s-to">Bis</label>
			<input class="input" id="s-to" name="to" type="date" min={data.today} />
		</div>
		<fieldset class="sm:col-span-2">
			<legend class="label">Aufgaben</legend>
			<div class="flex flex-wrap gap-4">
				{#each Object.entries(SITTER_TASKS) as [key, t] (key)}
					<label class="flex items-center gap-2">
						<input type="checkbox" name="task" value={key} />
						{t.icon}
						{t.label}
					</label>
				{/each}
			</div>
		</fieldset>
		<div class="sm:col-span-2">
			<label class="label" for="s-custom">Eigene Aufgaben (eine je Zeile, optional)</label>
			<textarea class="input" id="s-custom" name="custom" rows="2"></textarea>
		</div>
		<div class="sm:col-span-2">
			<label class="label" for="s-note">Hinweis (optional, z. B. wo der Schlüssel liegt)</label>
			<textarea class="input" id="s-note" name="note" rows="2" maxlength="300"></textarea>
		</div>
		<div class="sm:col-span-2">
			<button class="btn-primary">Haussitter-Link erstellen</button>
		</div>
	</form>
</section>

{#if data.links.length}
	<section class="card" aria-labelledby="links-h" data-testid="handover-links">
		<h2 id="links-h" class="text-lg font-bold">Offene Links</h2>
		<ul class="divide-y divide-line">
			{#each data.links as l (l.id)}
				<li class="space-y-2 py-2" data-testid="handover-link">
					<p>
						<span class="font-semibold">{l.kind === 'sitter' ? '🏡' : '🧾'} {l.name}</span>
						· {dm(l.fromDay)}–{dm(l.toDay)}
					</p>
					<div class="flex flex-wrap gap-2">
						<a class="btn-secondary" href={pathOf(l)} target="_blank" rel="noopener">Öffnen</a>
						<button type="button" class="btn-ghost" onclick={() => copy(pathOf(l))}>
							{copied === pathOf(l) ? 'Kopiert ✓' : 'Link kopieren'}
						</button>
						<form method="POST" action="?/stop" {@attach enhanced()}>
							<input type="hidden" name="id" value={l.id} />
							<button class="btn-ghost" aria-label="Link für {l.name} beenden">Beenden</button>
						</form>
					</div>
					{#if l.kind === 'sitter'}
						<ul class="text-sm" data-testid="sitter-log">
							{#each data.log.filter((c) => c.linkId === l.id) as c (c.id)}
								<li class="flex items-center gap-2">
									✅ {dm(c.day)}
									{taskLabel(c.task)}
									{#if c.photo}
										<a href="/app/uebergabe/foto/{c.id}" target="_blank" rel="noopener">
											<img
												src="/app/uebergabe/foto/{c.id}"
												alt="Foto: {taskLabel(c.task)} am {dm(c.day)}"
												class="size-12 rounded object-cover"
											/>
										</a>
									{/if}
								</li>
							{/each}
						</ul>
					{/if}
				</li>
			{/each}
		</ul>
	</section>
{/if}
