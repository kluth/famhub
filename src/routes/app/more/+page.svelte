<script lang="ts">
	import InstallCard from '#lib/components/InstallCard.svelte';
	import { page } from '$app/state';
	import { mayOpen } from '#lib/roles.js';
	import Bell from '@lucide/svelte/icons/bell';
	import Zap from '@lucide/svelte/icons/zap';
	import Ticket from '@lucide/svelte/icons/ticket';
	import Megaphone from '@lucide/svelte/icons/megaphone';
	import Tv from '@lucide/svelte/icons/tv';
	import Lightbulb from '@lucide/svelte/icons/lightbulb';
	import BedDouble from '@lucide/svelte/icons/bed-double';
	import Scale from '@lucide/svelte/icons/scale';
	import CalendarHeart from '@lucide/svelte/icons/calendar-heart';
	import Receipt from '@lucide/svelte/icons/receipt';
	import Timer from '@lucide/svelte/icons/timer';
	import Link2 from '@lucide/svelte/icons/link-2';
	import Signature from '@lucide/svelte/icons/signature';
	import ShoppingBag from '@lucide/svelte/icons/shopping-bag';
	import BookOpen from '@lucide/svelte/icons/book-open';
	import NotebookPen from '@lucide/svelte/icons/notebook-pen';
	import School from '@lucide/svelte/icons/school';
	import MessageCircleQuestion from '@lucide/svelte/icons/message-circle-question';
	import Heart from '@lucide/svelte/icons/heart';
	import HandHeart from '@lucide/svelte/icons/hand-heart';
	import PawPrint from '@lucide/svelte/icons/paw-print';
	import Handshake from '@lucide/svelte/icons/handshake';
	import Bus from '@lucide/svelte/icons/bus';
	import TreePalm from '@lucide/svelte/icons/tree-palm';
	import GraduationCap from '@lucide/svelte/icons/graduation-cap';
	import Trophy from '@lucide/svelte/icons/trophy';
	import Shirt from '@lucide/svelte/icons/shirt';
	import Package from '@lucide/svelte/icons/package';
	import HeartPulse from '@lucide/svelte/icons/heart-pulse';
	import Cake from '@lucide/svelte/icons/cake';
	import Car from '@lucide/svelte/icons/car';
	import ClipboardCheck from '@lucide/svelte/icons/clipboard-check';
	import Wallet from '@lucide/svelte/icons/wallet';
	import ScanText from '@lucide/svelte/icons/scan-text';
	import Repeat from '@lucide/svelte/icons/repeat';
	import Images from '@lucide/svelte/icons/images';
	import Sparkles from '@lucide/svelte/icons/sparkles';
	import History from '@lucide/svelte/icons/history';
	import ListChecks from '@lucide/svelte/icons/list-checks';
	import Luggage from '@lucide/svelte/icons/luggage';
	import Siren from '@lucide/svelte/icons/siren';
	import Clock8 from '@lucide/svelte/icons/clock-8';
	import PartyPopper from '@lucide/svelte/icons/party-popper';
	import ScrollText from '@lucide/svelte/icons/scroll-text';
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
	import Search from '@lucide/svelte/icons/search';

	type Link = {
		href: string;
		label: string;
		icon: typeof Users;
		hint: string;
		/** Weitere Suchwörter, die nicht im Hinweis stehen */
		keys?: string;
	};

	/** Gruppiert nach Anlass; innerhalb der Gruppe das Häufigste zuerst */
	const groups: { title: string; links: Link[] }[] = [
		{
			title: 'Alltag',
			links: [
				{
					href: '/app/escort',
					label: 'Bringen & Abholen',
					icon: Car,
					hint: 'Wer bringt, wer holt ab, wer springt ein',
					keys: 'kita schule fahren'
				},
				{
					href: '/app/care',
					label: 'Ferienbetreuung',
					icon: TreePalm,
					hint: 'Wer passt in den Ferien auf? Oma per Link fragen',
					keys: 'ferien betreuung oma hort urlaub'
				},
				{
					href: '/app/meals',
					label: 'Essensplan',
					icon: Utensils,
					hint: 'Was gibt es diese Woche?',
					keys: 'kochen rezepte mittag abendessen'
				},
				{
					href: '/app/turns',
					label: 'Wer ist dran?',
					icon: Repeat,
					hint: 'Vorne sitzen, Geschichte aussuchen, reihum',
					keys: 'streit reihenfolge'
				},
				{
					href: '/app/waste',
					label: 'Müllabfuhr',
					icon: Trash2,
					hint: 'Welche Tonne wann raus muss',
					keys: 'abfall tonne'
				},
				{
					href: '/app/morning',
					label: 'Morgen',
					icon: Sunrise,
					hint: 'Losgehzeiten, Fahrplan in Bildern, Mitnehmen',
					keys: 'routine schule kita aufbruch'
				},
				{
					href: '/app/evening',
					label: 'Abendroutine & Ampel',
					icon: Moon,
					hint: 'Schritte bis zur Schlafenszeit, Aufsteh-Ampel',
					keys: 'schlafen nacht bett'
				}
			]
		},
		{
			title: 'Familie',
			links: [
				{
					href: '/app/ich',
					label: 'Für mich',
					icon: Heart,
					hint: 'Schwerer Tag, Erkennung am Tablet, allein zu Hause, Punkte',
					keys: 'ich selbst traurig kummer gesicht vergessen allein punkte ausblenden'
				},
				{
					href: '/app/lernheft',
					label: 'Lernheft',
					icon: NotebookPen,
					hint: 'Noten und Lernnotizen – privat, selbst geteilt',
					keys: 'noten schule arbeit test klassenarbeit schnitt lernen'
				},
				{
					href: '/app/freunde',
					label: 'Freunde',
					icon: Handshake,
					hint: 'Freunde mit Eltern-Kontakt, Verabredungen',
					keys: 'verabredung spielen playdate freundin besuch'
				},
				{
					href: '/app/messages',
					label: 'Sprachnachrichten',
					icon: Mic,
					hint: 'Kurze Nachrichten ans Tablet und zurück',
					keys: 'audio aufnehmen'
				},
				{
					href: '/app/family',
					label: 'Abstimmen & Ausflüge',
					icon: UsersRound,
					hint: 'Gemeinsam entscheiden, Ideen fürs Wochenende',
					keys: 'umfrage ausflug'
				},
				{
					href: '/app/wishes',
					label: 'Wunschzettel',
					icon: Gift,
					hint: 'Wünsche und geheime Geschenkideen',
					keys: 'geschenk weihnachten geburtstag'
				},
				{
					href: '/app/ueberraschungen',
					label: 'Überraschungen',
					icon: PartyPopper,
					hint: 'Geschenke, Adventskalender, Wichteln, Schatzsuche',
					keys: 'geschenk planer advent wichteln ostern ostereier schatzsuche überraschung'
				},
				{
					href: '/app/countdowns',
					label: 'Besondere Tage',
					icon: Cake,
					hint: 'Geburtstage, Urlaub, Countdowns',
					keys: 'ferien'
				},
				{
					href: '/app/photos',
					label: 'Fotos & Bildschirmschoner',
					icon: Images,
					hint: 'Diashow am Tablet, Fotos vom Handy',
					keys: 'bilder google'
				},
				{
					href: '/app/protokoll',
					label: 'Änderungsprotokoll',
					icon: History,
					hint: 'Wer hat was geändert – und zurücknehmen',
					keys: 'protokoll verlauf rückgängig zurück änderungen papierkorb'
				},
				{
					href: '/app/regeln',
					label: 'Familienregeln',
					icon: ScrollText,
					hint: 'Süßes, Medien, Bettzeit – und die Strichliste',
					keys: 'regel regeln regelbuch strichliste'
				},
				{
					href: '/app/durchsicht',
					label: 'Durchsicht',
					icon: ListChecks,
					hint: 'Alters-Check zum Geburtstag, Ungenutztes aufräumen',
					keys: 'aufräumen archiv alter geburtstag schlafenszeit monat'
				},
				{
					href: '/app/notfall',
					label: 'Notfall-Betreuung',
					icon: Siren,
					hint: 'Mehrere auf einmal fragen – die erste Zusage gewinnt',
					keys: 'notfall betreuung babysitter kita zu streik krank aufpassen'
				},
				{
					href: '/app/schicht',
					label: 'Schichtdienst',
					icon: Clock8,
					hint: 'Schichtmuster, Konflikte beim Bringen, Tagschlaf-Ruhe',
					keys: 'schicht dienstplan frühdienst spätdienst nachtdienst tagschlaf'
				},
				{
					href: '/app/verreist',
					label: 'Wir sind verreist',
					icon: Luggage,
					hint: 'Tablet schützen, alles ruht, Rückkehr-Korb, Willkommen zurück',
					keys: 'urlaub reise verreist weg ferien koffer'
				},
				{
					href: '/app/uebergabe',
					label: 'Übergabe & Haussitter',
					icon: Handshake,
					hint: 'Briefing für Oma oder Babysitter, Link für die Nachbarin',
					keys: 'oma babysitter vertretung nachbarin haussitter urlaub verreist blumen'
				},
				{
					href: '/app/rueckblick',
					label: 'Jahresrückblick',
					icon: Sparkles,
					hint: 'Euer Jahr in Zahlen und gemerkten Momenten',
					keys: 'silvester jahr erinnerungen'
				}
			]
		},
		{
			title: 'Erledigen',
			links: [
				{
					href: '/app/health',
					label: 'Gesundheit',
					icon: HeartPulse,
					hint: 'Medikamente, Pollen, Vorsorge, Babysitter',
					keys: 'arzt impfung u-untersuchung allergie notfall'
				},
				{
					href: '/app/health/angehoerige',
					label: 'Angehörige pflegen',
					icon: HandHeart,
					hint: 'Oma & Co.: Fahrdienst, Pflegekasse, Pflegetagebuch',
					keys: 'oma opa pflege pflegegrad pflegekasse fahrdienst gefährdet'
				},
				{
					href: '/app/tiere',
					label: 'Haustiere',
					icon: PawPrint,
					hint: 'Füttern, Gassi, Impfungen, Tierarzt, Tiersitter',
					keys: 'hund katze tier tierarzt gassi futter tiersitter'
				},
				{
					href: '/app/deadlines',
					label: 'Fristen',
					icon: ClipboardCheck,
					hint: 'Ausweis, TÜV, Verträge, Zettel unterschreiben',
					keys: 'reisepass kündigen'
				},
				{
					href: '/app/haushalt',
					label: 'Haushaltsbuch',
					icon: Wallet,
					hint: 'Ausgaben, Budget, Rechnungen, Geräte & Garantie',
					keys: 'geld euro kosten rechnung garantie kassenzettel einkauf'
				},
				{
					href: '/app/letters',
					label: 'Elternbrief lesen',
					icon: ScanText,
					hint: 'Foto vom Zettel oder Klassenchat: Termine und Fristen übernehmen',
					keys: 'schule kita mitbringen scannen whatsapp klassenchat'
				},
				{
					href: '/app/schule',
					label: 'Schulakte',
					icon: GraduationCap,
					hint: 'Je Kind und Schuljahr: Lehrkräfte, Elternvertreter, Regeln, Kosten, Notizen',
					keys: 'schule klasse lehrerin lehrer elternabend elternvertreter klassenkasse'
				},
				{
					href: '/app/kurse',
					label: 'Kurse & Mensa',
					icon: Trophy,
					hint: 'Vereine und Kurse mit Block-Ende, Mensa-Guthaben, Üben fürs Instrument',
					keys: 'kurs verein training schwimmen fussball musikschule mensa mittagessen guthaben ueben instrument klavier'
				},
				{
					href: '/app/steuer',
					label: 'Steuer-Mappe',
					icon: Receipt,
					hint: 'Belege je Jahr, was fehlt noch, Frist 31. Juli',
					keys: 'steuer steuererklärung belege lohnsteuer finanzamt mappe quittung'
				},
				{
					href: '/app/babysitter-stunden',
					label: 'Babysitter-Stunden',
					icon: Timer,
					hint: 'Stundenkonto, Monatssumme, Quittung',
					keys: 'babysitter stunden stundenkonto quittung lohn betreuung'
				},
				{
					href: '/app/vertraege',
					label: 'Verträge',
					icon: Signature,
					hint: 'Vereine, Abos, Versicherungen: Beitrag und Kündigungsfrist',
					keys: 'vertrag vertraege abo mitgliedschaft verein versicherung kuendigen kuendigungsfrist beitrag'
				},
				{
					href: '/app/anschaffungen',
					label: 'Anschaffungen',
					icon: ShoppingBag,
					hint: 'Größere Käufe: bis zu 3 Modelle im Preisvergleich, Pakete, Zweck und wann es sich rechnet',
					keys: 'anschaffung anschaffungen kaufen preis preisvergleich angebot waschmaschine nas festplatte paket amortisation sparen abo'
				},
				{
					href: '/app/fotokalender',
					label: 'Fotokalender',
					icon: CalendarHeart,
					hint: 'Je Monat ein Foto per Daumen wählen, Kalender drucken',
					keys: 'fotokalender kalender fotos drucken geschenk oma daumen monat'
				},
				{
					href: '/app/meilensteine',
					label: 'Meilensteine',
					icon: Trophy,
					hint: 'Erfolge-Wand je Kind und Monatsrückblick',
					keys: 'meilenstein erfolge wand geschafft seepferdchen rueckblick monat stolz'
				},
				{
					href: '/app/listen-link',
					label: 'Listen per Link',
					icon: Link2,
					hint: 'Wer bringt was? Fahrgemeinschaft – mit anderen Familien teilen',
					keys: 'liste link teilen wer bringt was fahrgemeinschaft klassenfest mitbringen nachbarn'
				},
				{
					href: '/app/anlaesse',
					label: 'Anlässe von anderen',
					icon: Gift,
					hint: 'Kindergeburtstag bei Freunden, Einschulung: Geschenk, Budget, Zusage',
					keys: 'einladung kindergeburtstag geschenk zusage einschulung anlass freunde'
				},
				{
					href: '/app/belastung',
					label: 'Wer trägt was?',
					icon: Scale,
					hint: 'Termine, Fahrten und Fristen je Elternteil – mit Vorschlag zum Verteilen',
					keys: 'belastung verteilen ueberlastung fahrten termine eltern fair'
				},
				{
					href: '/app/uebernachtung',
					label: 'Übernachtungen',
					icon: BedDouble,
					hint: 'Besuch: wer schläft wann wo, Bett beziehen',
					keys: 'besuch gaeste schlafen bett gaestezimmer uebernachten schlafplatz'
				},
				{
					href: '/app/ideen',
					label: 'Ideen-Glas',
					icon: Lightbulb,
					hint: 'Gegen Langeweile: Ideen nach Wetter und Alter, am Tablet mit „Mir ist langweilig“',
					keys: 'langeweile langweilig ideen spielen beschaeftigung ideenglas'
				},
				{
					href: '/app/durchsage',
					label: 'Durchsage',
					icon: Megaphone,
					hint: '„Essen ist fertig!“ vom Handy aufs Tablet, Gong, Kerzen-Wächter',
					keys: 'durchsage ansage gong rufen essen fertig kerzen advent waechter'
				},
				{
					href: '/app/fernbedienung',
					label: 'Fernbedienung',
					icon: Tv,
					hint: 'Fernseher oder Tablet vom Handy steuern: Pfeile, Bereiche, sprechen',
					keys: 'fernbedienung fernseher tv urlaub ferienwohnung steuern handy pfeile'
				},
				{
					href: '/app/feste',
					label: 'Feste',
					icon: PartyPopper,
					hint: 'Geburtstagsfeier: Gäste mit Zusage-Link, Allergien, Abholer, Mitgebsel, Ablauf',
					keys: 'geburtstag party feier kindergeburtstag einladung gaeste mitgebsel'
				},
				{
					href: '/app/hausaufgaben',
					label: 'Hausaufgaben & Arbeiten',
					icon: NotebookPen,
					hint: 'Je Kind, mit Countdown und Lernplan – auch vom Wochenplan-Foto',
					keys: 'hausaufgaben klassenarbeit arbeit test probe schulaufgabe lernplan wochenplan schule'
				},
				{
					href: '/app/schulwechsel',
					label: 'Schulwechsel',
					icon: School,
					hint: 'Schulen vergleichen: Schulweg, Tag der offenen Tür, Anmeldefrist, Checkliste',
					keys: 'schulwechsel weiterfuehrende schule gymnasium anmeldung offene tuer schulweg'
				},
				{
					href: '/app/routinen',
					label: 'Eigene Routinen',
					icon: Zap,
					hint: 'Ein Satz, viele Schritte: „Wir haben verschlafen!“',
					keys: 'routine routinen ablauf automatik bausteine verschlafen notfall schnell szene'
				},
				{
					href: '/app/sprachbefehle',
					label: 'Sprachbefehle',
					icon: Mic,
					hint: 'Alles, was das Tablet per Sprache kann – eigene und KI-Wörter',
					keys: 'sprache sprachbefehle befehle sagen mikrofon alexa wakeword stimme'
				},
				{
					href: '/app/themen',
					label: 'Was beschäftigt …?',
					icon: MessageCircleQuestion,
					hint: 'Themen aus den Wissensfragen am Tablet – je Kind einschaltbar',
					keys: 'themen fragen wissensfragen interessen beschaeftigt neugier'
				},
				{
					href: '/app/lernen',
					label: 'Lernen',
					icon: BookOpen,
					hint: 'Lernwörter, Diktat und Einmaleins fürs Tablet',
					keys: 'lernen lernwoerter diktat einmaleins ueben hausaufgaben schule rechnen'
				},
				{
					href: '/app/gutscheine',
					label: 'Gutscheine',
					icon: Ticket,
					hint: 'Geschenkte Gutscheine mit Ablaufdatum und Erinnerung',
					keys: 'gutschein geschenk kino oma einloesen ablauf gueltig'
				},
				{
					href: '/app/groessen',
					label: 'Kleidergrößen',
					icon: Shirt,
					hint: 'Kleidung, Schuhe, Mütze je Kind mit Verlauf – auch für Oma',
					keys: 'groesse schuhgroesse kleidung schuhe hose muetze geschenk'
				},
				{
					href: '/app/parcels',
					label: 'Pakete',
					icon: Package,
					hint: 'Sendungen verfolgen, Bescheid bei Zustellung',
					keys: 'dhl hermes dpd post lieferung'
				}
			]
		},
		{
			title: 'Schule & Unterwegs',
			links: [
				{
					href: '/app/school',
					label: 'Stundenplan',
					icon: GraduationCap,
					hint: 'Aus WebUntis, mit Ausfällen und Vertretungen',
					keys: 'schule untis vertretung'
				},
				{
					href: '/app/departures',
					label: 'Abfahrten',
					icon: Bus,
					hint: 'Bus und Bahn an euren Haltestellen',
					keys: 'öpnv haltestelle zug'
				}
			]
		},
		{
			title: 'Einrichten',
			links: [
				{
					href: '/app/members',
					label: 'Mitglieder',
					icon: Users,
					hint: 'Kinder, Eltern, Einladungen',
					keys: 'pin profil'
				},
				{
					href: '/app/devices',
					label: 'Tablets & Fernseher',
					icon: Tablet,
					hint: 'Kiosk-Tablets koppeln, Fernseher im Urlaub auf Zeit',
					keys: 'gerät kiosk fernseher tv urlaub ferienwohnung koppeln'
				},
				{
					href: '/app/notifications',
					label: 'Mitteilungen',
					icon: Bell,
					hint: 'Push auf Handy oder PC, Erinnerungen',
					keys: 'benachrichtigung'
				},
				{
					href: '/app/settings',
					label: 'Einstellungen',
					icon: Settings,
					hint: 'Familie, Ort, Konto',
					keys: 'passwort sprache schlüssel bundesland'
				}
			]
		}
	];

	let query = $state('');
	const role = $derived((page.data.member as { role?: string } | null)?.role ?? 'parent');
	const needle = $derived(query.trim().toLocaleLowerCase('de'));

	function matches(link: Link) {
		if (!needle) return true;
		return `${link.label} ${link.hint} ${link.keys ?? ''}`.toLocaleLowerCase('de').includes(needle);
	}

	const shown = $derived(
		groups
			.map((g) => ({
				...g,
				// Gäste und Kinder mit eigenem Handy sehen nur, was sie öffnen dürfen
				links: g.links.filter((l) => mayOpen(role, l.href) && matches(l))
			}))
			.filter((g) => g.links.length > 0)
	);
