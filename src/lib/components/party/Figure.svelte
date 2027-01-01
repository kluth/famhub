<script lang="ts">
	import { armAngles, figureById, type FigureDef, type Mood } from '#lib/party-figures.js';

	/**
	 * Eine Cartoon-Figur mit Stimmung: jubelt, ist enttäuscht, grübelt, redet oder winkt.
	 * `crop="head"` zeigt nur den Kopf (für Listen und Abzeichen).
	 */
	let {
		figure,
		mood = 'idle',
		size = 160,
		crop = 'full',
		mic = false,
		seed = 0
	}: {
		figure: string | FigureDef;
		mood?: Mood;
		size?: number;
		crop?: 'full' | 'head';
		mic?: boolean;
		seed?: number;
	} = $props();

	const uid = $props.id();
	const f = $derived(typeof figure === 'object' && figure ? figure : figureById(figure));
	const arms = $derived(armAngles(mood));
	const eyeColor = $derived(f.box ? f.accent : '#1d1a2b');
	const viewBox = $derived(crop === 'head' ? '12 -6 96 96' : '0 -34 120 198');
	const width = $derived(crop === 'head' ? size : Math.round((size * 120) / 198));
	const joyful = $derived(mood === 'happy' || mood === 'cheer');
	// Figuren nicht im Gleichtakt wippen lassen
	const offset = $derived(`-${((seed * 0.37) % 2.4).toFixed(2)}s`);
</script>

<svg
	{viewBox}
	width={crop === 'head' ? size : width}
	height={size}
	class="figure mood-{mood}"
	style="--offset: {offset}"
	aria-hidden="true"
