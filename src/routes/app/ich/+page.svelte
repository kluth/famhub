<script lang="ts">
	import type { PageProps } from './$types';
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';

	let { data, form }: PageProps = $props();

	const MESSAGES: Record<string, string> = {
		hardDay: 'Okay. Heute kein Necken und keine Vergleiche – bis Mitternacht.',
		better: 'Schön, dass es besser ist.',
		paused: 'Das Tablet erkennt dich jetzt nicht mehr und begrüßt dich nicht.',
		resumed: 'Das Tablet erkennt dich wieder.',
		forgotten: 'Gesicht und Stimme sind gelöscht.',
		alone: 'Gespeichert.',
		points: 'Gespeichert.',
		sent: 'Nachricht geschickt.'
	};
	const saved = $derived(form && 'saved' in form && form.saved ? MESSAGES[form.saved] : null);
</script>

<svelte:head><title>Für mich · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">Für mich</h1>
<p class="text-muted">Das bestimmst du selbst, {data.me.name}. Es gilt nur für dich.</p>

<FormError {form} />
{#if saved}
	<p class="alert-success" role="status" data-testid="me-saved">{saved}</p>
{/if}

{#if data.siblings.length}
	<section class="space-y-3 card" aria-labelledby="msg-heading" data-testid="kid-messages">
		<h2 id="msg-heading" class="text-lg font-bold">💬 Nachrichten</h2>
		<p class="text-sm text-muted">Nur zwischen euch Kindern – die Eltern lesen nicht mit.</p>
		{#if data.messages.length}
			<ul class="divide-y divide-line">
				{#each data.messages as m (m.id)}
					<li class="py-2" data-testid="kid-message">
						<span class="text-sm text-muted">
							{m.mine ? `An ${m.other}` : `Von ${m.other}`}{m.unread ? ' · neu' : ''}
						</span>
						<span class="block break-words">{m.text}</span>
					</li>
				{/each}
			</ul>
		{/if}
		<form method="POST" action="?/message" class="space-y-2" {@attach enhanced()}>
			<label class="label">
				An
				<select class="input" name="to">
					{#each data.siblings as s (s.id)}<option value={s.id}>{s.name}</option>{/each}
				</select>
			</label>
			<label class="label">
				Nachricht
				<textarea class="input" name="text" rows="2" maxlength="300" required></textarea>
			</label>
			<button class="btn-primary">Schicken</button>
		</form>
	</section>
{/if}

<section class="space-y-3 card" aria-labelledby="hard-heading" data-testid="me-hard-day">
	<h2 id="hard-heading" class="text-lg font-bold">💙 Schwerer Tag</h2>
	{#if data.me.hardDay}
		<p>
			Heute ist ein schwerer Tag. FamHub lässt Necken und Vergleiche weg – auch am Tablet, wenn du
			sagst: „Ich habe einen schweren Tag“.
		</p>
		{#if data.trusted.length}
			<p>
				Reden hilft oft: <strong>{data.trusted.join(', ')}</strong>
				{data.trusted.length === 1 ? 'ist' : 'sind'} für dich da.
			</p>
		{/if}
		{#if data.me.child}
			<p data-testid="kummer">
				Oder die {data.kummer.label}:
				<a class="font-bold text-accent" href={data.kummer.tel}>{data.kummer.number}</a>
				– {data.kummer.hint}.
			</p>
		{/if}
		<form method="POST" action="?/hardDay" {@attach enhanced()}>
			<input type="hidden" name="on" value="0" />
			<button class="btn-secondary">Wieder besser</button>
		</form>
	{:else}
		<p class="text-sm text-muted">
			Kein Necken, keine Vergleiche, einfühlsame Antworten – bis heute Abend.
		</p>
		<form method="POST" action="?/hardDay" class="space-y-3" {@attach enhanced()}>
			<input type="hidden" name="on" value="1" />
			{#if data.me.child}
				<label class="flex items-center gap-2">
					<input type="checkbox" name="tell" value="1" checked />
					Mama und Papa leise Bescheid sagen
				</label>
			{/if}
			<button class="btn-primary">Heute ist ein schwerer Tag</button>
		</form>
	{/if}
</section>

<section class="space-y-3 card" aria-labelledby="rec-heading" data-testid="me-recognition">
	<h2 id="rec-heading" class="text-lg font-bold">🙈 Erkennung am Tablet</h2>
	<p class="text-sm text-muted">
		Gespeichert: {data.me.face} Gesichtsbilder, {data.me.voice} Stimmproben.
		{#if data.me.child}Deine Eltern bekommen eine kurze Nachricht, wenn du hier etwas änderst.{/if}
	</p>
	<form method="POST" action="?/recognition" {@attach enhanced()}>
		<input type="hidden" name="on" value={data.me.paused ? '0' : '1'} />
		<button class="btn-secondary">
			{data.me.paused ? 'Wieder erkennen und begrüßen' : 'Mich nicht erkennen und nicht begrüßen'}
		</button>
	</form>
	{#if data.me.face + data.me.voice > 0}
		<form method="POST" action="?/forget" {@attach enhanced()}>
			<button class="btn-ghost text-danger">Vergiss mein Gesicht und meine Stimme</button>
		</form>
	{/if}
</section>

{#if data.me.child}
	<section class="space-y-3 card" aria-labelledby="alone-heading" data-testid="me-alone">
		<h2 id="alone-heading" class="text-lg font-bold">🏠 Allein zu Hause</h2>
		<p class="text-sm text-muted">
			Wenn du allein heimkommst, begrüßt dich das Tablet leise mit dem, was heute noch ansteht, und
			sagt deinen Eltern still Bescheid. Ohne Ortung – nur, wenn das Tablet dich sieht oder du
			sagst: „Ich bin zu Hause“.
		</p>
		<form method="POST" action="?/alone" {@attach enhanced()}>
			<input type="hidden" name="on" value={data.me.aloneHome ? '0' : '1'} />
			<button class="btn-secondary">
				{data.me.aloneHome ? 'Ausschalten' : 'Einschalten'}
			</button>
		</form>
	</section>

	<section class="space-y-3 card" aria-labelledby="points-heading" data-testid="me-points">
		<h2 id="points-heading" class="text-lg font-bold">⭐ Punkte</h2>
		<p class="text-sm text-muted">
			{data.me.hidePoints
				? 'Punkte und Sterne sind für dich ausgeblendet – am Tablet und bei der Begrüßung.'
				: 'Keine Lust mehr auf Sterne? Dann blende sie aus.'}
		</p>
		<form method="POST" action="?/points" {@attach enhanced()}>
			<input type="hidden" name="on" value={data.me.hidePoints ? '0' : '1'} />
			<button class="btn-secondary">
				{data.me.hidePoints ? 'Punkte wieder zeigen' : 'Punkte ausblenden'}
			</button>
		</form>
	</section>
{/if}
