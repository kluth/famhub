<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import { invalidateAll } from '$app/navigation';
	import Avatar from '#lib/components/Avatar.svelte';
	import Clock from '#lib/components/Clock.svelte';
	import Note from '#lib/components/Note.svelte';
	import NoteComposer from '#lib/components/NoteComposer.svelte';
	import PinPad from '#lib/components/PinPad.svelte';
	import WeatherCard from '#lib/components/WeatherCard.svelte';
	import { LiveConnection } from '#lib/live.svelte.js';
	import { greetingFor, hourIn } from '#lib/time.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	/** Nach so viel Inaktivität wird das angemeldete Mitglied automatisch abgemeldet. */
	const IDLE_LOGOUT_MS = 60_000;
	const PING_EVERY_MS = 45_000;
	/** Sicherheitsnetz, falls Live-Updates ausfallen */
	const REFRESH_EVERY_MS = 5 * 60_000;

	type Member = (typeof data.members)[number];
	type Post = (typeof data.posts)[number];

	let now = $state(new Date());
	let pinFor = $state<string | null>(null);
	let pinAttempt = $state(0);
	let notice = $state<string | null>(null);
	let composing = $state(false);
	let openPostId = $state<string | null>(null);
	/** Was nach der Anmeldung passieren soll (z. B. Notiz schreiben) */
	let afterSignIn: 'compose' | null = null;
	let lastActivity = Date.now();
	let lastPing = Date.now();
	let noticeTimer: ReturnType<typeof setTimeout> | undefined;

	let quickSignInForm: HTMLFormElement;
	let quickMemberId = $state('');
	let signOutForm: HTMLFormElement;
	let pingForm: HTMLFormElement;

	const live = new LiveConnection();

	const activeMember = $derived(data.members.find((m) => m.id === data.activeMemberId) ?? null);
	const pinMember = $derived(data.members.find((m) => m.id === pinFor) ?? null);
	const openPost = $derived(data.posts.find((p) => p.id === openPostId) ?? null);
	const greeting = $derived(greetingFor(hourIn(now, data.family.timezone)));
	const pinError = $derived(
		form && 'error' in form && 'memberId' in form && form.memberId === pinFor ? form.error : null
	);
	const actionError = $derived(
		form && 'error' in form && !('memberId' in form) ? form.error : null
	);

	$effect(() => live.start());

	$effect(() => {
		const tick = setInterval(() => {
			now = new Date();
			const t = now.getTime();
			if (activeMember) {
				if (t - lastActivity > IDLE_LOGOUT_MS) {
					composing = false;
					openPostId = null;
					signOutForm?.requestSubmit();
				} else if (t - lastPing > PING_EVERY_MS && t - lastActivity < PING_EVERY_MS) {
					lastPing = t;
					pingForm?.requestSubmit();
				}
			}
		}, 1000);
		const refresh = setInterval(() => void invalidateAll(), REFRESH_EVERY_MS);
		return () => {
			clearInterval(tick);
			clearInterval(refresh);
		};
	});

	function onActivity() {
		lastActivity = Date.now();
	}

	function showNotice(text: string) {
		notice = text;
		clearTimeout(noticeTimer);
		noticeTimer = setTimeout(() => (notice = null), 4000);
	}

	function signedIn() {
		pinFor = null;
		notice = null;
		if (afterSignIn === 'compose') composing = true;
		afterSignIn = null;
	}

	function selectMember(member: Member) {
		if (member.id === activeMember?.id) return;
		if (member.hasPin) {
			pinFor = member.id;
			pinAttempt = 0;
		} else if (member.role === 'child') {
			quickMemberId = member.id;
			// erst nach dem Rendern des neuen Werts absenden
			queueMicrotask(() => quickSignInForm.requestSubmit());
		} else {
			showNotice(`${member.displayName}: Bitte zuerst in der App eine PIN festlegen.`);
		}
	}

	function startCompose() {
		if (activeMember) {
			composing = true;
		} else {
			afterSignIn = 'compose';
			showNotice('Wer schreibt? Tippe unten auf dein Bild 👇');
		}
	}

	function canDelete(post: Post) {
		return (
			!!activeMember && (activeMember.role === 'parent' || post.author?.id === activeMember.id)
		);
	}
