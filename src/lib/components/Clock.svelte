<script lang="ts">
	let {
		timezone,
		now,
		large = false
	}: {
		timezone: string;
		now: Date;
		/** Startseite: groß wie im Kachel-Entwurf */ large?: boolean;
	} = $props();

	const timeFmt = $derived(
		new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: timezone })
	);
</script>

<p
	class="shrink-0 leading-none font-extrabold tracking-tight tabular-nums {large
		? 'text-[4.75rem]'
		: 'text-6xl'}"
>
	{timeFmt.format(now)}
</p>
