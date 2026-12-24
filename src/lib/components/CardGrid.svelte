<script lang="ts">
	import * as m from '$lib/paraglide/messages';
	import type { CvRow, RankingResult, StaffRow } from '$lib/engine/types';
	import { appState } from '$lib/states/app.svelte';
	import { localeState } from '$lib/states/locale.svelte';

	let { data }: { data: RankingResult } = $props();

	function displayName(row: { name: string; cnName: string }): string {
		if (localeState.current === 'zh' && row.cnName && row.cnName !== row.name) return row.cnName;
		return row.name || row.cnName;
	}

	const visibleCv = $derived.by((): CvRow[] => {
		if (data.kind !== 'cv') return [];
		if (appState.filters.genderMode === 'female') return data.female;
		if (appState.filters.genderMode === 'male') return data.male;
		return data.all;
	});

	const visibleStaff = $derived<StaffRow[]>(data.kind === 'cv' ? [] : data.rows);
</script>

{#if (data.kind === 'cv' && visibleCv.length === 0) || (data.kind !== 'cv' && visibleStaff.length === 0)}
	<div class="card-surface p-8 text-center text-xs" style="color: var(--fg-muted);">{m.no_results()}</div>
{:else}
	<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" data-testid="card-grid">
		{#if data.kind === 'cv'}
			{#each visibleCv as row, i (row.id)}
				<button
					type="button"
					class="card-surface flex flex-col gap-3 p-4 text-left cursor-pointer transition hover:border-[var(--brand)]"
					onclick={() => void appState.openDrilldown(row.id)}
				>
					<div class="flex items-start justify-between gap-2">
						<div class="min-w-0">
							<div class="truncate text-sm font-bold">{displayName(row)}</div>
							{#if localeState.current === 'zh' && row.cnName && row.cnName !== row.name}
								<div class="truncate text-[11px]" style="color: var(--fg-muted);">{row.name}</div>
							{/if}
						</div>
						<span class="font-pixel shrink-0 text-xs num" style="color: var(--fg-muted);">#{i + 1}</span>
					</div>

					<div>
						<div class="mb-1 flex items-center justify-between text-xs">
							<span style="color: var(--fg-muted);">{m.col_composite()}</span>
							<span class="num font-bold" style="color: var(--brand);">{row.avg.toFixed(1)}%</span>
						</div>
						<div class="h-2 w-full overflow-hidden rounded-full" style="background: var(--surface-subtle);">
							<div
								class="h-full rounded-full"
								style="width: {Math.min(row.avg, 100)}%; background: var(--brand);"
							></div>
						</div>
					</div>

					<div class="grid grid-cols-3 gap-2 border-t pt-2.5 text-center text-xs" style="border-color: var(--border);">
						<div>
							<div class="text-[10px]" style="color: var(--fg-muted);">{m.col_works_pair()}</div>
							<div class="num font-semibold">{row.sw}/{row.aw}</div>
						</div>
						<div>
							<div class="text-[10px]" style="color: var(--fg-muted);">{m.col_avg_rate()}</div>
							<div class="num font-semibold">{row.avgRate !== null ? row.avgRate.toFixed(2) : '—'}</div>
						</div>
						<div>
							<div class="text-[10px]" style="color: var(--fg-muted);">{m.col_diff()}</div>
							<div
								class="num font-semibold"
								style="color: {row.scoreDiff === null
									? 'var(--fg-muted)'
									: row.scoreDiff >= 0
										? 'var(--positive)'
										: 'var(--negative)'};"
							>
								{row.scoreDiff !== null ? `${row.scoreDiff > 0 ? '+' : ''}${row.scoreDiff.toFixed(2)}` : '—'}
							</div>
						</div>
					</div>
				</button>
			{/each}
		{:else}
			{#each visibleStaff as row, i (row.id)}
				<button
					type="button"
					class="card-surface flex flex-col gap-3 p-4 text-left cursor-pointer transition hover:border-[var(--cyan)]"
					onclick={() => void appState.openDrilldown(row.id)}
				>
					<div class="flex items-start justify-between gap-2">
						<div class="min-w-0">
							<div class="truncate text-sm font-bold">{displayName(row)}</div>
							{#if localeState.current === 'zh' && row.cnName && row.cnName !== row.name}
								<div class="truncate text-[11px]" style="color: var(--fg-muted);">{row.name}</div>
							{/if}
						</div>
						<span class="font-pixel shrink-0 text-xs num" style="color: var(--fg-muted);">#{i + 1}</span>
					</div>

					<div>
						<div class="mb-1 flex items-center justify-between text-xs">
							<span style="color: var(--fg-muted);">{m.col_work_rate()}</span>
							<span class="num font-bold" style="color: var(--cyan);">{row.r1.toFixed(1)}%</span>
						</div>
						<div class="h-2 w-full overflow-hidden rounded-full" style="background: var(--surface-subtle);">
							<div class="h-full rounded-full" style="width: {Math.min(row.r1, 100)}%; background: var(--cyan);"></div>
						</div>
					</div>

					<div class="grid grid-cols-3 gap-2 border-t pt-2.5 text-center text-xs" style="border-color: var(--border);">
						<div>
							<div class="text-[10px]" style="color: var(--fg-muted);">{m.col_works_pair()}</div>
							<div class="num font-semibold">{row.sw}/{row.aw}</div>
						</div>
						<div>
							<div class="text-[10px]" style="color: var(--fg-muted);">{m.col_avg_rate()}</div>
							<div class="num font-semibold">{row.avgRate !== null ? row.avgRate.toFixed(2) : '—'}</div>
						</div>
						<div>
							<div class="text-[10px]" style="color: var(--fg-muted);">{m.col_diff()}</div>
							<div
								class="num font-semibold"
								style="color: {row.scoreDiff === null
									? 'var(--fg-muted)'
									: row.scoreDiff >= 0
										? 'var(--positive)'
										: 'var(--negative)'};"
							>
								{row.scoreDiff !== null ? `${row.scoreDiff > 0 ? '+' : ''}${row.scoreDiff.toFixed(2)}` : '—'}
							</div>
						</div>
					</div>
				</button>
			{/each}
		{/if}
	</div>
{/if}
