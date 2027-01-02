<script lang="ts">
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import type { SubmitFunction } from '$app/forms';
	import { enhanced } from '#lib/forms.js';
	import FieldError from '#lib/components/FieldError.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import { daysUntil, dueLabel, openWork, workName, WORK_KINDS } from '#lib/schoolwork.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let kind = $state<'homework' | 'exam'>('homework');
	const nameOf = (id: string) => data.kids.find((k) => k.id === id)?.name ?? '';
	const proposals = $derived(
		form && 'proposals' in form && Array.isArray(form.proposals)
			? (form.proposals as { kind: string; subject: string; title: string; dueOn: string }[])
			: []
	);
	const scanFor = $derived(form && 'memberId' in form ? String(form.memberId) : '');
	const groups = $derived(
		data.kids.map((k) => {
			const mine = data.work.filter((w) => w.memberId === k.id);
			return {
				...k,
				open: openWork(
					mine.map((w) => ({ ...w, doneAt: w.done ? 'x' : null })),
					data.today
				),
				done: mine.filter((w) => w.done).slice(-5)
			};
		})
	);
	const confirmFirst =
		(question: string): SubmitFunction =>
		({ cancel }) => {
			if (!confirm(question)) cancel();
		};
	const keep: SubmitFunction =
		() =>
		async ({ update }) =>
			update({ reset: false });
	const countdown = (dueOn: string) => {
		const d = daysUntil(dueOn, data.today);
		return d < 0 ? 'überfällig' : dueLabel(dueOn, data.today);
	};
</script>

<svelte:head><title>Hausaufgaben · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">📝 Hausaufgaben & Arbeiten</h1>
<p class="hint text-muted">
	Hausaufgaben und Klassenarbeiten je Kind. Für jede Arbeit verteilt FamHub einen kleinen Lernplan
	auf die Tage davor. Am Tablet: „Was habe ich auf?“, „Wann ist die nächste Arbeit?“ oder
	„Mathe-Hausaufgabe fertig“.
</p>

