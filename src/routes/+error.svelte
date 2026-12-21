<script lang="ts">
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import { page } from '$app/state';
</script>

<main class="mx-auto flex min-h-screen max-w-md flex-col justify-center p-6">
	<div class="card text-center">
		<span
			class="mx-auto flex size-14 items-center justify-center rounded-full bg-danger-soft text-danger"
			aria-hidden="true"
		>
			<TriangleAlert class="size-7" />
		</span>
		<h1 class="mt-4 text-xl font-bold">Fehler {page.status}</h1>
		<p class="mt-2 text-muted">{page.error?.message}</p>
		<a href="/" class="mt-6 btn-secondary">Zur Startseite</a>
	</div>
</main>
