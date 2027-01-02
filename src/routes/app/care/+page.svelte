<script lang="ts">
	import { SvelteSet } from 'svelte/reactivity';
	import { goto } from '$app/navigation';
	import BackLink from '#lib/components/BackLink.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import { enhanced } from '#lib/forms.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	/** Zellen, in denen „Andere“ gewählt ist und noch ein Name fehlt */
	const naming = new SvelteSet<string>();
	const link = $derived(form && 'token' in form ? `${data.origin}/betreuung/${form.token}` : null);

	function pick(event: Event & { currentTarget: HTMLSelectElement }, key: string) {
		if (event.currentTarget.value === 'other') {
			naming.add(key);
			return;
		}
		naming.delete(key);
		event.currentTarget.form?.requestSubmit();
	}

	function choose(event: Event & { currentTarget: HTMLSelectElement }) {
		void goto(`?f=${event.currentTarget.value}`, { replaceState: true });
	}
</script>

<svelte:head><title>Ferienbetreuung · FamHub</title></svelte:head>

<BackLink href="/app/more" label="Mehr" />
<h1 class="text-2xl font-bold">🏖️ Ferienbetreuung</h1>
<p class="hint text-sm text-muted">
	Wer passt in den Ferien auf? Was offen ist, meldet FamHub eine Woche vorher. Urlaub aus „Abwesend“
	zählt als geregelt.
</p>

