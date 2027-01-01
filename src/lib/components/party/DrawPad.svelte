<script lang="ts">
	import { INK } from '#lib/spieleabend.js';

	/**
	 * Malfläche am Handy: zeichnet sofort auf dem Gerät und schickt die Punkte gebündelt
	 * (alle 100 ms) an den Server. Weiß ist der Radiergummi.
	 */
	let {
		strokes = [],
		send
	}: {
		strokes?: { id: number; c: number; w: number; p: number[] }[];
		send: (body: Record<string, unknown>) => void;
	} = $props();

	let canvas = $state<HTMLCanvasElement | null>(null);
	let color = $state(0);
	let thick = $state(false);
	let local: { id: number; c: number; w: number; p: number[] }[] = [];
	let current: { id: number; c: number; w: number; p: number[] } | null = null;
	let pending: number[] = [];
	let seq = Date.now() % 100000;
	let loaded = false;

	const width = (s: { c: number; w: number }) => (s.c === INK.length - 1 ? 60 : s.w ? 24 : 9);

	function redraw() {
		const c = canvas;
		const ctx = c?.getContext('2d');
		if (!c || !ctx) return;
		const k = c.width / 1000;
		ctx.fillStyle = '#ffffff';
		ctx.fillRect(0, 0, c.width, c.height);
		ctx.lineCap = 'round';
		ctx.lineJoin = 'round';
		for (const s of local) {
			ctx.strokeStyle = INK[s.c];
			ctx.lineWidth = width(s) * k;
			ctx.beginPath();
			ctx.moveTo(s.p[0] * k, s.p[1] * k);
			for (let i = 2; i < s.p.length; i += 2) ctx.lineTo(s.p[i] * k, s.p[i + 1] * k);
			if (s.p.length === 2) ctx.lineTo(s.p[0] * k + 0.1, s.p[1] * k);
			ctx.stroke();
		}
	}

	$effect(() => {
		const c = canvas;
		if (!c) return;
		const size = () => {
			const px = Math.round(c.clientWidth * (window.devicePixelRatio || 1));
			c.width = px;
			c.height = px;
			redraw();
		};
		// Nach Neuladen: die Zeichnung vom Server übernehmen
		if (!loaded) {
			local = strokes.map((s) => ({ ...s, p: [...s.p] }));
			loaded = true;
		}
		size();
		window.addEventListener('resize', size);
		const flush = setInterval(() => {
			if (!current || !pending.length) return;
			send({ type: 'draw', op: 'line', id: current.id, c: current.c, w: current.w, p: pending });
			pending = [];
		}, 100);
		return () => {
			window.removeEventListener('resize', size);
			clearInterval(flush);
		};
	});

	function point(e: PointerEvent): [number, number] {
		const rect = canvas!.getBoundingClientRect();
		return [
			Math.round(((e.clientX - rect.left) / rect.width) * 1000),
			Math.round(((e.clientY - rect.top) / rect.height) * 1000)
		];
	}

	function down(e: PointerEvent) {
		e.preventDefault();
		canvas?.setPointerCapture(e.pointerId);
		const [x, y] = point(e);
		current = { id: ++seq, c: color, w: thick ? 1 : 0, p: [x, y] };
		local.push(current);
		pending = [x, y];
		redraw();
	}
	function move(e: PointerEvent) {
		if (!current) return;
		const [x, y] = point(e);
		const lx = current.p.at(-2) ?? x;
		const ly = current.p.at(-1) ?? y;
		if (Math.abs(x - lx) + Math.abs(y - ly) < 6) return;
		current.p.push(x, y);
		pending.push(x, y);
		if (pending.length >= 398) {
			send({ type: 'draw', op: 'line', id: current.id, c: current.c, w: current.w, p: pending });
			pending = [x, y];
		}
		redraw();
	}
	function up() {
		if (current && pending.length) {
			send({ type: 'draw', op: 'line', id: current.id, c: current.c, w: current.w, p: pending });
		}
		pending = [];
		current = null;
	}
	function undo() {
		local.pop();
		redraw();
		send({ type: 'draw', op: 'undo' });
	}
	function clear() {
		local = [];
		redraw();
		send({ type: 'draw', op: 'clear' });
	}
</script>

<div class="flex flex-col gap-2">
	<canvas
		bind:this={canvas}
		class="aspect-square w-full touch-none rounded-2xl border-4 border-[#ffe17a] bg-white"
		aria-label="Malfläche"
		data-testid="party-drawpad"
		onpointerdown={down}
		onpointermove={move}
		onpointerup={up}
		onpointercancel={up}
	></canvas>
	<div class="flex items-center gap-2" role="radiogroup" aria-label="Farbe">
		{#each INK as ink, i (i)}
			<button
				type="button"
				role="radio"
				aria-checked={color === i}
				aria-label={i === INK.length - 1 ? 'Radiergummi' : `Farbe ${i + 1}`}
				class="size-10 rounded-full border-4 {color === i ? 'scale-110 border-fg' : 'border-line'}"
				style="background: {ink}"
				onclick={() => (color = i)}
			>
				{#if i === INK.length - 1}<span aria-hidden="true">🧽</span>{/if}
			</button>
		{/each}
	</div>
	<div class="flex gap-2">
		<button
			type="button"
			class="btn-secondary flex-1"
			aria-pressed={thick}
			onclick={() => (thick = !thick)}
		>
			{thick ? '🖌️ Dick' : '✏️ Dünn'}
		</button>
		<button type="button" class="btn-secondary flex-1" onclick={undo}>↩️ Zurück</button>
		<button type="button" class="btn-secondary flex-1" onclick={clear}>🗑️ Neu</button>
	</div>
</div>