<FormError {form} fields={['title', 'dueOn']} />
{#if form && 'saved' in form}<p class="alert-success" role="status">{form.saved}</p>{/if}

{#if !data.kids.length}
	<p class="card text-muted">Legt zuerst ein Kind in der Familie an.</p>
{:else}
	{#each groups as g (g.id)}
		<section class="card p-0" aria-labelledby="kid-{g.id}">
			<h2 id="kid-{g.id}" class="px-4 pt-4 text-lg font-bold">{g.name}</h2>
			{#if !g.open.length}
				<p class="px-4 pt-1 pb-4 text-muted">Nichts offen.</p>
			{:else}
				<ul class="mt-2 divide-y divide-line">
					{#each g.open as w (w.id)}
						<li class="space-y-2 px-4 py-3" data-testid="work">
							<div class="flex items-start gap-3">
								<span class="text-2xl" aria-hidden="true">{w.kind === 'exam' ? '📝' : '📚'}</span>
								<div class="min-w-0 grow">
									<p class="font-semibold">{workName(w)}</p>
									<p
										class="text-sm {daysUntil(w.dueOn, data.today) < 0
											? 'text-danger'
											: 'text-muted'}"
									>
										{WORK_KINDS[w.kind]} · {countdown(w.dueOn)}
									</p>
								</div>
								<form method="POST" action="?/toggle" {@attach enhanced()}>
									<input type="hidden" name="id" value={w.id} />
									<button class="btn-secondary" aria-label="Erledigt: {workName(w)}">
										✓ Erledigt
									</button>
								</form>
								<form
									method="POST"
									action="?/remove"
									{@attach enhanced(confirmFirst(`„${workName(w)}“ löschen?`))}
								>
									<input type="hidden" name="id" value={w.id} />
									<button
										class="btn-ghost min-w-11 px-0 text-danger"
										aria-label="{workName(w)} löschen"
									>
										<Trash2 class="size-5" aria-hidden="true" />
									</button>
								</form>
							</div>
							{#if w.kind === 'exam' && w.plan.length}
								<ol
									class="ml-9 space-y-1"
									aria-label="Lernplan für {workName(w)}"
									data-testid="plan"
								>
									{#each w.plan as s (s.day)}
										<li>
											<form method="POST" action="?/step" {@attach enhanced(keep)}>
												<input type="hidden" name="id" value={w.id} />
												<input type="hidden" name="day" value={s.day} />
												<button
													class="flex min-h-11 w-full items-center gap-2 text-left {s.day ===
													data.today
														? 'font-semibold'
														: ''}"
													aria-pressed={s.done}
												>
													<span aria-hidden="true">
														{s.done ? '✅' : s.day < data.today ? '⏳' : '⬜'}
													</span>
													<span class="w-24 shrink-0 text-sm text-muted">
														{dueLabel(s.day, data.today)}
													</span>
													<span>{s.step}</span>
												</button>
											</form>
										</li>
									{/each}
								</ol>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
			{#if g.done.length}
				<details class="px-4 pb-4">
					<summary class="cursor-pointer text-sm text-accent">Zuletzt erledigt</summary>
					<ul class="mt-2 space-y-1">
						{#each g.done as w (w.id)}
							<li class="flex items-center gap-2" data-testid="work-done">
								<span class="grow text-muted">✓ {workName(w)}</span>
								<form method="POST" action="?/toggle" {@attach enhanced()}>
									<input type="hidden" name="id" value={w.id} />
									<button class="btn-ghost text-sm" aria-label="{workName(w)} wieder öffnen">
										Wieder öffnen
									</button>
								</form>
							</li>
						{/each}
					</ul>
				</details>
			{/if}
		</section>
	{/each}

	{#if proposals.length}
		<section class="space-y-3 card" aria-labelledby="proposals-heading">
			<h2 id="proposals-heading" class="text-lg font-bold">Vom Foto gelesen – bitte prüfen</h2>
			<form method="POST" action="?/accept" class="space-y-3" {@attach enhanced()}>
				<input type="hidden" name="memberId" value={scanFor} />
				<ul class="space-y-3">
					{#each proposals as p, i (i)}
						<li
							class="grid gap-2 rounded-control border border-line p-3 sm:grid-cols-[auto_8rem_1fr_2fr_10rem]"
							data-testid="proposal"
						>
							<label class="flex min-h-11 items-center gap-2">
								<input type="checkbox" name="pick" value={i} checked class="size-5" />
								<span class="sr-only">Übernehmen: {p.subject} {p.title}</span>
							</label>
							<select class="input" name="kind_{i}" aria-label="Art" value={p.kind}>
								<option value="homework">Hausaufgabe</option>
								<option value="exam">Klassenarbeit</option>
							</select>
							<input
								class="input"
								name="subject_{i}"
								aria-label="Fach"
								value={p.subject}
								maxlength="30"
							/>
							<input
								class="input"
								name="title_{i}"
								aria-label="Was"
								value={p.title}
								maxlength="120"
							/>
							<input class="input" type="date" name="dueOn_{i}" aria-label="Bis" value={p.dueOn} />
						</li>
					{/each}
				</ul>
				<button class="btn-primary">Ausgewählte übernehmen</button>
			</form>
		</section>
	{/if}

	<section class="space-y-3 card" aria-labelledby="new-heading">
		<h2 id="new-heading" class="text-lg font-bold">Neu eintragen</h2>
		<form method="POST" action="?/save" class="space-y-3" {@attach enhanced()}>
			<fieldset class="flex flex-wrap gap-4">
				<legend class="label">Was?</legend>
				<label class="flex min-h-11 items-center gap-2">
					<input type="radio" name="kind" value="homework" bind:group={kind} class="size-5" /> 📚 Hausaufgabe
				</label>
				<label class="flex min-h-11 items-center gap-2">
					<input type="radio" name="kind" value="exam" bind:group={kind} class="size-5" /> 📝 Klassenarbeit
				</label>
			</fieldset>
			<div class="grid gap-3 sm:grid-cols-2">
				<div>
					<label class="label" for="memberId">Für</label>
					<select class="input" id="memberId" name="memberId">
						{#each data.kids as k (k.id)}<option value={k.id}>{k.name}</option>{/each}
					</select>
				</div>
				<div>
					<label class="label" for="subject">Fach</label>
					<input
						class="input"
						id="subject"
						name="subject"
						maxlength="30"
						placeholder="z. B. Mathe"
					/>
				</div>
				<div>
					<label class="label" for="title">
						{kind === 'exam' ? 'Thema (optional)' : 'Aufgabe'}
					</label>
					<input
						class="input"
						id="title"
						name="title"
						maxlength="120"
						placeholder={kind === 'exam' ? 'z. B. Brüche' : 'z. B. AH S. 34 Nr. 2'}
						aria-invalid={form?.field === 'title' || undefined}
						aria-describedby={form?.field === 'title' ? 'title-fehler' : undefined}
					/>
					<FieldError {form} name="title" />
				</div>
				<div>
					<label class="label" for="dueOn">{kind === 'exam' ? 'Am' : 'Bis'}</label>
					<input
						class="input"
						id="dueOn"
						name="dueOn"
						type="date"
						required
						aria-invalid={form?.field === 'dueOn' || undefined}
						aria-describedby={form?.field === 'dueOn' ? 'dueOn-fehler' : undefined}
					/>
					<FieldError {form} name="dueOn" />
				</div>
			</div>
			<button class="btn-primary">Eintragen</button>
		</form>
		<form
			method="POST"
			action="?/scan"
			enctype="multipart/form-data"
			class="flex flex-wrap items-center gap-3 border-t border-line pt-3"
			{@attach enhanced(keep)}
		>
			<label class="sr-only" for="scan-member">Wochenplan von</label>
			<select class="input w-auto" id="scan-member" name="memberId">
				{#each data.kids as k (k.id)}<option value={k.id}>{k.name}</option>{/each}
			</select>
			<label class="btn-secondary inline-flex cursor-pointer items-center gap-2">
				📷 Wochenplan abfotografieren
				<input
					type="file"
					name="photo"
					accept="image/*"
					capture="environment"
					class="sr-only"
					data-testid="weekplan-photo"
					onchange={(e) => e.currentTarget.form?.requestSubmit()}
				/>
			</label>
			<span class="text-sm text-muted">
				Mit KI-Schlüssel liest FamHub Aufgaben und Arbeiten ab.
			</span>
		</form>
		{#if scanFor && proposals.length}
			<p class="text-sm text-muted">Vorschläge für {nameOf(scanFor)} – oben prüfen.</p>
		{/if}
	</section>
{/if}