</script>

<svelte:window onpointerdown={onActivity} onkeydown={onActivity} />

<div class="flex h-full flex-col gap-5 p-6">
	<header class="flex items-start justify-between">
		<div>
			<p class="text-xl font-semibold text-teal-800">
				{data.family.name}
				{#if !live.connected}
					<span
						class="ml-2 rounded-full bg-stone-200 px-2 py-0.5 text-sm text-stone-600"
						title="Keine Live-Verbindung"
					>
						offline
					</span>
				{/if}
			</p>
			<h1 class="mt-1 text-5xl font-bold">
				{greeting}{activeMember ? `, ${activeMember.displayName}` : ''}!
			</h1>
		</div>
		<Clock timezone={data.family.timezone} {now} />
	</header>

	<main class="grid min-h-0 grow grid-cols-3 gap-5">
		<section class="flex flex-col gap-4 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-stone-200">
			<h2 class="text-2xl font-bold">Heute</h2>
			<WeatherCard weather={data.weather} locationName={data.family.locationName} variant="kiosk" />
			<p class="mt-auto rounded-xl bg-stone-50 p-3 text-stone-500">
				📅 Termine und ✅ Aufgaben erscheinen hier bald.
			</p>
		</section>

		<section
			class="col-span-2 flex min-h-0 flex-col rounded-3xl bg-white/70 p-6 ring-1 ring-stone-200"
		>
			<div class="mb-4 flex items-center justify-between">
				<h2 class="text-2xl font-bold">📌 Pinnwand</h2>
				<button
					type="button"
					class="rounded-full bg-teal-700 px-6 py-3 text-xl font-semibold text-white shadow active:bg-teal-900"
					onclick={startCompose}
				>
					+ Notiz
				</button>
			</div>
			{#if data.posts.length === 0}
				<p class="m-auto text-xl text-stone-500">Noch keine Nachrichten – schreib die erste!</p>
			{:else}
				<div class="grid min-h-0 grid-cols-2 content-start gap-4 overflow-y-auto p-1">
					{#each data.posts as post (post.id)}
						<Note
							{post}
							timezone={data.family.timezone}
							size="lg"
							onclick={() => (openPostId = post.id)}
						/>
					{/each}
				</div>
			{/if}
		</section>
	</main>

	<footer class="flex items-center gap-4 rounded-3xl bg-white/70 px-5 py-3 ring-1 ring-stone-200">
		<p class="w-28 shrink-0 text-lg font-semibold text-stone-600">
			{activeMember ? 'Angemeldet:' : 'Wer bist du?'}
		</p>
		<div class="flex grow gap-4 overflow-x-auto">
			{#each data.members as member (member.id)}
				<button
					type="button"
					class="flex w-32 shrink-0 flex-col items-center gap-1 rounded-2xl p-2 transition-transform active:scale-95 {member.id ===
					activeMember?.id
						? 'bg-teal-100'
						: ''}"
					onclick={() => selectMember(member)}
					data-testid="member-{member.displayName}"
				>
					<Avatar {member} size="lg" />
					<span class="w-full truncate text-base leading-tight font-semibold">
						{member.displayName}
					</span>
				</button>
			{/each}
		</div>
		{#if activeMember}
			<form method="POST" action="?/signOut" {@attach enhanced()}>
				<button
					class="rounded-full bg-white px-5 py-3 text-lg font-semibold shadow ring-1 ring-stone-200 active:bg-stone-100"
				>
					{activeMember.avatar} Abmelden
				</button>
			</form>
		{/if}
	</footer>
</div>

{#if notice || actionError}
	<div
		class="pointer-events-none fixed top-36 left-1/2 z-[60] -translate-x-1/2 rounded-2xl bg-stone-900 px-6 py-4 text-lg text-white shadow-xl"
		role="status"
	>
		{notice ?? actionError}
	</div>
{/if}

{#if composing && activeMember}
	<div
		class="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/60 p-6"
		role="dialog"
		aria-modal="true"
		aria-label="Neue Notiz"
	>
		<form
			method="POST"
			action="?/createPost"
			class="w-[44rem] space-y-5 rounded-3xl bg-white p-8 shadow-2xl"
			{@attach enhanced(() => async ({ result, update }) => {
				await update({ reset: false });
				if (result.type === 'success') composing = false;
			})}
		>
			<div class="flex items-center gap-3">
				<Avatar member={activeMember} size="md" />
				<h2 class="text-2xl font-bold">Neue Notiz von {activeMember.displayName}</h2>
			</div>
			<NoteComposer large />
			<div class="flex justify-end gap-3">
				<button
					type="button"
					class="rounded-full px-6 py-3 text-xl text-stone-600"
					onclick={() => (composing = false)}
				>
					Abbrechen
				</button>
				<button
					class="rounded-full bg-teal-700 px-8 py-3 text-xl font-semibold text-white active:bg-teal-900"
				>
					Anheften
				</button>
			</div>
		</form>
	</div>
{/if}

{#if openPost}
	<div
		class="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/60 p-6"
		role="dialog"
		aria-modal="true"
		aria-label="Notiz"
	>
		<div class="w-[40rem] space-y-5 rounded-3xl bg-white p-8 shadow-2xl">
			<Note post={openPost} timezone={data.family.timezone} size="lg" />
			<div class="flex flex-wrap justify-end gap-3">
				{#if activeMember?.role === 'parent'}
					<form method="POST" action="?/pinPost" {@attach enhanced()}>
						<input type="hidden" name="id" value={openPost.id} />
						<input type="hidden" name="pinned" value={String(!openPost.pinned)} />
						<button class="rounded-full bg-white px-6 py-3 text-xl ring-1 ring-stone-300">
							{openPost.pinned ? 'Lösen' : '📌 Anheften'}
						</button>
					</form>
				{/if}
				{#if canDelete(openPost)}
					<form
						method="POST"
						action="?/deletePost"
						{@attach enhanced(() => async ({ result, update }) => {
							await update({ reset: false });
							if (result.type === 'success') openPostId = null;
						})}
					>
						<input type="hidden" name="id" value={openPost.id} />
						<button
							class="rounded-full bg-white px-6 py-3 text-xl text-rose-700 ring-1 ring-rose-300"
						>
							🗑️ Löschen
						</button>
					</form>
				{:else if !activeMember}
					<p class="mr-auto self-center text-stone-500">Zum Löschen zuerst unten anmelden.</p>
				{/if}
				<button
					type="button"
					class="rounded-full bg-teal-700 px-8 py-3 text-xl font-semibold text-white"
					onclick={() => (openPostId = null)}
				>
					Schließen
				</button>
			</div>
		</div>
	</div>
{/if}

{#if pinMember}
	{#key pinAttempt}
		<PinPad
			member={pinMember}
			error={pinError}
			shake={pinAttempt > 0}
			onclose={() => {
				pinFor = null;
				afterSignIn = null;
			}}
			onresult={(result: { type: string }) => {
				if (result.type === 'success') signedIn();
				else pinAttempt++;
			}}
		/>
	{/key}
{/if}

<!-- Unsichtbare Formulare für automatische Aktionen -->
<form
	bind:this={quickSignInForm}
	method="POST"
	action="?/signIn"
	{@attach enhanced(() => async ({ result, update }) => {
		await update();
		if (result.type === 'success') signedIn();
	})}
	class="hidden"
>
	<input type="hidden" name="memberId" value={quickMemberId} />
</form>
<form
	bind:this={signOutForm}
	method="POST"
	action="?/signOut"
	{@attach enhanced()}
	class="hidden"
></form>
<form
	bind:this={pingForm}
	method="POST"
	action="?/ping"
	{@attach enhanced(
		() =>
			async ({ update }) =>
				update({ reset: false })
	)}
	class="hidden"
></form>
