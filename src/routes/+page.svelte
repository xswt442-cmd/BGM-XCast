<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { toPng } from 'html-to-image';
	import * as m from '$lib/paraglide/messages';
	import { appState } from '$lib/states/app.svelte';
	import Header from '$lib/components/Header.svelte';
	import SearchBar from '$lib/components/SearchBar.svelte';
	import FilterPanel from '$lib/components/FilterPanel.svelte';
	import SummaryBar from '$lib/components/SummaryBar.svelte';
	import RankTable from '$lib/components/RankTable.svelte';
	import CardGrid from '$lib/components/CardGrid.svelte';
	import DetailDrawer from '$lib/components/DetailDrawer.svelte';
	import SettingsModal from '$lib/components/SettingsModal.svelte';

	let exportEl = $state<HTMLDivElement | null>(null);

	onMount(() => {
		void appState.initFromUrl();
	});

	onDestroy(() => {
		appState.dispose();
	});

	async function handleExportPng() {
		if (!exportEl) return;
		try {
			const dataUrl = await toPng(exportEl, {
				cacheBust: true,
				pixelRatio: 2,
				backgroundColor: getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#f6f7fb',
			});
			const a = document.createElement('a');
			a.href = dataUrl;
			a.download = `bgm-xcast-${appState.profile?.username || 'user'}-${appState.filters.tab}.png`;
			a.click();
			appState.showToast(m.export_done());
		} catch {
			/* ignore export errors */
		}
	}
</script>

<div class="flex min-h-screen flex-col">
	<Header />

	<main class="mx-auto w-full max-w-[1440px] flex-1 space-y-4 px-4 py-5 sm:px-6">
		<SearchBar />

		{#if appState.result}
			<FilterPanel onExportPng={() => void handleExportPng()} />

			<div bind:this={exportEl} class="space-y-4">
				<SummaryBar />
				{#if appState.viewMode === 'table'}
					<RankTable data={appState.result} />
				{:else}
					<CardGrid data={appState.result} />
				{/if}
			</div>
		{:else if !appState.loading}
			<section class="card-surface flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
				<img src="/logo-256.png" alt="BGM-XCast" class="h-16 w-16 rounded-xl opacity-90" />
				<h1 class="font-pixel text-base sm:text-lg">
					BGM-<span style="color: var(--brand);">X</span>Cast
				</h1>
				<p class="max-w-lg text-sm leading-relaxed" style="color: var(--fg-muted);">
					{m.search_empty_hint()}
				</p>
			</section>
		{/if}
	</main>

	<footer class="border-t py-4 text-center text-xs" style="border-color: var(--border); color: var(--fg-muted);">
		<div class="mx-auto flex max-w-[1440px] flex-wrap items-center justify-center gap-2 px-4">
			<span>{m.footer_data()}</span>
			<span>·</span>
			<a
				href="https://github.com/xswt442-cmd/BGM-XCast"
				target="_blank"
				rel="noopener noreferrer"
				class="underline hover:text-[var(--fg)]"
			>
				{m.footer_open_source()}
			</a>
		</div>
	</footer>

	<DetailDrawer />
	<SettingsModal />

	{#if appState.toast}
		<div
			class="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full px-4 py-2 text-xs font-medium text-white shadow-lg"
			style="background: #181a24;"
		>
			{appState.toast}
		</div>
	{/if}
</div>
