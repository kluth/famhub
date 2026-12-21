<script lang="ts">
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';

	let { href, label }: { href: string; label: string } = $props();
</script>

<a
	{href}
	class="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-control px-2 text-sm font-semibold text-accent hover:bg-raised"
>
	<ChevronLeft class="size-4" aria-hidden="true" />{label}
</a>
