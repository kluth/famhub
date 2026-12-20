<script lang="ts">
	import type { Weather } from '#lib/server/weather-parse.js';

	let {
		weather,
		locationName,
		variant = 'card'
	}: {
		weather: Weather | null;
		locationName: string | null;
		variant?: 'card' | 'kiosk';
	} = $props();

	const weekday = (date: string) =>
		new Date(`${date}T12:00:00Z`).toLocaleDateString('de-DE', {
			weekday: 'short',
			timeZone: 'UTC'
		});
</script>

{#if !locationName}
	<p class="text-stone-500 {variant === 'kiosk' ? 'text-lg' : 'text-sm'}">
		Kein Standort für das Wetter gesetzt.
	</p>
{:else if !weather}
	<p class="text-stone-500 {variant === 'kiosk' ? 'text-lg' : 'text-sm'}">
		Wetter für {locationName} ist gerade nicht verfügbar.
	</p>
{:else if variant === 'kiosk'}
	<div class="space-y-3" data-testid="weather">
		<div class="flex items-center gap-4">
			<span class="text-7xl leading-none">{weather.current.icon}</span>
			<div>
				<p class="text-5xl font-bold tabular-nums">{weather.current.temperature}°</p>
				<p class="text-lg text-stone-600">{weather.current.label}</p>
			</div>
		</div>
		{#if weather.days[0]}
			<p class="text-lg text-stone-700">
				↑ {weather.days[0].tempMax}° ↓ {weather.days[0].tempMin}°
				{#if weather.days[0].precipitationProbability !== null}
					· 💧 {weather.days[0].precipitationProbability}%
				{/if}
			</p>
		{/if}
		{#if weather.hint}
			<p class="rounded-xl bg-teal-50 px-3 py-2 text-lg font-medium text-teal-900">
				{weather.hint}
			</p>
		{/if}
		<p class="flex gap-6 text-lg text-stone-600">
			{#each weather.days.slice(1, 3) as day (day.date)}
				<span>{weekday(day.date)} {day.icon} {day.tempMax}°/{day.tempMin}°</span>
			{/each}
		</p>
	</div>
{:else}
	<div class="flex items-center gap-4" data-testid="weather">
		<span class="text-5xl">{weather.current.icon}</span>
		<div class="grow">
			<p class="text-3xl font-bold">{weather.current.temperature}°</p>
			<p class="text-sm text-stone-600">
				{weather.current.label} · gefühlt {weather.current.apparentTemperature}° · {locationName}
			</p>
		</div>
		<ul class="hidden gap-4 text-center text-sm sm:flex">
			{#each weather.days as day (day.date)}
				<li>
					<p class="text-stone-500">{weekday(day.date)}</p>
					<p class="text-2xl">{day.icon}</p>
					<p>{day.tempMax}° / {day.tempMin}°</p>
				</li>
			{/each}
		</ul>
	</div>
	{#if weather.hint}<p class="mt-3 text-sm font-medium text-teal-800">{weather.hint}</p>{/if}
{/if}
