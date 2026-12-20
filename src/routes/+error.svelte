<script lang="ts">
	import { page } from '$app/state';
</script>

<main class="mx-auto flex min-h-screen max-w-md flex-col justify-center p-6">
	<div class="card text-center">
		<p class="text-5xl">🙈</p>
		<h1 class="mt-4 text-xl font-bold">Fehler {page.status}</h1>
		<p class="mt-2 text-stone-600">{page.error?.message}</p>
		<a href="/" class="mt-6 btn-secondary">Zur Startseite</a>
	</div>
</main>
