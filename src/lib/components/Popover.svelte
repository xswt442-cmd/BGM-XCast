<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		open = $bindable(false),
		align = 'right',
		widthClass = 'w-64',
		onopen,
		trigger,
		content,
	}: {
		open?: boolean;
		align?: 'left' | 'right';
		widthClass?: string;
		onopen?: () => void;
		trigger: Snippet<[{ toggle: () => void; open: boolean }]>;
		content: Snippet<[{ close: () => void }]>;
	} = $props();

	let rootEl = $state<HTMLDivElement | null>(null);

	function toggle() {
		const next = !open;
		open = next;
		if (next) onopen?.();
	}

	function close() {
		open = false;
	}

	$effect(() => {
		if (!open || typeof window === 'undefined') return;
		function handlePointerDown(e: PointerEvent) {
			if (rootEl && !rootEl.contains(e.target as Node)) {
				open = false;
			}
		}
		function handleKeyDown(e: KeyboardEvent) {
			if (e.key === 'Escape') {
				open = false;
			}
		}
		document.addEventListener('pointerdown', handlePointerDown);
		document.addEventListener('keydown', handleKeyDown);
		return () => {
			document.removeEventListener('pointerdown', handlePointerDown);
			document.removeEventListener('keydown', handleKeyDown);
		};
	});
</script>

<div bind:this={rootEl} class="relative inline-flex">
	{@render trigger({ toggle, open })}
	{#if open}
		<div
			class="absolute top-full z-50 mt-2 rounded-xl border p-1.5 {widthClass} max-w-[calc(100vw-2rem)] {align ===
			'right'
				? 'right-0'
				: 'left-0'}"
			style="background: var(--popover); border-color: var(--border); box-shadow: var(--shadow-popover);"
		>
			{@render content({ close })}
		</div>
	{/if}
</div>
