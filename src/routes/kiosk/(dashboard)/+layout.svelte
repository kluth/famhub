<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { page, updated } from '$app/state';
	import Avatar from '#lib/components/Avatar.svelte';
	import Clock from '#lib/components/Clock.svelte';
	import PinPad from '#lib/components/PinPad.svelte';
	import VoiceControl from '#lib/components/VoiceControl.svelte';
	import {
		kioskSession,
		setKioskContext,
		type KioskMember,
		type SessionResult
	} from '#lib/kiosk.js';
	import { LiveConnection } from '#lib/live.svelte.js';
	import { greetingFor, hourIn, isNightHour } from '#lib/time.js';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	/** Nach so viel Inaktivität wird das angemeldete Mitglied automatisch abgemeldet. */
	const IDLE_LOGOUT_MS = 60_000;
	/** …und das Tablet kehrt zur Startseite zurück. */
	const IDLE_HOME_MS = 120_000;
	const PING_EVERY_MS = 45_000;
	/** Nachts wird nach so viel Ruhe abgedunkelt */
	const NIGHT_DIM_AFTER_MS = 30_000;
	/** Sicherheitsnetz, falls Live-Updates ausfallen */
	const REFRESH_EVERY_MS = 5 * 60_000;

	const NAV: { href: string; label: string; icon: string; badge?: 'chores' | 'shopping' }[] = [
		{ href: '/kiosk', label: 'Start', icon: '🏠' },
		{ href: '/kiosk/calendar', label: 'Kalender', icon: '📅' },
		{ href: '/kiosk/chores', label: 'Aufgaben', icon: '✅', badge: 'chores' as const },
		{ href: '/kiosk/rewards', label: 'Belohnung', icon: '🎁' },
		{ href: '/kiosk/shopping', label: 'Einkauf', icon: '🛒', badge: 'shopping' as const },
		{ href: '/kiosk/meals', label: 'Essen', icon: '🍽️' }
	];

	let now = $state(new Date());
	let pinFor = $state<string | null>(null);
	let pinAttempt = $state(0);
	let pinError = $state<string | null>(null);
	let notice = $state<string | null>(null);
	let dimmed = $state(false);
	let afterSignIn: (() => void) | null = null;
	let lastActivity = Date.now();
	let lastPing = Date.now();
	let noticeTimer: ReturnType<typeof setTimeout> | undefined;

	const live = new LiveConnection();

	const activeMember = $derived(
		(data.members.find((m) => m.id === data.activeMemberId) as KioskMember | undefined) ?? null
	);
	const pinMember = $derived(data.members.find((m) => m.id === pinFor) ?? null);
	const greeting = $derived(greetingFor(hourIn(now, data.family.timezone)));
	/** Hat die angemeldete Person heute Geburtstag? */
	const birthdayToday = $derived(
		!!activeMember &&
			data.special.some(
				(d) => d.days === 0 && d.kind === 'birthday' && d.memberId === activeMember.id
			)
	);

	function notify(text: string) {
		notice = text;
		clearTimeout(noticeTimer);
		noticeTimer = setTimeout(() => (notice = null), 4000);
	}

	setKioskContext({
		get activeMember() {
			return activeMember;
		},
		withMember(action, prompt = 'Wer bist du? Tippe unten auf dein Bild 👇') {
			if (activeMember) action();
			else {
				afterSignIn = action;
				notify(prompt);
			}
		},
		notify
	});

	$effect(() => live.start());

	$effect(() => {
		const tick = setInterval(() => {
			now = new Date();
			const t = now.getTime();
			const idle = t - lastActivity;
			if (activeMember) {
				if (idle > IDLE_LOGOUT_MS) void signOut();
				else if (t - lastPing > PING_EVERY_MS && idle < PING_EVERY_MS) {
					lastPing = t;
					void kioskSession('PUT');
				}
			}
			dimmed = idle > NIGHT_DIM_AFTER_MS && isNightHour(hourIn(now, data.family.timezone));
			// Neue Version auf dem Server: neu laden, sobald niemand am Tablet ist
			if (updated.current && idle > IDLE_LOGOUT_MS && !activeMember) {
				location.reload();
				return;
			}
			if (idle > IDLE_HOME_MS && page.url.pathname !== '/kiosk') {
				lastActivity = t;
				void goto('/kiosk');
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
		dimmed = false;
	}

	async function signedIn() {
		pinFor = null;
		pinError = null;
		notice = null;
		await invalidateAll();
		const action = afterSignIn;
		afterSignIn = null;
		action?.();
	}

	async function signOut() {
		afterSignIn = null;
		await kioskSession('DELETE');
		await invalidateAll();
	}

	async function selectMember(member: (typeof data.members)[number]) {
		if (member.id === activeMember?.id) return;
		if (member.hasPin) {
			pinFor = member.id;
			pinAttempt = 0;
			pinError = null;
		} else if (member.role === 'child') {
			const result = await kioskSession('POST', { memberId: member.id });
			if (result.ok) await signedIn();
			else notify(result.error ?? 'Anmeldung fehlgeschlagen.');
		} else {
			notify(`${member.displayName}: Bitte zuerst in der App eine PIN festlegen.`);
		}
	}

	function isCurrent(href: string) {
		return href === '/kiosk' ? page.url.pathname === '/kiosk' : page.url.pathname.startsWith(href);
	}
</script>

<!-- Kiosk: kein Zoomen, keine Textauswahl, kein Kontextmenü -->
<svelte:head>
	<meta
		name="viewport"
		content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no"
	/>
</svelte:head>

<svelte:window onpointerdown={onActivity} onkeydown={onActivity} />

<div
	class="flex h-screen overflow-hidden bg-amber-50 text-stone-900 select-none"
	style="touch-action: manipulation;"
	oncontextmenu={(e) => e.preventDefault()}
	role="application"
>
	<nav class="flex w-28 shrink-0 flex-col gap-3 p-4 pr-0" aria-label="Bereiche">
		{#each NAV as item (item.href)}
			<a
				href={item.href}
				class="relative flex flex-col items-center gap-1 rounded-3xl py-4 text-base font-semibold transition-colors active:scale-95 {isCurrent(
					item.href
				)
					? 'bg-teal-700 text-white shadow'
					: 'bg-white/70 text-stone-700 ring-1 ring-stone-200'}"
				aria-current={isCurrent(item.href) ? 'page' : undefined}
			>
				<span class="text-4xl" aria-hidden="true">{item.icon}</span>
				{item.label}
				{#if item.badge && data.badges[item.badge] > 0}
					<span
						class="absolute top-2 right-2 min-w-7 rounded-full bg-rose-600 px-2 text-center text-sm leading-7 text-white"
						data-testid="badge-{item.badge}"
					>
						{data.badges[item.badge]}
					</span>
				{/if}
			</a>
		{/each}
	</nav>

	<div class="flex min-w-0 grow flex-col gap-5 p-6">
		<header class="flex items-start justify-between gap-4">
			<div class="shrink-0">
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
				<h1
					class="mt-1 font-bold whitespace-nowrap {page.url.pathname === '/kiosk'
						? 'text-5xl'
						: 'text-3xl'}"
				>
					{#if birthdayToday && activeMember}
						🎂 Alles Gute, {activeMember.displayName}!
					{:else}
						{greeting}{activeMember ? `, ${activeMember.displayName}` : ''}!
					{/if}
				</h1>
			</div>
			<div class="flex shrink-0 items-start gap-4">
				{#if data.voice.enabled}
					<VoiceControl
						config={data.voice}
						onnavigate={(target: string) => void goto(target)}
						onactivity={onActivity}
						onchanged={() => void invalidateAll()}
					/>
				{/if}
				<Clock timezone={data.family.timezone} {now} />
			</div>
		</header>

		<main class="flex min-h-0 grow flex-col">
			{@render children()}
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
						onclick={() => void selectMember(member)}
						data-testid="member-{member.displayName}"
					>
						<span class="relative">
							<Avatar {member} size="lg" />
							{#if data.points[member.id] !== undefined}
								<span
									class="absolute -right-3 -bottom-1 rounded-full bg-amber-100 px-1.5 text-sm font-bold text-amber-800 ring-2 ring-white"
									data-testid="footer-points-{member.displayName}"
								>
									⭐ {data.points[member.id]}
								</span>
							{/if}
						</span>
						<span class="w-full truncate text-base leading-tight font-semibold">
							{member.displayName}
						</span>
					</button>
				{/each}
			</div>
			{#if activeMember}
				<button
					type="button"
					class="rounded-full bg-white px-5 py-3 text-lg font-semibold shadow ring-1 ring-stone-200 active:bg-stone-100"
					onclick={() => void signOut()}
				>
					{activeMember.avatar} Abmelden
				</button>
			{/if}
		</footer>
	</div>
</div>

{#if dimmed}
	<!-- Nachtmodus: Uhr bleibt lesbar, das erste Antippen weckt nur auf -->
	<div
		class="fixed inset-0 z-[80] bg-black/75 transition-opacity duration-1000"
		data-testid="night-dim"
		aria-hidden="true"
		onpointerdown={(e) => {
			e.preventDefault();
			e.stopPropagation();
			onActivity();
		}}
	></div>
{/if}

{#if notice}
	<div
		class="pointer-events-none fixed top-36 left-1/2 z-[60] -translate-x-1/2 rounded-2xl bg-stone-900 px-6 py-4 text-lg text-white shadow-xl"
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
			onclose={() => {
				pinFor = null;
				afterSignIn = null;
			}}
			onresult={(result: SessionResult) => {
				if (result.ok) void signedIn();
				else {
					pinError = result.error ?? 'Anmeldung fehlgeschlagen.';
					pinAttempt++;
				}
			}}
		/>
	{/key}
{/if}
