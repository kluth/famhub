<script lang="ts">
	let { url, hint }: { url: string; hint?: string } = $props();
	let copied = $state(false);

	async function copy() {
		try {
			await navigator.clipboard.writeText(url);
			copied = true;
			setTimeout(() => (copied = false), 2000);
		} catch {
			// Zwischenablage nicht verfügbar (z. B. ohne HTTPS) – Link kann manuell markiert werden.
		}
	}

	async function share() {
		try {
			await navigator.share({ title: 'FamHub-Einladung', url });
		} catch {
			// abgebrochen
		}
	}
</script>

<div class="space-y-2 alert-success">
	<p class="font-semibold">Einladungslink erstellt – er wird nur jetzt angezeigt:</p>
	<input
		class="input font-mono text-xs"
		readonly
		value={url}
		onfocus={(e) => e.currentTarget.select()}
		data-testid="invite-url"
	/>
	<div class="flex gap-2">
		<button type="button" class="btn-secondary" onclick={copy}>
			{copied ? 'Kopiert ✓' : 'Kopieren'}
		</button>
		{#if typeof navigator !== 'undefined' && 'share' in navigator}
			<button type="button" class="btn-secondary" onclick={share}>Teilen</button>
		{/if}
	</div>
	{#if hint}<p class="text-xs">{hint}</p>{/if}
</div>