</script>

<svelte:head><title>Mehr · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">Mehr</h1>
<InstallCard />

<search>
	<label class="sr-only" for="more-search">Bereich suchen</label>
	<div class="relative">
		<Search
			class="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-subtle"
			aria-hidden="true"
		/>
		<input
			class="input pl-10"
			id="more-search"
			type="search"
			enterkeyhint="search"
			autocomplete="off"
			placeholder="Bereich suchen, z. B. Impfung"
			bind:value={query}
		/>
	</div>
</search>

{#each shown as group (group.title)}
	<section aria-labelledby="more-{group.title}">
		<h2 id="more-{group.title}" class="mb-2 px-1 eyebrow">{group.title}</h2>
		<!-- Kacheln ohne Beschreibung: das Suchfeld findet auch Wörter aus der Beschreibung -->
		<ul class="grid grid-cols-3 gap-2 sm:grid-cols-4">
			{#each group.links as link (link.href)}
				<li>
					<a
						href={link.href}
						title={link.hint}
						class="flex h-full min-h-24 flex-col items-center justify-center gap-2 rounded-card border border-line bg-surface px-1 py-3 text-center text-sm leading-tight font-semibold transition-colors hover:bg-raised active:bg-raised"
					>
						<span
							class="flex size-10 shrink-0 items-center justify-center rounded-control bg-raised text-accent"
							aria-hidden="true"
						>
							<link.icon class="size-5" />
						</span>
						<span class="break-words hyphens-auto">{link.label}</span>
					</a>
				</li>
			{/each}
		</ul>
	</section>
{:else}
	<div class="card text-center" role="status">
		<p class="font-semibold">Nichts gefunden für „{query.trim()}“.</p>
		<p class="mt-1 text-sm text-muted">Ein anderes Wort probieren, z. B. „Schule“ oder „Arzt“.</p>
		<button type="button" class="mt-3 btn-secondary" onclick={() => (query = '')}>
			Suche leeren
		</button>
	</div>
{/each}
