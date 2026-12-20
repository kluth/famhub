<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import { invalidate } from '$app/navigation';
	import Avatar from '#lib/components/Avatar.svelte';
	import Clock from '#lib/components/Clock.svelte';
	import PinPad from '#lib/components/PinPad.svelte';
	import { greetingFor, hourIn } from '#lib/time.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	/** Nach so viel Inaktivität wird das angemeldete Mitglied automatisch abgemeldet. */
	const IDLE_LOGOUT_MS = 60_000;
	const PING_EVERY_MS = 45_000;
	const REFRESH_EVERY_MS = 60_000;

	let now = $state(new Date());
	let pinFor = $state<string | null>(null);
	let pinAttempt = $state(0);
	let notice = $state<string | null>(null);
	let lastActivity = Date.now();
	let lastPing = Date.now();

	let quickSignInForm: HTMLFormElement;
	let quickMemberId = $state('');
	let signOutForm: HTMLFormElement;
	let pingForm: HTMLFormElement;

	const activeMember = $derived(data.members.find((m) => m.id === data.activeMemberId) ?? null);
	const pinMember = $derived(data.members.find((m) => m.id === pinFor) ?? null);
	const greeting = $derived(greetingFor(hourIn(now, data.family.timezone)));
	const pinError = $derived(
		form && 'error' in form && form.memberId === pinFor ? form.error : null
	);

	$effect(() => {
		const tick = setInterval(() => {
			now = new Date();
			const t = now.getTime();
			if (activeMember) {
				if (t - lastActivity > IDLE_LOGOUT_MS) {
					signOutForm?.requestSubmit();
				} else if (t - lastPing > PING_EVERY_MS && t - lastActivity < PING_EVERY_MS) {
					lastPing = t;
					pingForm?.requestSubmit();
				}
			}
		}, 1000);
		const refresh = setInterval(() => void invalidate('kiosk:data'), REFRESH_EVERY_MS);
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
		setTimeout(() => (notice = null), 4000);
	}

	function selectMember(member: (typeof data.members)[number]) {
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

	const tiles = [
		{ icon: '📅', title: 'Kalender', text: 'Termine der ganzen Familie' },
		{ icon: '✅', title: 'Aufgaben', text: 'Ämtli, Punkte & Belohnungen' },
		{ icon: '🛒', title: 'Einkaufen', text: 'Gemeinsame Einkaufslisten' },
		{ icon: '📌', title: 'Pinnwand', text: 'Nachrichten an alle' }
	];
</script>

<svelte:window onpointerdown={onActivity} onkeydown={onActivity} />

<div class="flex h-full flex-col gap-6 p-8">
	<header class="flex items-start justify-between">
		<div>
			<p class="text-xl font-semibold text-teal-800">{data.family.name}</p>
			<h1 class="mt-2 text-5xl font-bold">
				{greeting}{activeMember ? `, ${activeMember.displayName}` : ''}!
			</h1>
			{#if activeMember}
				<form method="POST" action="?/signOut" {@attach enhanced()} class="mt-4">
					<button
						class="rounded-full bg-white px-5 py-2 text-lg font-semibold shadow ring-1 ring-stone-200 active:bg-stone-100"
					>
						{activeMember.avatar} Abmelden
					</button>
				</form>
			{/if}
		</div>
		<Clock timezone={data.family.timezone} {now} />
	</header>

	<section class="grid grow grid-cols-4 gap-5">
		{#each tiles as tile (tile.title)}
			<div
				class="flex flex-col justify-between rounded-3xl bg-white p-6 shadow-sm ring-1 ring-stone-200"
			>
				<span class="text-6xl">{tile.icon}</span>
				<div>
					<p class="text-2xl font-bold">{tile.title}</p>
					<p class="text-stone-500">{tile.text}</p>
					<p class="mt-3 inline-block rounded-full bg-stone-100 px-3 py-1 text-sm text-stone-500">
						kommt bald
					</p>
				</div>
			</div>
		{/each}
	</section>

	<footer class="rounded-3xl bg-white/70 p-5 ring-1 ring-stone-200">
		<p class="mb-3 text-lg font-semibold text-stone-600">
			{activeMember ? 'Angemeldet:' : 'Wer bist du?'}
		</p>
		<div class="flex gap-6 overflow-x-auto">
			{#each data.members as member (member.id)}
				<button
					type="button"
					class="flex w-28 shrink-0 flex-col items-center gap-2 rounded-2xl p-2 transition-transform active:scale-95 {member.id ===
					activeMember?.id
						? 'bg-teal-100'
						: ''}"
					onclick={() => selectMember(member)}
					data-testid="member-{member.displayName}"
				>
					<Avatar {member} size="lg" />
					<span class="truncate text-lg font-semibold">{member.displayName}</span>
				</button>
			{/each}
		</div>
	</footer>
</div>

{#if notice}
	<div
		class="fixed bottom-8 left-1/2 z-50 -translate-x-1/2 rounded-2xl bg-stone-900 px-6 py-4 text-lg text-white shadow-xl"
		role="status"
	>
		{notice}
	</div>
{/if}

{#if pinMember}
	{#key pinAttempt}
		<PinPad
			member={pinMember}
			error={pinError}
			shake={pinAttempt > 0}
			onclose={() => (pinFor = null)}
			onresult={(result: { type: string }) => {
				if (result.type === 'success') pinFor = null;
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
	{@attach enhanced()}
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
