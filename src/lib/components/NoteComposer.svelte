<script lang="ts">
	import {
		EXPIRY_OPTIONS,
		NOTE_COLORS,
		NOTE_STYLES,
		POST_MAX_LENGTH,
		QUICK_EMOJIS
	} from '#lib/notes.js';

	/** Nur die Eingabefelder – das umgebende <form> stellt die Seite bereit. */
	let { large = false }: { large?: boolean } = $props();

	let text = $state('');
	let color = $state<(typeof NOTE_COLORS)[number]>('yellow');
	let expiry = $state<string>('none');
	let textarea: HTMLTextAreaElement;

	export function reset() {
		text = '';
		color = 'yellow';
		expiry = 'none';
	}

	function addEmoji(e: string) {
		text = (text + (text && !text.endsWith(' ') ? ' ' : '') + e).slice(0, POST_MAX_LENGTH);
		textarea?.focus();
	}

	const btn = $derived(large ? 'h-14 min-w-14 text-3xl' : 'h-11 min-w-11 text-xl');
</script>

<div class="space-y-4">
	<div>
		<label class="label {large ? 'text-lg' : ''}" for="note-text">Nachricht</label>
		<textarea
			bind:this={textarea}
			bind:value={text}
			id="note-text"
			name="text"
			rows={large ? 3 : 4}
			maxlength={POST_MAX_LENGTH}
			required
			class="input {large ? 'text-xl' : ''}"
			placeholder="Was möchtest du der Familie sagen?"></textarea>
		<p class="mt-1 text-right text-xs text-muted">{text.length}/{POST_MAX_LENGTH}</p>
	</div>

	<div class="flex flex-wrap gap-2" aria-label="Emojis einfügen">
		{#each QUICK_EMOJIS as e (e)}
			<button
				type="button"
				class="rounded-control border border-line bg-raised active:bg-overlay {btn}"
				onclick={() => addEmoji(e)}
			>
				{e}
			</button>
		{/each}
	</div>

	<fieldset class="flex flex-wrap items-center gap-3">
		<legend class="label {large ? 'text-lg' : ''}">Farbe</legend>
		{#each NOTE_COLORS as c (c)}
			<label
				class="cursor-pointer rounded-full ring-2 ring-offset-4 ring-offset-surface focus-within-ring {NOTE_STYLES[
					c
				].dot} {large ? 'size-12' : 'size-9'} {color === c ? 'ring-fg' : 'ring-transparent'}"
			>
				<input type="radio" name="color" value={c} bind:group={color} class="sr-only" />
				<span class="sr-only">{NOTE_STYLES[c].label}</span>
			</label>
		{/each}
	</fieldset>

	<fieldset>
		<legend class="label {large ? 'text-lg' : ''}">Wie lange?</legend>
		<div class="flex flex-wrap gap-2">
			{#each EXPIRY_OPTIONS as o (o.value)}
				<label class="chip {large ? 'min-h-14 text-lg' : ''}">
					<input
						type="radio"
						name="expiry"
						value={o.value}
						bind:group={expiry}
						class="sr-only"
					/>{o.label}
				</label>
			{/each}
		</div>
	</fieldset>
</div>
