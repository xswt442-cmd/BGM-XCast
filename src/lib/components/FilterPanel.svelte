<script lang="ts">
	import * as m from '$lib/paraglide/messages';
	import type { GenderMode, TabKey } from '$lib/engine/types';
	import { appState } from '$lib/states/app.svelte';
	import { localeState } from '$lib/states/locale.svelte';
	import { buildCsv, buildJson, triggerDownload } from '$lib/utils/export';
	import Popover from './Popover.svelte';

	let { onExportPng }: { onExportPng: () => void } = $props();

	let posSearch = $state('');

	const tabs: { key: TabKey; label: () => string; icon: string }[] = [
		{ key: 'cv', label: () => m.tab_cv(), icon: 'icon-[lucide--mic]' },
		{ key: 'staff', label: () => m.tab_staff(), icon: 'icon-[lucide--clapperboard]' },
		{ key: 'studio', label: () => m.tab_studio(), icon: 'icon-[lucide--building-2]' },
	];

	const collectionOpts = [
		{ id: 2, label: () => m.coll_2() },
		{ id: 3, label: () => m.coll_3() },
		{ id: 1, label: () => m.coll_1() },
		{ id: 4, label: () => m.coll_4() },
		{ id: 5, label: () => m.coll_5() },
	];

	const genderOpts: { key: GenderMode; label: () => string }[] = [
		{ key: 'split', label: () => m.gender_split() },
		{ key: 'all', label: () => m.gender_all() },
		{ key: 'female', label: () => m.gender_female() },
		{ key: 'male', label: () => m.gender_male() },
	];

	const staffPresets: { key: string; label: () => string }[] = [
		{ key: 'staffCore', label: () => m.preset_staffCore() },
		{ key: 'director', label: () => m.preset_director() },
		{ key: 'script', label: () => m.preset_script() },
		{ key: 'storyboard', label: () => m.preset_storyboard() },
		{ key: 'design', label: () => m.preset_design() },
		{ key: 'animationDirector', label: () => m.preset_animationDirector() },
		{ key: 'music', label: () => m.preset_music() },
	];

	const studioPresets: { key: string; label: () => string }[] = [
		{ key: 'studioCore', label: () => m.preset_studioCore() },
		{ key: 'studioExtended', label: () => m.preset_studioExtended() },
	];

	const topNOpts = [50, 100, 200, 0];

	const activePositions = $derived(
		appState.filters.tab === 'studio' ? appState.filters.studioPositionIds : appState.filters.positionIds,
	);

	const filteredPositions = $derived.by(() => {
		const map = appState.positions?.positions;
		if (!map) return [];
		const q = posSearch.trim().toLowerCase();
		return Object.values(map).filter((p) => {
			if (!q) return true;
			return String(p.id).includes(q) || p.cn.toLowerCase().includes(q) || p.en.toLowerCase().includes(q);
		});
	});

	function isPresetActive(ids: number[]): boolean {
		if (ids.length !== activePositions.length) return false;
		const set = new Set(activePositions);
		return ids.every((id) => set.has(id));
	}

	function applyPreset(key: string) {
		const ids = appState.positions?.presets[key];
		if (!ids) return;
		appState.setPositionIds(ids, appState.filters.tab === 'studio' ? 'studio' : 'staff');
	}

	function togglePos(id: number) {
		const target = appState.filters.tab === 'studio' ? 'studio' : 'staff';
		if (activePositions.includes(id)) {
			appState.setPositionIds(
				activePositions.filter((x) => x !== id),
				target,
			);
		} else {
			appState.setPositionIds([...activePositions, id], target);
		}
	}

	function handleCsv() {
		if (!appState.result || appState.loading) return;
		const user = appState.profile?.username || 'user';
		const csv = buildCsv(appState.result, appState.filters.genderMode);
		triggerDownload(`bgm-xcast-${user}-${appState.filters.tab}.csv`, csv, 'text/csv;charset=utf-8');
		appState.showToast(m.export_done());
	}

	function handleJson() {
		if (!appState.result || appState.loading) return;
		const user = appState.profile?.username || 'user';
		const json = buildJson(appState.result, user);
		triggerDownload(`bgm-xcast-${user}-${appState.filters.tab}.json`, json, 'application/json;charset=utf-8');
		appState.showToast(m.export_done());
	}

	async function handleCopyLink() {
		if (typeof window === 'undefined') return;
		try {
			await navigator.clipboard.writeText(window.location.href);
			appState.showToast(m.link_copied());
		} catch {
			/* ignore clipboard errors in restricted contexts */
		}
	}
</script>

