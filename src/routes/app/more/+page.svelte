<script lang="ts">
	import InstallCard from '#lib/components/InstallCard.svelte';
	import Bell from '@lucide/svelte/icons/bell';
	import Bus from '@lucide/svelte/icons/bus';
	import GraduationCap from '@lucide/svelte/icons/graduation-cap';
	import Package from '@lucide/svelte/icons/package';
	import HeartPulse from '@lucide/svelte/icons/heart-pulse';
	import Cake from '@lucide/svelte/icons/cake';
	import Car from '@lucide/svelte/icons/car';
	import ClipboardCheck from '@lucide/svelte/icons/clipboard-check';
	import ScanText from '@lucide/svelte/icons/scan-text';
	import Repeat from '@lucide/svelte/icons/repeat';
	import Images from '@lucide/svelte/icons/images';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Settings from '@lucide/svelte/icons/settings';
	import Sunrise from '@lucide/svelte/icons/sunrise';
	import Tablet from '@lucide/svelte/icons/tablet';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import Users from '@lucide/svelte/icons/users';
	import Utensils from '@lucide/svelte/icons/utensils';
	import UsersRound from '@lucide/svelte/icons/users-round';
	import Gift from '@lucide/svelte/icons/gift';
	import Mic from '@lucide/svelte/icons/mic';
	import Moon from '@lucide/svelte/icons/moon';

	const links = [
		{ href: '/app/members', label: 'Mitglieder', icon: Users, hint: 'Kinder, Eltern, Einladungen' },
		{ href: '/app/devices', label: 'Tablets', icon: Tablet, hint: 'Kiosk-Tablets koppeln' },
		{
			href: '/app/meals',
			label: 'Essensplan',
			icon: Utensils,
			hint: 'Was gibt es diese Woche?'
		},
		{
			href: '/app/morning',
			label: 'Morgen',
			icon: Sunrise,
			hint: 'Losgehzeiten, Fahrplan in Bildern, was mit muss'
		},
		{
			href: '/app/evening',
			label: 'Abendroutine & Ampel',
			icon: Moon,
			hint: 'Abend-Schritte bis zur Schlafenszeit, Aufsteh-Ampel'
		},
		{
			href: '/app/family',
			label: 'Abstimmen & Ausflüge',
			icon: UsersRound,
			hint: 'Gemeinsam entscheiden, Ideen fürs Wochenende'
		},
		{
			href: '/app/wishes',
			label: 'Wunschzettel',
			icon: Gift,
			hint: 'Wünsche und geheime Geschenkideen'
		},
		{
			href: '/app/messages',
			label: 'Sprachnachrichten',
			icon: Mic,
			hint: 'Kurze Nachrichten ans Tablet und zurück'
		},
		{
			href: '/app/school',
			label: 'Stundenplan',
			icon: GraduationCap,
			hint: 'Aus WebUntis, mit Ausfällen und Vertretungen'
		},
		{
			href: '/app/departures',
			label: 'Abfahrten',
			icon: Bus,
			hint: 'Bus und Bahn an euren Haltestellen, mit Fußweg'
		},
		{
			href: '/app/parcels',
			label: 'Pakete',
			icon: Package,
			hint: 'Sendungen verfolgen, Bescheid bei Zustellung'
		},
		{
			href: '/app/health',
			label: 'Gesundheit',
			icon: HeartPulse,
			hint: 'Medikamente, Pollen, Vorsorge, Babysitter'
		},
		{
			href: '/app/turns',
			label: 'Wer ist dran?',
			icon: Repeat,
			hint: 'Vorne sitzen, Geschichte aussuchen – reihum ohne Streit'
		},
		{
			href: '/app/letters',
			label: 'Elternbrief lesen',
			icon: ScanText,
			hint: 'Foto vom Zettel: Termine, Mitbringsel und Fristen übernehmen'
		},
		{
			href: '/app/escort',
			label: 'Bringen & Abholen',
			icon: Car,
			hint: 'Wer bringt, wer holt ab – und wer springt ein'
		},
		{
			href: '/app/deadlines',
			label: 'Fristen',
			icon: ClipboardCheck,
			hint: 'Ausweis, TÜV, Verträge, Zettel unterschreiben'
		},
		{
			href: '/app/countdowns',
			label: 'Besondere Tage',
			icon: Cake,
			hint: 'Geburtstage, Urlaub, Countdowns'
		},
		{
			href: '/app/waste',
			label: 'Müllabfuhr',
			icon: Trash2,
			hint: 'Abfuhrkalender, welche Tonne wann raus muss'
		},
		{
			href: '/app/photos',
			label: 'Fotos & Bildschirmschoner',
			icon: Images,
			hint: 'Diashow am Tablet, Fotos vom Handy oder aus Google Fotos'
		},
		{
			href: '/app/notifications',
			label: 'Mitteilungen',
			icon: Bell,
			hint: 'Push auf Handy oder PC, Erinnerungen'
		},
		{ href: '/app/settings', label: 'Einstellungen', icon: Settings, hint: 'Familie, Ort, Konto' }
	];
</script>

<svelte:head><title>Mehr · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">Mehr</h1>
<InstallCard />
<ul class="divide-y divide-line overflow-hidden card p-0">
	{#each links as link (link.href)}
		<li>
			<a
				href={link.href}
				class="flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-raised"
			>
				<span
					class="flex size-10 shrink-0 items-center justify-center rounded-control bg-raised text-accent"
					aria-hidden="true"
				>
					<link.icon class="size-5" />
				</span>
				<span class="grow">
					<span class="block font-bold">{link.label}</span>
					<span class="block text-sm text-muted">{link.hint}</span>
				</span>
				<ChevronRight class="size-5 text-subtle" aria-hidden="true" />
			</a>
		</li>
	{/each}
</ul>
