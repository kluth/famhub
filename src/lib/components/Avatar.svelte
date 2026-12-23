<script lang="ts">
	let {
		member,
		size = 'md'
	}: {
		member: { avatar: string; color: string; displayName: string };
		size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
	} = $props();

	const sizes = {
		xs: 'size-6 text-sm',
		sm: 'size-8 text-lg',
		md: 'size-12 text-2xl',
		lg: 'size-16 text-4xl',
		xl: 'size-28 text-6xl'
	};
</script>

<span
	class="inline-flex shrink-0 items-center justify-center rounded-full ring-2 {sizes[size]}"
	style="background-color: color-mix(in srgb, {member.color} 24%, var(--color-raised)); --tw-ring-color: {member.color};"
	role="img"
	aria-label={member.displayName}
>
	{member.avatar}
</span>
