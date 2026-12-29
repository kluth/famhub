<script lang="ts">
	import { TEXT_SCALES, type A11yProfile } from '#lib/a11y.js';

	/** Felder des Barrierefreiheitsprofils (P14) – für „Für mich“ und die Mitgliederseite */
	let { profile }: { profile: A11yProfile } = $props();
</script>

<fieldset class="space-y-2">
	<legend class="label">Schriftgröße</legend>
	<div class="flex flex-wrap gap-2">
		{#each TEXT_SCALES as s (s.value)}
			<label class="flex items-center gap-2 rounded-lg border border-line px-3 py-2">
				<input
					type="radio"
					name="textScale"
					value={s.value}
					class="size-5"
					checked={profile.textScale === s.value}
				/>
				<span style="font-size: {s.value}%">{s.label}</span>
			</label>
		{/each}
	</div>
</fieldset>
<label class="flex items-start gap-3">
	<input type="checkbox" name="slowSpeech" class="mt-1 size-5" checked={profile.slowSpeech} />
	<span>
		<span class="font-semibold">Langsamer sprechen</span>
		<span class="block text-sm text-muted">
			Das Tablet spricht ruhiger und zeigt Antworten länger.
		</span>
	</span>
</label>
<label class="flex items-start gap-3">
	<input type="checkbox" name="loudSpeech" class="mt-1 size-5" checked={profile.loudSpeech} />
	<span>
		<span class="font-semibold">Lauter sprechen</span>
		<span class="block text-sm text-muted">Für schlechteres Hören oder eine laute Küche.</span>
	</span>
</label>
