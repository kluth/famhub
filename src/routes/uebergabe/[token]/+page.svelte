<script lang="ts">
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const DAYS = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
	const dayLabel = (d: string) => {
		const wd = (new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7;
		return `${DAYS[wd]}, ${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.`;
	};
	const tel = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;
</script>

<svelte:head>
	<title>Übergabe · {data.family}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main class="mx-auto max-w-2xl space-y-4 p-4 print:p-0">
	<header class="space-y-1">
		<h1 class="text-2xl font-bold">🧾 Hallo {data.name}!</h1>
		<p class="text-muted">
			Alles Wichtige von {data.family} für {dayLabel(data.from)}{data.to !== data.from
				? ` bis ${dayLabel(data.to)}`
				: ''}.
		</p>
		<button type="button" class="btn-secondary print:hidden" onclick={() => window.print()}>
			Drucken
		</button>
	</header>

	{#if data.note}
		<p class="card whitespace-pre-line" data-testid="handover-note">{data.note}</p>
	{/if}

	<section class="space-y-2 card" aria-labelledby="notfall-h">
		<h2 id="notfall-h" class="text-lg font-bold">☎️ Im Notfall</h2>
		<p>
			<strong>Notruf 112</strong>{data.poisonCentre ? ` · Giftnotruf ${data.poisonCentre}` : ''}
		</p>
		<ul class="space-y-1">
			{#each data.contacts as c, i (i)}
				<li>
					<span class="text-sm text-muted">{c.kind}:</span>
					{c.name} – <a class="underline" href={tel(c.phone)}>{c.phone}</a>
					{#if c.note}<span class="text-sm text-muted">({c.note})</span>{/if}
				</li>
			{/each}
		</ul>
	</section>

	{#each data.children as k (k.id)}
		<section class="space-y-2 card" aria-labelledby="kind-{k.id}" data-testid="handover-child">
			<h2 id="kind-{k.id}" class="text-lg font-bold">
				{k.avatar}
				{k.name}{k.age !== null ? ` (${k.age})` : ''}
			</h2>
			{#if k.healthNotes}
				<p><strong>Gesundheit:</strong> {k.healthNotes}</p>
			{/if}
			{#if k.meds.length}
				<ul>
					{#each k.meds as m, i (i)}
						<li>
							💊 {m.name}{m.dose ? ` · ${m.dose}` : ''} – {m.times}{m.note ? ` (${m.note})` : ''}
						</li>
					{/each}
				</ul>
			{/if}
			{#if k.vouchers.length}
				<p data-testid="handover-vouchers">
					🎟️ Hat eingelöst und darf: {k.vouchers.join(', ')}
				</p>
			{/if}
			{#if k.beliefs.length}
				<p data-testid="handover-beliefs">
					✨ Glaubt noch an {k.beliefs.join(', ')} – bitte nicht verraten.
				</p>
			{/if}
			{#if k.contacts.length}
				<ul class="text-sm">
					{#each k.contacts as c, i (i)}
						<li>{c.kind}: {c.name} – <a class="underline" href={tel(c.phone)}>{c.phone}</a></li>
					{/each}
				</ul>
			{/if}
		</section>
	{/each}

	<section class="space-y-3 card" aria-labelledby="tage-h">
		<h2 id="tage-h" class="text-lg font-bold">📅 Tag für Tag</h2>
		{#each data.days as d (d.day)}
			<div data-testid="handover-day">
				<h3 class="font-semibold">{dayLabel(d.day)}</h3>
				{#if d.free.length}
					<p class="text-sm text-muted">Frei: {d.free.join(', ')}</p>
				{/if}
				{#if d.items.length}
					<ul class="text-sm">
						{#each d.items as item, i (i)}
							<li><span class="inline-block w-12 tabular-nums">{item.time}</span>{item.text}</li>
						{/each}
					</ul>
				{:else}
					<p class="text-sm text-muted">Nichts Besonderes.</p>
				{/if}
			</div>
		{/each}
	</section>

	{#if data.rules.length}
		<section class="card" aria-labelledby="regeln-h">
			<h2 id="regeln-h" class="text-lg font-bold">📜 Unsere Regeln</h2>
			<ul class="list-disc pl-5">
				{#each data.rules as r, i (i)}<li>{r}</li>{/each}
			</ul>
		</section>
	{/if}

	<p class="text-sm text-muted">
		Eltern: {data.parents.join(', ')}. Dieser Link gilt bis {dayLabel(data.to)}.
	</p>
</main>