<section class="card-surface space-y-4 p-4">
	<!-- Primary dimension tabs + view/export toolbar -->
	<div class="flex flex-wrap items-center justify-between gap-3">
		<div class="flex flex-wrap items-center gap-1.5" role="tablist">
			{#each tabs as tab (tab.key)}
				<button
					type="button"
					role="tab"
					disabled={appState.loading}
					aria-selected={appState.filters.tab === tab.key}
					data-testid={`tab-${tab.key}`}
					class="chip flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs sm:text-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed {appState
						.filters.tab === tab.key
						? 'chip-active'
						: ''}"
					onclick={() => void appState.setTab(tab.key)}
				>
					<span class="{tab.icon} h-4 w-4"></span>
					<span>{tab.label()}</span>
				</button>
			{/each}
		</div>

		<div class="flex flex-wrap items-center gap-1.5">
			<div
				class="inline-flex rounded-lg border p-0.5"
				style="background: var(--surface-subtle); border-color: var(--border);"
			>
				<button
					type="button"
					data-testid="view-table"
					class="flex items-center gap-1 rounded-md px-2.5 py-1 text-xs cursor-pointer {appState.viewMode === 'table'
						? 'bg-[var(--surface)] font-semibold shadow-xs'
						: ''}"
					style="color: {appState.viewMode === 'table' ? 'var(--fg)' : 'var(--fg-muted)'};"
					onclick={() => (appState.viewMode = 'table')}
				>
					<span class="icon-[lucide--table-2] h-3.5 w-3.5"></span>
					<span>{m.view_table()}</span>
				</button>
				<button
					type="button"
					data-testid="view-cards"
					class="flex items-center gap-1 rounded-md px-2.5 py-1 text-xs cursor-pointer {appState.viewMode === 'cards'
						? 'bg-[var(--surface)] font-semibold shadow-xs'
						: ''}"
					style="color: {appState.viewMode === 'cards' ? 'var(--fg)' : 'var(--fg-muted)'};"
					onclick={() => (appState.viewMode = 'cards')}
				>
					<span class="icon-[lucide--layout-grid] h-3.5 w-3.5"></span>
					<span>{m.view_cards()}</span>
				</button>
			</div>

			{#if appState.result}
				<button
					type="button"
					class="chip flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs cursor-pointer"
					onclick={handleCopyLink}
					title={m.copy_link()}
					aria-label={m.copy_link()}
				>
					<span class="icon-[lucide--link] h-3.5 w-3.5"></span>
				</button>

				<Popover align="right" widthClass="w-64">
					{#snippet trigger({ toggle, open })}
						<button
							type="button"
							disabled={appState.loading}
							data-testid="export-trigger"
							class="chip flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed {open
								? 'chip-active'
								: ''}"
							onclick={toggle}
						>
							<span class="icon-[lucide--download] h-3.5 w-3.5"></span>
							<span>{m.export_menu()}</span>
							<span class="icon-[lucide--chevron-down] h-3 w-3 opacity-60"></span>
						</button>
					{/snippet}
					{#snippet content({ close })}
						<div class="space-y-0.5 p-1">
							<button
								type="button"
								data-testid="export-csv"
								class="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition cursor-pointer hover:bg-[var(--surface-subtle)]"
								onclick={() => {
									handleCsv();
									close();
								}}
							>
								<span class="icon-[lucide--file-spreadsheet] mt-0.5 h-4 w-4 shrink-0" style="color: var(--cyan);"
								></span>
								<div>
									<div class="text-xs font-semibold">{m.export_csv()}</div>
									<div class="text-[11px]" style="color: var(--fg-muted);">{m.export_csv_desc()}</div>
								</div>
							</button>
							<button
								type="button"
								data-testid="export-json"
								class="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition cursor-pointer hover:bg-[var(--surface-subtle)]"
								onclick={() => {
									handleJson();
									close();
								}}
							>
								<span class="icon-[lucide--file-json] mt-0.5 h-4 w-4 shrink-0" style="color: var(--brand);"></span>
								<div>
									<div class="text-xs font-semibold">{m.export_json()}</div>
									<div class="text-[11px]" style="color: var(--fg-muted);">{m.export_json_desc()}</div>
								</div>
							</button>
							<button
								type="button"
								data-testid="export-png"
								class="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition cursor-pointer hover:bg-[var(--surface-subtle)]"
								onclick={() => {
									onExportPng();
									close();
								}}
							>
								<span class="icon-[lucide--image] mt-0.5 h-4 w-4 shrink-0" style="color: var(--fg-muted);"></span>
								<div>
									<div class="text-xs font-semibold">{m.export_png()}</div>
									<div class="text-[11px]" style="color: var(--fg-muted);">{m.export_png_desc()}</div>
								</div>
							</button>
						</div>
					{/snippet}
				</Popover>
			{/if}
		</div>
	</div>

	<!-- Dimension-specific controls -->
	{#if appState.filters.tab === 'cv'}
		<div class="flex flex-wrap items-center gap-2 text-xs">
			<button
				type="button"
				role="switch"
				disabled={appState.loading}
				aria-checked={appState.filters.excludeMinor}
				data-testid="toggle-exclude-minor"
				class="chip inline-flex items-center gap-1.5 rounded-full px-3 py-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed {appState
					.filters.excludeMinor
					? 'chip-active'
					: ''}"
				onclick={() => {
					appState.filters.excludeMinor = !appState.filters.excludeMinor;
					void appState.recompute();
				}}
			>
				<span
					class="{appState.filters.excludeMinor
						? 'icon-[lucide--check-circle-2]'
						: 'icon-[lucide--circle]'} h-3.5 w-3.5"
				></span>
				<span>{m.filter_exclude_minor()}</span>
			</button>

			<button
				type="button"
				role="switch"
				disabled={appState.loading}
				aria-checked={appState.filters.seiyuOnly}
				class="chip inline-flex items-center gap-1.5 rounded-full px-3 py-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed {appState
					.filters.seiyuOnly
					? 'chip-active'
					: ''}"
				onclick={() => {
					appState.filters.seiyuOnly = !appState.filters.seiyuOnly;
					void appState.recompute();
				}}
			>
				<span
					class="{appState.filters.seiyuOnly ? 'icon-[lucide--check-circle-2]' : 'icon-[lucide--circle]'} h-3.5 w-3.5"
				></span>
				<span>{m.filter_seiyu_only()}</span>
			</button>

			<div class="ml-1 flex flex-wrap items-center gap-1.5">
				<span style="color: var(--fg-muted);">{m.filter_gender()}:</span>
				{#each genderOpts as g (g.key)}
					<button
						type="button"
						disabled={appState.loading}
						class="chip rounded-full px-2.5 py-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed {appState
							.filters.genderMode === g.key
							? 'chip-cyan-active'
							: ''}"
						onclick={() => appState.setGenderMode(g.key)}
					>
						{g.label()}
					</button>
				{/each}
			</div>
		</div>
	{:else}
		<div class="flex flex-wrap items-center gap-1.5 text-xs">
			<span style="color: var(--fg-muted);">{m.preset_label()}:</span>
			{#each appState.filters.tab === 'studio' ? studioPresets : staffPresets as preset (preset.key)}
				<button
					type="button"
					disabled={appState.loading}
					class="chip rounded-full px-2.5 py-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed {isPresetActive(
						appState.positions?.presets[preset.key] ?? [],
					)
						? 'chip-cyan-active'
						: ''}"
					onclick={() => applyPreset(preset.key)}
				>
					{preset.label()}
				</button>
			{/each}
			<button
				type="button"
				disabled={appState.loading}
				class="chip rounded-full px-2.5 py-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed {activePositions.length ===
				0
					? 'chip-cyan-active'
					: ''}"
				onclick={() => appState.setPositionIds([], appState.filters.tab === 'studio' ? 'studio' : 'staff')}
			>
				{m.preset_all()}
			</button>

			{#if appState.positions}
				<Popover align="left" widthClass="w-[340px]">
					{#snippet trigger({ toggle, open })}
						<button
							type="button"
							disabled={appState.loading}
							class="chip flex items-center gap-1 rounded-full px-2.5 py-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed {open
								? 'chip-active'
								: ''}"
							onclick={toggle}
						>
							<span class="icon-[lucide--list-filter] h-3.5 w-3.5"></span>
							<span>{m.position_picker({ count: activePositions.length })}</span>
							<span class="icon-[lucide--chevron-down] h-3 w-3 opacity-60"></span>
						</button>
					{/snippet}
					{#snippet content()}
						<div class="space-y-2 p-2">
							<div class="flex items-center gap-2">
								<input
									type="text"
									bind:value={posSearch}
									placeholder={m.position_search()}
									class="flex-1 rounded-md border px-2.5 py-1 text-xs outline-none focus:border-[var(--brand)]"
									style="background: var(--surface-subtle); border-color: var(--border); color: var(--fg);"
								/>
								<button
									type="button"
									class="chip rounded-md px-2.5 py-1 text-xs cursor-pointer"
									onclick={() => appState.setPositionIds([], appState.filters.tab === 'studio' ? 'studio' : 'staff')}
								>
									{m.position_clear()}
								</button>
							</div>
							<div class="flex max-h-56 flex-wrap gap-1.5 overflow-y-auto">
								{#each filteredPositions as pos (pos.id)}
									<button
										type="button"
										class="chip rounded-md px-2 py-0.5 text-[11px] cursor-pointer {activePositions.includes(pos.id)
											? 'chip-active'
											: ''}"
										onclick={() => togglePos(pos.id)}
									>
										{localeState.current === 'en' && pos.en ? pos.en : pos.cn || pos.en}
									</button>
								{/each}
							</div>
						</div>
					{/snippet}
				</Popover>
			{/if}
		</div>
	{/if}

	<!-- Shared filters -->
	<div class="flex flex-wrap items-center gap-x-4 gap-y-2.5 border-t pt-3 text-xs" style="border-color: var(--border);">
		<div class="flex flex-wrap items-center gap-1.5">
			<span style="color: var(--fg-muted);">{m.filter_collection()}:</span>
			{#each collectionOpts as opt (opt.id)}
				<button
					type="button"
					disabled={appState.loading}
					class="chip rounded-full px-2.5 py-0.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed {appState.filters.collectionTypes.includes(
						opt.id,
					)
						? 'chip-active'
						: ''}"
					onclick={() => appState.toggleCollectionType(opt.id)}
				>
					{opt.label()}
				</button>
			{/each}
		</div>

		<label class="inline-flex items-center gap-1.5">
			<span style="color: var(--fg-muted);">{m.filter_min_works()}</span>
			<input
				type="number"
				min="1"
				max="500"
				disabled={appState.loading}
				bind:value={appState.filters.minWorks}
				onchange={() => void appState.recompute()}
				class="num w-16 rounded-md border px-2 py-1 text-xs outline-none focus:border-[var(--brand)] disabled:opacity-50 disabled:cursor-not-allowed"
				style="background: var(--surface-subtle); border-color: var(--border); color: var(--fg);"
			/>
		</label>

		<div class="inline-flex items-center gap-1.5">
			<span style="color: var(--fg-muted);">{m.filter_year_range()}</span>
			<input
				type="number"
				disabled={appState.loading}
				placeholder={m.filter_year_from()}
				bind:value={appState.filters.yearFrom}
				onchange={() => void appState.recompute()}
				class="num w-20 rounded-md border px-2 py-1 text-xs outline-none focus:border-[var(--brand)] disabled:opacity-50 disabled:cursor-not-allowed"
				style="background: var(--surface-subtle); border-color: var(--border); color: var(--fg);"
			/>
			<span style="color: var(--fg-muted);">–</span>
			<input
				type="number"
				disabled={appState.loading}
				placeholder={m.filter_year_to()}
				bind:value={appState.filters.yearTo}
				onchange={() => void appState.recompute()}
				class="num w-20 rounded-md border px-2 py-1 text-xs outline-none focus:border-[var(--brand)] disabled:opacity-50 disabled:cursor-not-allowed"
				style="background: var(--surface-subtle); border-color: var(--border); color: var(--fg);"
			/>
		</div>

		<div class="inline-flex items-center gap-1.5">
			<span style="color: var(--fg-muted);">{m.filter_top()}</span>
			<Popover align="left" widthClass="w-28">
				{#snippet trigger({ toggle })}
					<button
						type="button"
						disabled={appState.loading}
						data-testid="topn-trigger"
						class="chip num inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
						style="border-color: var(--border);"
						onclick={toggle}
					>
						<span>{appState.filters.topN === 0 ? m.filter_top_all() : appState.filters.topN}</span>
						<span class="icon-[lucide--chevron-down] h-3 w-3 opacity-60"></span>
					</button>
				{/snippet}
				{#snippet content({ close })}
					<div class="space-y-0.5">
						{#each topNOpts as n (n)}
							<button
								type="button"
								class="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-xs num cursor-pointer hover:bg-[var(--surface-subtle)]"
								style="color: {appState.filters.topN === n ? 'var(--brand)' : 'var(--fg)'}; font-weight: {appState
									.filters.topN === n
									? '600'
									: '400'};"
								onclick={() => {
									appState.filters.topN = n;
									void appState.recompute();
									close();
								}}
							>
								<span>{n === 0 ? m.filter_top_all() : n}</span>
								{#if appState.filters.topN === n}
									<span class="icon-[lucide--check] h-3 w-3"></span>
								{/if}
							</button>
						{/each}
					</div>
				{/snippet}
			</Popover>
		</div>

		<label class="inline-flex flex-1 min-w-[160px] items-center gap-1.5">
			<span class="sr-only">{m.filter_search()}</span>
			<input
				type="text"
				disabled={appState.loading}
				data-testid="filter-search"
				placeholder={m.filter_search_placeholder()}
				bind:value={appState.filters.search}
				oninput={() => void appState.recompute()}
				class="w-full rounded-md border px-2.5 py-1 text-xs outline-none focus:border-[var(--brand)] disabled:opacity-50 disabled:cursor-not-allowed"
				style="background: var(--surface-subtle); border-color: var(--border); color: var(--fg);"
			/>
		</label>
	</div>
</section>
