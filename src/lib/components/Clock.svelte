<script lang="ts">
	let { timezone, now }: { timezone: string; now: Date } = $props();

	const timeFmt = $derived(
		new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: timezone })
	);
	const dateFmt = $derived(
		new Intl.DateTimeFormat('de-DE', {
			weekday: 'long',
			day: 'numeric',
			month: 'long',
			timeZone: timezone
		})
	);
</script>

<div class="text-right">
	<p class="text-7xl leading-none font-light tracking-tight tabular-nums">{timeFmt.format(now)}</p>
	<p class="mt-2 text-xl whitespace-nowrap text-muted">{dateFmt.format(now)}</p>
</div>
