<script lang="ts">
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<!-- Kiosk: kein Zoomen, keine Textauswahl, kein Kontextmenü -->
<svelte:head>
	<meta
		name="viewport"
		content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no"
	/>
</svelte:head>

<div
	class="h-screen overflow-hidden bg-amber-50 text-stone-900 select-none"
	style="touch-action: manipulation;"
	oncontextmenu={(e) => e.preventDefault()}
	role="application"
>
	{@render children()}
</div>