>
	<defs>
		<clipPath id="torso-{uid}">
			<path d="M36 90 Q60 80 84 90 L94 154 Q60 162 26 154 Z" />
		</clipPath>
	</defs>
	<g class="whole">
		{#if crop === 'full'}
			{#if f.outfit === 'umhang'}
				<path d="M34 92 L12 160 L108 160 L86 92 Z" fill={f.accent} opacity="0.9" />
			{/if}
		{/if}

		<!-- Haare hinten -->
		{#if f.hair === 'lang'}
			<path d="M22 46 Q22 12 60 12 Q98 12 98 46 L100 102 Q60 112 20 102 Z" fill={f.hairColor} />
		{:else if f.hair === 'locken'}
			<circle cx="60" cy="42" r="40" fill={f.hairColor} />
			<circle cx="26" cy="60" r="15" fill={f.hairColor} />
			<circle cx="94" cy="60" r="15" fill={f.hairColor} />
		{:else if f.hair === 'zopf'}
			<ellipse cx="99" cy="66" rx="9" ry="20" fill={f.hairColor} transform="rotate(-18 99 66)" />
		{:else if f.hair === 'dutt'}
			<circle cx="60" cy="14" r="14" fill={f.hairColor} />
		{/if}

		{#if crop === 'full'}
			<!-- Körper -->
			<ellipse cx="46" cy="160" rx="10" ry="5" fill="#1d1a2b" />
			<ellipse cx="74" cy="160" rx="10" ry="5" fill="#1d1a2b" />
			<path d="M36 90 Q60 80 84 90 L94 154 Q60 162 26 154 Z" fill={f.body} />
			<g clip-path="url(#torso-{uid})">
				{#if f.outfit === 'streifen'}
					{#each [100, 116, 132, 148] as y (y)}
						<rect x="20" {y} width="80" height="7" fill="#ffffff" opacity="0.55" />
					{/each}
				{:else if f.outfit === 'kittel'}
					<path d="M50 86 L60 110 L70 86 Z" fill={f.accent} />
					<path d="M60 110 L60 160" stroke="#c9ced6" stroke-width="2" />
					<rect x="68" y="120" width="12" height="9" rx="2" fill="none" stroke="#c9ced6" />
				{:else if f.outfit === 'reissverschluss'}
					<path d="M60 86 L60 160" stroke="#1d1a2b" stroke-width="2" opacity="0.5" />
					<path d="M48 88 Q60 96 72 88" fill="none" stroke={f.accent} stroke-width="5" />
				{/if}
			</g>
			{#if f.outfit === 'stern'}
				<path
					d="M60 104 L64 114 L75 114 L66 120 L70 131 L60 124 L50 131 L54 120 L45 114 L56 114 Z"
					fill={f.accent}
				/>
			{:else if f.outfit === 'fliege'}
				<path d="M60 92 L47 85 L47 99 Z M60 92 L73 85 L73 99 Z" fill={f.accent} />
				<circle cx="60" cy="92" r="3.5" fill={f.accent} />
			{/if}
		{/if}

		<!-- Kopf -->
		{#if f.box}
			<rect x="26" y="20" width="68" height="64" rx="14" fill={f.skin} />
			<circle cx="26" cy="54" r="5" fill="#6b7b8f" />
			<circle cx="94" cy="54" r="5" fill="#6b7b8f" />
			<rect x="34" y="40" width="52" height="24" rx="8" fill="#1d1a2b" />
		{:else}
			<circle cx="27" cy="57" r="7" fill={f.skin} />
			<circle cx="93" cy="57" r="7" fill={f.skin} />
			<circle cx="60" cy="52" r="34" fill={f.skin} />
			<circle cx="40" cy="65" r="6" fill="#ff7a8a" opacity="0.35" />
			<circle cx="80" cy="65" r="6" fill="#ff7a8a" opacity="0.35" />
		{/if}

		<!-- Haare vorne -->
		{#if f.hair === 'kurz' || f.hair === 'zopf' || f.hair === 'dutt'}
			<path
				d="M26 52 Q24 16 60 16 Q96 16 94 52 Q90 34 74 30 Q60 38 44 30 Q30 34 26 52 Z"
				fill={f.hairColor}
			/>
			{#if f.hair === 'zopf'}
				<circle cx="92" cy="44" r="4" fill={f.accent} />
			{/if}
		{:else if f.hair === 'lang'}
			<path d="M26 50 Q28 16 60 16 Q92 16 94 50 Q80 30 60 32 Q40 30 26 50 Z" fill={f.hairColor} />
		{:else if f.hair === 'locken'}
			{#each [34, 46, 60, 74, 86] as x, i (x)}
				<circle cx={x} cy={i === 0 || i === 4 ? 32 : 22} r="11" fill={f.hairColor} />
			{/each}
		{:else if f.hair === 'seiten'}
			<ellipse cx="29" cy="48" rx="8" ry="13" fill={f.hairColor} />
			<ellipse cx="91" cy="48" rx="8" ry="13" fill={f.hairColor} />
			<ellipse cx="50" cy="28" rx="9" ry="4" fill="#ffffff" opacity="0.5" />
		{:else if f.hair === 'stacheln'}
			<path
				d="M26 50 L22 30 L36 33 L36 14 L50 25 L60 8 L70 25 L84 14 L84 33 L98 30 L94 50 Q84 30 60 30 Q36 30 26 50 Z"
				fill={f.hairColor}
			/>
		{/if}

		<!-- Gesicht -->
		{#if f.face === 'bart'}
			<path
				d="M28 60 Q32 106 60 110 Q88 106 92 60 Q82 80 60 80 Q38 80 28 60 Z"
				fill={f.hairColor}
			/>
		{/if}

		<g class="eyes">
			{#if joyful}
				<path
					d="M42 55 Q48 46 54 55"
					fill="none"
					stroke={eyeColor}
					stroke-width="4"
					stroke-linecap="round"
				/>
				<path
					d="M66 55 Q72 46 78 55"
					fill="none"
					stroke={eyeColor}
					stroke-width="4"
					stroke-linecap="round"
				/>
			{:else if mood === 'sad'}
				<ellipse cx="48" cy="56" rx="3.5" ry="4" fill={eyeColor} />
				<ellipse cx="72" cy="56" rx="3.5" ry="4" fill={eyeColor} />
				<path
					d="M41 47 L54 43 M66 43 L79 47"
					stroke="#1d1a2b"
					stroke-width="3"
					stroke-linecap="round"
				/>
				<path
					d="M44 62 Q43 67 45 69"
					stroke="#6ec3ff"
					stroke-width="3"
					fill="none"
					stroke-linecap="round"
				/>
			{:else if mood === 'think'}
				<ellipse cx="50" cy="50" rx="4" ry="5" fill={eyeColor} />
				<ellipse cx="74" cy="50" rx="4" ry="5" fill={eyeColor} />
				<path
					d="M42 42 L54 42 M66 38 Q72 33 79 38"
					stroke="#1d1a2b"
					stroke-width="3"
					fill="none"
					stroke-linecap="round"
				/>
			{:else}
				<g class="blink">
					<ellipse cx="48" cy="53" rx="4.5" ry="5.5" fill={eyeColor} />
					<ellipse cx="72" cy="53" rx="4.5" ry="5.5" fill={eyeColor} />
					<circle cx="49.5" cy="51" r="1.6" fill="#ffffff" />
					<circle cx="73.5" cy="51" r="1.6" fill="#ffffff" />
				</g>
				{#if mood === 'locked'}
					<path
						d="M41 43 L54 47 M66 47 L79 43"
						stroke="#1d1a2b"
						stroke-width="3"
						stroke-linecap="round"
					/>
				{/if}
			{/if}
		</g>

		{#if joyful}
			<path d="M46 67 Q60 88 74 67 Z" fill="#5a1a2a" />
			<ellipse cx="60" cy="78" rx="6" ry="3.5" fill="#ff7a8a" />
		{:else if mood === 'sad'}
			<path
				d="M50 76 Q60 67 70 76"
				fill="none"
				stroke="#5a1a2a"
				stroke-width="3.5"
				stroke-linecap="round"
			/>
		{:else if mood === 'think'}
			<circle cx="65" cy="73" r="3.5" fill="#5a1a2a" />
		{:else if mood === 'talk'}
			<g class="talking">
				<ellipse cx="60" cy="72" rx="7" ry="6" fill="#5a1a2a" />
			</g>
		{:else if mood === 'locked'}
			<path d="M51 72 L69 71" stroke="#5a1a2a" stroke-width="3.5" stroke-linecap="round" />
		{:else}
			<path
				d="M49 68 Q60 78 71 68"
				fill="none"
				stroke="#5a1a2a"
				stroke-width="3.5"
				stroke-linecap="round"
			/>
		{/if}

		{#if f.face === 'brille'}
			<g fill="#ffffff" fill-opacity="0.18" stroke="#1d1a2b" stroke-width="2.5">
				<circle cx="48" cy="53" r="10" />
				<circle cx="72" cy="53" r="10" />
				<path d="M58 53 L62 53" />
			</g>
		{:else if f.face === 'sonnenbrille'}
			<g fill="#111018">
				<rect x="36" y="45" width="22" height="14" rx="6" />
				<rect x="62" y="45" width="22" height="14" rx="6" />
				<rect x="56" y="48" width="8" height="3" />
			</g>
			<path d="M40 48 L46 48" stroke="#ffffff" stroke-width="2" opacity="0.6" />
		{:else if f.face === 'augenklappe'}
			<path d="M30 38 L94 52" stroke="#1d1a2b" stroke-width="2.5" />
			<ellipse cx="72" cy="53" rx="9" ry="8" fill="#1d1a2b" />
		{:else if f.face === 'schnurrbart'}
			<path d="M45 67 Q53 60 60 65 Q67 60 75 67 Q67 71 60 67.5 Q53 71 45 67 Z" fill={f.hairColor} />
		{/if}

		<!-- Kopfbedeckung -->
		{#if f.hat === 'koch'}
			<circle cx="40" cy="6" r="12" fill="#ffffff" />
			<circle cx="60" cy="-1" r="15" fill="#ffffff" />
			<circle cx="80" cy="6" r="12" fill="#ffffff" />
			<rect x="32" y="8" width="56" height="14" rx="3" fill="#ffffff" stroke="#dfe3ea" />
		{:else if f.hat === 'zauber'}
			<path d="M30 22 L72 -32 L92 22 Z" fill={f.hatColor} />
			<ellipse cx="60" cy="22" rx="40" ry="7" fill={f.hatColor} />
			<path d="M62 -4 L64 1 L69 1 L65 4 L67 9 L62 6 L57 9 L59 4 L55 1 L60 1 Z" fill="#ffd54a" />
			<circle cx="76" cy="10" r="2.5" fill="#ffd54a" />
		{:else if f.hat === 'kappe'}
			<path d="M25 42 Q25 12 60 12 Q95 12 95 42 Z" fill={f.hatColor} />
			<path d="M86 38 Q110 34 113 42 Q100 46 86 44 Z" fill={f.hatColor} />
			<circle cx="60" cy="13" r="3.5" fill={f.accent} />
		{:else if f.hat === 'krone'}
			<path d="M36 26 L37 2 L48 14 L60 -6 L72 14 L83 2 L84 26 Z" fill={f.hatColor} />
			<circle cx="60" cy="18" r="4" fill="#e8455a" />
			<circle cx="46" cy="20" r="3" fill="#2f7de1" />
			<circle cx="74" cy="20" r="3" fill="#2aa35a" />
		{:else if f.hat === 'tuch'}
			<path d="M24 46 Q22 12 60 12 Q98 12 96 46 Q60 30 24 46 Z" fill={f.hatColor} />
			<path d="M94 42 L110 56 L102 60 Z M96 40 L112 40 L104 48 Z" fill={f.hatColor} />
			{#each [[42, 24], [60, 20], [78, 24], [52, 34], [70, 34]] as [x, y] (`${x}-${y}`)}
				<circle cx={x} cy={y} r="2.2" fill="#ffffff" />
			{/each}
		{:else if f.hat === 'kopfhoerer'}
			<path d="M22 56 Q22 6 60 6 Q98 6 98 56" fill="none" stroke={f.hatColor} stroke-width="7" />
			<rect x="14" y="44" width="15" height="24" rx="7" fill={f.accent} />
			<rect x="91" y="44" width="15" height="24" rx="7" fill={f.accent} />
		{:else if f.hat === 'hut'}
			<path d="M36 24 Q36 -2 60 0 Q84 -2 84 24 Z" fill={f.hatColor} />
			<rect x="36" y="16" width="48" height="7" fill={f.accent} />
			<ellipse cx="60" cy="24" rx="40" ry="7" fill={f.hatColor} />
		{:else if f.hat === 'helm'}
			<circle
				cx="60"
				cy="52"
				r="45"
				fill={f.hatColor}
				fill-opacity="0.22"
				stroke="#ffffff"
				stroke-opacity="0.85"
				stroke-width="3"
			/>
			<path
				d="M30 34 Q40 16 58 12"
				fill="none"
				stroke="#ffffff"
				stroke-width="4"
				stroke-linecap="round"
				opacity="0.8"
			/>
		{:else if f.hat === 'antenne'}
			<path d="M60 20 L60 0" stroke="#4a5568" stroke-width="3" />
			<circle cx="60" cy="-4" r="6" fill={f.hatColor} class="beacon" />
		{:else if f.hat === 'stirnband'}
			<path d="M26 38 Q60 26 94 38 L95 47 Q60 35 25 47 Z" fill={f.hatColor} />
		{/if}

		{#if crop === 'full'}
			<!-- Arme -->
			<g transform="translate(38 96)">
				<g class="arm" style="transform: rotate({arms[0]}deg)">
					<rect
						x="-5.5"
						y="0"
						width="11"
						height="34"
						rx="5.5"
						fill={f.body}
						stroke="#000"
						stroke-opacity="0.12"
					/>
					<circle cx="0" cy="38" r="7" fill={f.skin} />
				</g>
			</g>
			<g transform="translate(82 96)">
				<g class="arm {mood === 'wave' ? 'waving' : ''}" style="transform: rotate({arms[1]}deg)">
					<rect
						x="-5.5"
						y="0"
						width="11"
						height="34"
						rx="5.5"
						fill={f.body}
						stroke="#000"
						stroke-opacity="0.12"
					/>
					{#if mic}
						<rect x="-3" y="30" width="6" height="16" rx="2" fill="#2a2a35" />
						<circle cx="0" cy="48" r="6.5" fill="#9aa3b2" />
					{/if}
					<circle cx="0" cy="38" r="7" fill={f.skin} />
				</g>
			</g>
		{/if}
	</g>
</svg>

<style>
	.figure {
		overflow: visible;
		display: block;
	}
	.whole {
		transform-origin: 60px 160px;
		animation: bob 2.4s ease-in-out infinite;
		animation-delay: var(--offset);
	}
	.mood-cheer .whole {
		animation: jump 0.7s cubic-bezier(0.3, 0, 0.5, 1) infinite;
	}
	.mood-happy .whole {
		animation: bounce 1.2s ease-in-out infinite;
	}
	.mood-sad .whole {
		animation: slump 2.6s ease-in-out infinite;
	}
	.mood-locked .whole {
		animation: press 0.35s ease-out both;
	}
	.mood-think .whole {
		animation: sway 3s ease-in-out infinite;
	}
	.arm {
		transform-origin: 0 0;
		transition: transform 0.45s cubic-bezier(0.3, 1.5, 0.5, 1);
	}
	.waving {
		animation: wave 0.9s ease-in-out infinite alternate;
	}
	.blink {
		transform-origin: 60px 53px;
		animation: blink 4.2s infinite;
		animation-delay: var(--offset);
	}
	.talking {
		transform-origin: 60px 70px;
		animation: talk 0.22s ease-in-out infinite alternate;
	}
	.beacon {
		animation: beacon 1s steps(2) infinite;
	}
	@keyframes bob {
		0%,
		100% {
			transform: translateY(0);
		}
		50% {
			transform: translateY(-2px);
		}
	}
	@keyframes jump {
		0%,
		100% {
			transform: translateY(0) scale(1.03, 0.97);
		}
		45% {
			transform: translateY(-16px) scale(0.98, 1.03);
		}
	}
	@keyframes bounce {
		0%,
		100% {
			transform: translateY(0);
		}
		50% {
			transform: translateY(-6px);
		}
	}
	@keyframes slump {
		0%,
		100% {
			transform: translateY(5px) rotate(-3deg);
		}
		50% {
			transform: translateY(6px) rotate(2deg);
		}
	}
	@keyframes press {
		0% {
			transform: translateY(0);
		}
		50% {
			transform: translateY(5px) scale(1.03, 0.95);
		}
		100% {
			transform: translateY(2px);
		}
	}
	@keyframes sway {
		0%,
		100% {
			transform: rotate(-2deg);
		}
		50% {
			transform: rotate(2deg);
		}
	}
	@keyframes wave {
		from {
			transform: rotate(-135deg);
		}
		to {
			transform: rotate(-170deg);
		}
	}
	@keyframes blink {
		0%,
		94%,
		100% {
			transform: scaleY(1);
		}
		96% {
			transform: scaleY(0.1);
		}
	}
	@keyframes talk {
		from {
			transform: scaleY(0.35);
		}
		to {
			transform: scaleY(1.1);
		}
	}
	@keyframes beacon {
		50% {
			opacity: 0.35;
		}
	}
</style>
