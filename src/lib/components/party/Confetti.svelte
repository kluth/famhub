<script lang="ts">
	/**
	 * Konfetti-Kanone auf einer Leinwand. Jede Änderung von `fire` schießt eine Ladung ab;
	 * mit „Bewegung reduzieren“ bleibt es still.
	 */
	let { fire = 0, power = 1 }: { fire?: number; power?: number } = $props();

	let canvas = $state<HTMLCanvasElement | null>(null);
	type Bit = {
		x: number;
		y: number;
		vx: number;
		vy: number;
		r: number;
		vr: number;
		w: number;
		h: number;
		color: string;
		life: number;
	};
	const COLORS = ['#ff9db5', '#8fc2ff', '#ffe17a', '#7ee0a8', '#c6a8ff', '#ffb36b', '#ffffff'];
	let bits: Bit[] = [];
	let frame = 0;

	function loop() {
		const c = canvas;
		const ctx = c?.getContext('2d');
		if (!c || !ctx) return;
		ctx.clearRect(0, 0, c.width, c.height);
		bits = bits.filter((b) => b.life > 0 && b.y < c.height + 40);
		for (const b of bits) {
			b.vy += 0.18;
			b.vx *= 0.99;
			b.x += b.vx;
			b.y += b.vy;
			b.r += b.vr;
			b.life -= 1;
			ctx.save();
			ctx.translate(b.x, b.y);
			ctx.rotate(b.r);
			ctx.fillStyle = b.color;
			ctx.fillRect(-b.w / 2, (-b.h / 2) * Math.cos(b.r * 2), b.w, b.h * Math.cos(b.r * 2));
			ctx.restore();
		}
		frame = bits.length ? requestAnimationFrame(loop) : 0;
	}

	$effect(() => {
		if (!fire || !canvas) return;
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		const c = canvas;
		c.width = c.clientWidth;
		c.height = c.clientHeight;
		const n = Math.round(160 * power);
		for (let i = 0; i < n; i++) {
			const fromLeft = i % 2 === 0;
			bits.push({
				x: fromLeft ? 0 : c.width,
				y: c.height * 0.75,
				vx: (fromLeft ? 1 : -1) * (4 + Math.random() * 10),
				vy: -(9 + Math.random() * 11),
				r: Math.random() * Math.PI,
				vr: (Math.random() - 0.5) * 0.3,
				w: 8 + Math.random() * 8,
				h: 10 + Math.random() * 10,
				color: COLORS[i % COLORS.length],
				life: 240 + Math.random() * 120
			});
		}
		if (!frame) frame = requestAnimationFrame(loop);
		return () => {
			cancelAnimationFrame(frame);
			frame = 0;
		};
	});
</script>

<canvas
	bind:this={canvas}
	class="pointer-events-none absolute inset-0 z-30 size-full"
	aria-hidden="true"
></canvas>