{#if !data.state}
	<p class="card" data-testid="care-no-state">
		Für die Ferien braucht FamHub euer Bundesland:
		<a class="underline" href="/app/settings#state">Einstellungen → Bundesland</a>.
	</p>
{:else if !data.holiday || !data.plan}
	<p class="card">Gerade sind keine Ferien in Sicht.</p>
{:else}
	<section class="space-y-3 card" aria-labelledby="care-heading" data-testid="care-plan">
		<div class="flex flex-wrap items-end justify-between gap-2">
			<div>
				<label class="label" for="care-holiday">Ferien</label>
				<select id="care-holiday" class="input" value={data.holiday.start} onchange={choose}>
					{#each data.holidays as h (h.start)}
						<option value={h.start}>{h.label}</option>
					{/each}
				</select>
			</div>
			<p id="care-heading" class="font-semibold" data-testid="care-open">
				{data.plan.openCount === 0
					? '✅ Alles geregelt'
					: `${data.plan.openCount} ${data.plan.openCount === 1 ? 'Tag' : 'Tage'} offen`}
			</p>
		</div>
		{#if form && 'saved' in form && !('token' in form) && !('camp' in form)}
			<p class="alert-success" role="status">{form.saved}</p>
		{/if}
		<FormError {form} />
		{#if data.plan.children.length === 0}
			<p>Legt unter Mitglieder zuerst die Kinder an.</p>
		{:else}
			<div class="overflow-x-auto">
				<table class="w-full text-sm">
					<thead>
						<tr>
							<th class="py-1 pr-2 text-left">Tag</th>
							{#each data.plan.children as c (c.id)}
								<th class="py-1 pr-2 text-left">{c.displayName}</th>
							{/each}
						</tr>
					</thead>
					<tbody>
						{#each data.plan.days as d (d.day)}
							<tr class="border-t border-line" data-testid="care-day" data-day={d.day}>
								<th class="py-1 pr-2 text-left font-normal whitespace-nowrap">{d.label}</th>
								{#each d.cells as cell (cell.childId)}
									<td
										class={[
											'py-1 pr-2',
											cell.status === 'open' && 'font-semibold text-warn',
											cell.status === 'away' && 'text-muted'
										]}
										data-testid="care-cell"
										data-status={cell.status}
									>
										{#if data.isParent && cell.status !== 'away'}
											<form method="POST" action="?/set" class="flex gap-1" {@attach enhanced()}>
												<input type="hidden" name="childId" value={cell.childId} />
												<input type="hidden" name="day" value={d.day} />
												<select
													name="value"
													class="input py-1"
													value={cell.value}
													aria-label="{d.label} {data.plan.children.find(
														(c) => c.id === cell.childId
													)?.displayName}"
													onchange={(e) => pick(e, `${d.day}|${cell.childId}`)}
												>
													<option value="">– offen –</option>
													{#each data.plan.caregivers as p (p.id)}
														<option value="member:{p.id}">{p.displayName}</option>
													{/each}
													{#each data.kinds as k (k.value)}
														<option value={k.value}>
															{k.value === 'other' && cell.name ? cell.name : k.label}
														</option>
													{/each}
												</select>
												{#if naming.has(`${d.day}|${cell.childId}`)}
													<input
														name="name"
														class="input py-1"
														maxlength="40"
														placeholder="Wer?"
														aria-label="Wer passt auf?"
													/>
													<button class="btn-secondary py-1">OK</button>
												{/if}
											</form>
										{:else}
											{cell.label}
										{/if}
									</td>
								{/each}
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</section>

	{#if data.isParent && data.plan.camp.length && data.holiday}
		<section class="space-y-3 card" aria-labelledby="camp-heading" data-testid="care-camp">
			<h2 id="camp-heading" class="text-lg font-bold">Ferienprogramm wie ein Schultag</h2>
			<p class="text-sm text-muted">
				Mit Zeiten erscheint das Programm bei Bringen & Abholen und im Morgenplan – wer sonst an dem
				Wochentag fährt, ist schon eingetragen.
			</p>
			{#each data.plan.camp as c (c.childId)}
				<form
					method="POST"
					action="?/camp"
					class="flex flex-wrap items-end gap-3"
					{@attach enhanced()}
				>
					<input type="hidden" name="childId" value={c.childId} />
					<input type="hidden" name="from" value={data.holiday.start} />
					<input type="hidden" name="to" value={data.holiday.end} />
					<p class="w-full font-semibold">
						{c.displayName}
						<span class="text-sm font-normal text-muted">({c.days} Programmtage)</span>
					</p>
					<div>
						<label class="label" for="camp-bring-{c.childId}">Hinbringen um</label>
						<input
							id="camp-bring-{c.childId}"
							name="bring"
							type="time"
							class="input"
							value={c.bring}
						/>
					</div>
					<div>
						<label class="label" for="camp-pick-{c.childId}">Abholen um</label>
						<input
							id="camp-pick-{c.childId}"
							name="pick"
							type="time"
							class="input"
							value={c.pick}
						/>
					</div>
					<button class="btn-primary">Zeiten übernehmen</button>
				</form>
			{/each}
			{#if form && 'camp' in form}
				<p class="alert-success" role="status">{form.saved}</p>
			{:else if form && 'error' in form && form.error}
				<p class="alert-error" role="alert">{form.error}</p>
			{/if}
		</section>
	{/if}

	{#if data.isParent && data.plan.children.length}
		<section class="space-y-3 card" aria-labelledby="ask-heading" data-testid="care-ask">
			<h2 id="ask-heading" class="text-lg font-bold">Oma fragen</h2>
			<p class="hint text-sm text-muted">
				Ein Link ohne Anmeldung: Wer ihn hat, sieht nur die offenen Tage und die Vornamen der Kinder
				und kann ankreuzen, was er übernimmt. Ihr bekommt Bescheid.
			</p>
			<form
				method="POST"
				action="?/request"
				class="flex flex-wrap items-end gap-2"
				{@attach enhanced()}
			>
				<input type="hidden" name="holiday" value={data.holiday.start} />
				<div class="grow">
					<label class="label" for="ask-name">An wen?</label>
					<input
						id="ask-name"
						name="name"
						class="input"
						maxlength="40"
						placeholder="z. B. Oma Gerda"
						value={form && 'values' in form ? (form.values?.name ?? '') : ''}
					/>
				</div>
				<button class="btn-primary" disabled={data.plan.openCount === 0}>Link erstellen</button>
			</form>
			{#if link}
				<p class="alert-success" role="status">{form && 'saved' in form ? form.saved : ''}</p>
				<input
					readonly
					class="input"
					value={link}
					aria-label="Link zum Verschicken"
					data-testid="care-link"
				/>
			{/if}
			{#if data.plan.requests.length}
				<ul class="space-y-1 text-sm">
					{#each data.plan.requests as r (r.id)}
						<li class="flex flex-wrap items-center gap-2" data-testid="care-request">
							<span>{r.name} · {r.days} {r.days === 1 ? 'Tag' : 'Tage'} gefragt</span>
							<form method="POST" action="?/stopRequest" {@attach enhanced()}>
								<input type="hidden" name="id" value={r.id} />
								<button class="btn-secondary py-1">Link löschen</button>
							</form>
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	{/if}
{/if}
