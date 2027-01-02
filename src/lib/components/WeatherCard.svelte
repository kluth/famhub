<script lang="ts">
	import type { Weather } from '#lib/server/weather-parse.js';

	let {
		weather,
		locationName,
		variant = 'card',
		simple = false
	}: {
		weather: Weather | null;
		locationName: string | null;
		variant?: 'card' | 'kiosk';
		/** Für Kinder, die noch nicht lesen: Bild, Temperatur und Kleidungs-Tipp, keine Zahlenreihe */
		simple?: boolean;
	} = $props();

	const weekday = (date: string) =>
		new Date(`${date}T12:00:00Z`).toLocaleDateString('de-DE', {
			weekday: 'short',
			timeZone: 'UTC'
		});
</script>

{#if !locationName}
	<p class="text-muted {variant === 'kiosk' ? 'text-lg' : 'text-sm'}">
		Kein Standort für das Wetter gesetzt.
		{#if variant === 'kiosk'}
			<span class="mt-1 block text-base">
				In der App unter Mehr → Einstellungen den Ort eintragen.
			</span>
		{/if}
	</p>
{:else if !weather}
	<p class="text-muted {variant === 'kiosk' ? 'text-lg' : 'text-sm'}">
		Wetter für {locationName} ist gerade nicht verfügbar.
	</p>
{:else if variant === 'kiosk'}
	<div class="space-y-2" data-testid="weather">
		<div class="flex items-center gap-4">
			<span class="text-6xl leading-none" aria-hidden="true">{weather.current.icon}</span>
			<div class="min-w-0">
				<p class="text-5xl leading-none font-light tracking-tight tabular-nums">
					{weather.current.temperature}°
				</p>
				<p class="mt-1 text-lg break-words hyphens-auto text-muted">{weather.current.label}</p>
			</div>
		</div>
		{#if weather.days[0] && !simple}
			<p class="flex flex-wrap gap-x-3 text-lg text-fg">
				<span>
					<span aria-hidden="true">↑</span><span class="sr-only">Höchstens</span>
					{weather.days[0].tempMax}°
					<span aria-hidden="true">↓</span><span class="sr-only">, tiefstens</span>
					{weather.days[0].tempMin}°
				</span>
				{#if weather.days[0].precipitationProbability !== null}
					<span>
						<span class="sr-only">Regenwahrscheinlichkeit</span>
						<span aria-hidden="true">💧</span>
						{weather.days[0].precipitationProbability}%
					</span>
				{/if}
				{#each weather.days.slice(1, 3) as day (day.date)}
					<span class="text-muted">
						{weekday(day.date)} <span aria-hidden="true">{day.icon}</span>
						{day.tempMax}°/{day.tempMin}°
					</span>
				{/each}
			</p>
		{/if}
		{#if weather.hint}
			<p class="font-semibold text-info {simple ? 'text-xl' : 'text-lg'}">{weather.hint}</p>
		{/if}
	</div>
{:else}
	<div class="flex items-center gap-4" data-testid="weather">
		<span class="text-5xl" aria-hidden="true">{weather.current.icon}</span>
		<div class="grow">
			<p class="text-3xl font-light tabular-nums">{weather.current.temperature}°</p>
			<p class="text-sm text-muted">
				{weather.current.label} · gefühlt {weather.current.apparentTemperature}° · {locationName}
			</p>
		</div>
		<ul class="hidden gap-4 text-center text-sm sm:flex">
			{#each weather.days.slice(0, 3) as day (day.date)}
				<li>
					<p class="text-muted">{weekday(day.date)}</p>
					<p class="text-2xl">{day.icon}</p>
					<p>{day.tempMax}° / {day.tempMin}°</p>
				</li>
			{/each}
		</ul>
	</div>
	{#if weather.hint}<p class="mt-3 text-sm font-semibold text-info">{weather.hint}</p>{/if}
{/if}
