<script lang="ts">
	import * as m from '$lib/paraglide/messages';
	import type { GenderMode, TabKey } from '$lib/engine/types';
	import { appState } from '$lib/states/app.svelte';
	import { localeState } from '$lib/states/locale.svelte';
	import { buildCsv, buildJson, triggerDownload } from '$lib/utils/export';

	let { onExportPng }: { onExportPng: () => void } = $props();

	let pickerOpen = $state(false);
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
		if (!appState.result) return;
		const user = appState.profile?.username || 'user';
		const csv = buildCsv(appState.result);
		triggerDownload(`bgm-xcast-${user}-${appState.filters.tab}.csv`, csv, 'text/csv;charset=utf-8');
		appState.showToast(m.export_done());
	}

	function handleJson() {
		if (!appState.result) return;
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
					aria-selected={appState.filters.tab === tab.key}
					data-testid={`tab-${tab.key}`}
					class="chip flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs sm:text-sm cursor-pointer {appState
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
					class="chip flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs cursor-pointer"
					onclick={handleCopyLink}
					title={m.copy_link()}
				>
					<span class="icon-[lucide--link] h-3.5 w-3.5"></span>
				</button>
				<button
					type="button"
					data-testid="export-csv"
					class="chip flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs cursor-pointer"
					onclick={handleCsv}
				>
					<span class="icon-[lucide--download] h-3.5 w-3.5"></span>
					<span class="hidden sm:inline">CSV</span>
				</button>
				<button
					type="button"
					data-testid="export-json"
					class="chip flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs cursor-pointer"
					onclick={handleJson}
				>
					<span class="icon-[lucide--file-json] h-3.5 w-3.5"></span>
					<span class="hidden sm:inline">JSON</span>
				</button>
				<button
					type="button"
					class="chip flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs cursor-pointer"
					onclick={onExportPng}
				>
					<span class="icon-[lucide--image] h-3.5 w-3.5"></span>
					<span class="hidden sm:inline">PNG</span>
				</button>
			{/if}
		</div>
	</div>

	<!-- Dimension-specific controls -->
	{#if appState.filters.tab === 'cv'}
		<div class="flex flex-wrap items-center gap-3 text-xs">
			<label class="inline-flex items-center gap-1.5 cursor-pointer select-none">
				<input
					type="checkbox"
					data-testid="toggle-exclude-minor"
					bind:checked={appState.filters.excludeMinor}
					onchange={() => void appState.recompute()}
					class="rounded border-[var(--border)] text-[var(--brand)] focus:ring-[var(--brand)]"
				/>
				<span>{m.filter_exclude_minor()}</span>
			</label>

			<label class="inline-flex items-center gap-1.5 cursor-pointer select-none">
				<input
					type="checkbox"
					bind:checked={appState.filters.seiyuOnly}
					onchange={() => void appState.recompute()}
					class="rounded border-[var(--border)] text-[var(--brand)] focus:ring-[var(--brand)]"
				/>
				<span>{m.filter_seiyu_only()}</span>
			</label>

			<div class="flex flex-wrap items-center gap-1.5">
				<span style="color: var(--fg-muted);">{m.filter_gender()}:</span>
				{#each genderOpts as g (g.key)}
					<button
						type="button"
						class="chip rounded-full px-2.5 py-1 cursor-pointer {appState.filters.genderMode === g.key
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
		<div class="space-y-2 text-xs">
			<div class="flex flex-wrap items-center gap-1.5">
				<span style="color: var(--fg-muted);">{m.preset_label()}:</span>
				{#each appState.filters.tab === 'studio' ? studioPresets : staffPresets as preset (preset.key)}
					<button
						type="button"
						class="chip rounded-full px-2.5 py-1 cursor-pointer {isPresetActive(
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
					class="chip rounded-full px-2.5 py-1 cursor-pointer {activePositions.length === 0 ? 'chip-cyan-active' : ''}"
					onclick={() => appState.setPositionIds([], appState.filters.tab === 'studio' ? 'studio' : 'staff')}
				>
					{m.preset_all()}
				</button>
				<button
					type="button"
					class="chip flex items-center gap-1 rounded-full px-2.5 py-1 cursor-pointer"
					onclick={() => (pickerOpen = !pickerOpen)}
				>
					<span class="icon-[lucide--list-filter] h-3.5 w-3.5"></span>
					<span>{m.position_picker({ count: activePositions.length })}</span>
				</button>
			</div>

			{#if pickerOpen && appState.positions}
				<div class="rounded-lg border p-3" style="background: var(--surface-subtle); border-color: var(--border);">
					<div class="mb-2 flex items-center gap-2">
						<input
							type="text"
							bind:value={posSearch}
							placeholder={m.position_search()}
							class="flex-1 rounded-md border px-2.5 py-1 text-xs outline-none focus:border-[var(--brand)]"
							style="background: var(--surface); border-color: var(--border); color: var(--fg);"
						/>
						<button
							type="button"
							class="chip rounded-md px-2.5 py-1 text-xs cursor-pointer"
							onclick={() => appState.setPositionIds([], appState.filters.tab === 'studio' ? 'studio' : 'staff')}
						>
							{m.position_clear()}
						</button>
					</div>
					<div class="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto">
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
					class="chip rounded-full px-2.5 py-0.5 cursor-pointer {appState.filters.collectionTypes.includes(opt.id)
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
				bind:value={appState.filters.minWorks}
				onchange={() => void appState.recompute()}
				class="num w-16 rounded-md border px-2 py-1 text-xs outline-none focus:border-[var(--brand)]"
				style="background: var(--surface-subtle); border-color: var(--border); color: var(--fg);"
			/>
		</label>

		<div class="inline-flex items-center gap-1.5">
			<span style="color: var(--fg-muted);">{m.filter_year_range()}</span>
			<input
				type="number"
				placeholder={m.filter_year_from()}
				bind:value={appState.filters.yearFrom}
				onchange={() => void appState.recompute()}
				class="num w-20 rounded-md border px-2 py-1 text-xs outline-none focus:border-[var(--brand)]"
				style="background: var(--surface-subtle); border-color: var(--border); color: var(--fg);"
			/>
			<span style="color: var(--fg-muted);">–</span>
			<input
				type="number"
				placeholder={m.filter_year_to()}
				bind:value={appState.filters.yearTo}
				onchange={() => void appState.recompute()}
				class="num w-20 rounded-md border px-2 py-1 text-xs outline-none focus:border-[var(--brand)]"
				style="background: var(--surface-subtle); border-color: var(--border); color: var(--fg);"
			/>
		</div>

		<label class="inline-flex items-center gap-1.5">
			<span style="color: var(--fg-muted);">{m.filter_top()}</span>
			<select
				bind:value={appState.filters.topN}
				onchange={() => void appState.recompute()}
				class="rounded-md border px-2 py-1 text-xs outline-none focus:border-[var(--brand)]"
				style="background: var(--surface-subtle); border-color: var(--border); color: var(--fg);"
			>
				<option value={50}>50</option>
				<option value={100}>100</option>
				<option value={200}>200</option>
				<option value={0}>{m.filter_top_all()}</option>
			</select>
		</label>

		<label class="inline-flex flex-1 min-w-[160px] items-center gap-1.5">
			<span class="sr-only">{m.filter_search()}</span>
			<input
				type="text"
				data-testid="filter-search"
				placeholder={m.filter_search_placeholder()}
				bind:value={appState.filters.search}
				oninput={() => void appState.recompute()}
				class="w-full rounded-md border px-2.5 py-1 text-xs outline-none focus:border-[var(--brand)]"
				style="background: var(--surface-subtle); border-color: var(--border); color: var(--fg);"
			/>
		</label>
	</div>
</section>
