<script lang="ts">
	import * as m from '$lib/paraglide/messages';
	import type { CvRow, RankingResult, StaffRow } from '$lib/engine/types';
	import { appState } from '$lib/states/app.svelte';
	import { localeState } from '$lib/states/locale.svelte';

	let { data }: { data: RankingResult } = $props();

	interface ColDef {
		key: string;
		label: () => string;
		left?: boolean;
		pct?: boolean;
		score?: boolean;
		diff?: boolean;
		pair?: 'works' | 'lead';
		sep?: boolean;
	}

	const cvCols: ColDef[] = [
		{ key: 'name', label: () => m.col_name(), left: true },
		{ key: 'avg', label: () => m.col_composite(), pct: true },
		{ key: 'r1', label: () => m.col_work_rate(), pct: true },
		{ key: 'r2', label: () => m.col_char_rate(), pct: true },
		{ key: 'r3', label: () => m.col_row_rate(), pct: true },
		{ key: 'r4', label: () => m.col_lead_rate(), pct: true },
		{ key: 'avgRate', label: () => m.col_avg_rate(), score: true, sep: true },
		{ key: 'avgRateLead', label: () => m.col_avg_lead(), score: true },
		{ key: 'avgRateNon', label: () => m.col_avg_non(), score: true },
		{ key: 'scoreDiff', label: () => m.col_diff(), diff: true },
		{ key: 'sw', label: () => m.col_works_pair(), pair: 'works', sep: true },
		{ key: 'sl', label: () => m.col_lead_pair(), pair: 'lead' },
	];

	const staffCols: ColDef[] = [
		{ key: 'name', label: () => m.col_name(), left: true },
		{ key: 'r1', label: () => m.col_work_rate(), pct: true },
		{ key: 'sw', label: () => m.col_works_pair(), pair: 'works' },
		{ key: 'roles', label: () => m.col_roles() },
		{ key: 'avgRate', label: () => m.col_avg_rate(), score: true, sep: true },
		{ key: 'siteAvg', label: () => m.col_site_avg(), score: true },
		{ key: 'scoreDiff', label: () => m.col_diff(), diff: true },
	];

	function displayName(row: { name: string; cnName: string }): string {
		if (localeState.current === 'zh' && row.cnName && row.cnName !== row.name) {
			return row.cnName;
		}
		return row.name || row.cnName;
	}

	function subName(row: { name: string; cnName: string }): string {
		if (localeState.current === 'zh' && row.cnName && row.cnName !== row.name) {
			return row.name;
		}
		return '';
	}

	function fmtDiff(v: number | null): string {
		if (v === null || v === undefined) return '—';
		return `${v > 0 ? '+' : ''}${v.toFixed(2)}`;
	}

	function cvSections(res: Extract<RankingResult, { kind: 'cv' }>) {
		const mode = appState.filters.genderMode;
		if (mode === 'female') return [{ id: 'female', title: m.section_female(), rows: res.female }];
		if (mode === 'male') return [{ id: 'male', title: m.section_male(), rows: res.male }];
		if (mode === 'all') return [{ id: 'all', title: m.section_all(), rows: res.all }];
		return [
			{ id: 'female', title: m.section_female(), rows: res.female },
			{ id: 'male', title: m.section_male(), rows: res.male },
		];
	}
</script>

{#snippet headerRow(cols: ColDef[])}
	<thead>
		<tr style="background: var(--surface-subtle);">
			<th class="sticky top-0 z-10 w-10 px-3 py-2.5 text-left text-xs font-semibold" style="color: var(--fg-muted);">
				{m.col_rank()}
			</th>
			{#each cols as col (col.key)}
				<th
					aria-disabled={appState.loading}
					class="sticky top-0 z-10 whitespace-nowrap px-3 py-2.5 text-xs font-semibold select-none transition {appState.loading
						? 'cursor-not-allowed opacity-60'
						: 'cursor-pointer hover:text-[var(--brand)]'} {col.left ? 'text-left' : 'text-right'} {col.sep
						? 'border-l'
						: ''}"
					style="border-color: var(--border); color: {appState.filters.sortKey === col.key
						? 'var(--brand)'
						: 'var(--fg-muted)'}; background: {appState.filters.sortKey === col.key
						? 'var(--brand-soft)'
						: 'var(--surface-subtle)'};"
					data-testid={`sort-${col.key}`}
					onclick={() => {
						if (!appState.loading) appState.toggleSort(col.key);
					}}
				>
					<span>{col.label()}</span>
					{#if appState.filters.sortKey === col.key}
						<span class="ml-1 text-[10px]">{appState.filters.sortDir === 'desc' ? '▼' : '▲'}</span>
					{/if}
				</th>
			{/each}
		</tr>
	</thead>
{/snippet}

{#snippet cvTableSection(id: string, title: string, rows: CvRow[])}
	<section class="card-surface overflow-hidden" data-testid={`section-${id}`}>
		<div
			class="flex items-center justify-between border-b px-4 py-2.5"
			style="background: var(--surface-subtle); border-color: var(--border);"
		>
			<h3 class="text-sm font-semibold">{title}</h3>
			<span class="text-xs num" style="color: var(--fg-muted);">{m.section_count({ count: rows.length })}</span>
		</div>
		{#if rows.length === 0}
			<p class="p-6 text-center text-xs" style="color: var(--fg-muted);">{m.no_results()}</p>
		{:else}
			<div class="overflow-x-auto">
				<table class="w-full border-collapse text-xs sm:text-[13px]">
					{@render headerRow(cvCols)}
					<tbody>
						{#each rows as row, i (row.id)}
							<tr
								class="border-t cursor-pointer transition hover:bg-[var(--surface-subtle)]"
								style="border-color: var(--border);"
								data-testid={`row-${row.id}`}
								onclick={() => void appState.openDrilldown(row.id)}
							>
								<td class="num px-3 py-2 text-left" style="color: var(--fg-muted);">{i + 1}</td>
								<td class="px-3 py-2 text-left">
									<div class="font-semibold">{displayName(row)}</div>
									{#if subName(row)}
										<div class="text-[11px]" style="color: var(--fg-muted);">{subName(row)}</div>
									{/if}
								</td>
								<td class="num px-3 py-2 text-right">
									<div class="inline-flex items-center justify-end gap-2">
										<span class="h-1.5 w-12 overflow-hidden rounded-full" style="background: var(--surface-subtle);">
											<span
												class="block h-full rounded-full"
												style="width: {Math.min(row.avg, 100)}%; background: var(--brand);"
											></span>
										</span>
										<span class="font-semibold" style="color: var(--brand);">{row.avg.toFixed(1)}%</span>
									</div>
								</td>
								<td class="num px-3 py-2 text-right">{row.r1.toFixed(1)}%</td>
								<td class="num px-3 py-2 text-right">{row.r2.toFixed(1)}%</td>
								<td class="num px-3 py-2 text-right">{row.r3.toFixed(1)}%</td>
								<td class="num px-3 py-2 text-right">{row.r4.toFixed(1)}%</td>
								<td class="num border-l px-3 py-2 text-right" style="border-color: var(--border);">
									{row.avgRate !== null ? row.avgRate.toFixed(2) : '—'}
								</td>
								<td class="num px-3 py-2 text-right">
									{row.avgRateLead !== null ? row.avgRateLead.toFixed(2) : '—'}
								</td>
								<td class="num px-3 py-2 text-right">
									{row.avgRateNon !== null ? row.avgRateNon.toFixed(2) : '—'}
								</td>
								<td
									class="num px-3 py-2 text-right font-medium"
									style="color: {row.scoreDiff === null
										? 'var(--fg-muted)'
										: row.scoreDiff >= 0
											? 'var(--positive)'
											: 'var(--negative)'};"
								>
									{fmtDiff(row.scoreDiff)}
								</td>
								<td class="num whitespace-nowrap border-l px-3 py-2 text-right" style="border-color: var(--border);">
									<span class="font-semibold">{row.sw}</span>
									<span style="color: var(--fg-muted);"> / {row.aw}</span>
								</td>
								<td class="num whitespace-nowrap px-3 py-2 text-right">
									<span>{row.sl}</span>
									<span style="color: var(--fg-muted);"> / {row.al}</span>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</section>
{/snippet}

{#snippet staffTableSection(rows: StaffRow[], kind: 'staff' | 'studio')}
	<section class="card-surface overflow-hidden" data-testid={`section-${kind}`}>
		<div
			class="flex items-center justify-between border-b px-4 py-2.5"
			style="background: var(--surface-subtle); border-color: var(--border);"
		>
			<h3 class="text-sm font-semibold">{kind === 'studio' ? m.tab_studio() : m.tab_staff()}</h3>
			<span class="text-xs num" style="color: var(--fg-muted);">{m.section_count({ count: rows.length })}</span>
		</div>
		{#if rows.length === 0}
			<p class="p-6 text-center text-xs" style="color: var(--fg-muted);">{m.no_results()}</p>
		{:else}
			<div class="overflow-x-auto">
				<table class="w-full border-collapse text-xs sm:text-[13px]">
					{@render headerRow(staffCols)}
					<tbody>
						{#each rows as row, i (row.id)}
							<tr
								class="border-t cursor-pointer transition hover:bg-[var(--surface-subtle)]"
								style="border-color: var(--border);"
								data-testid={`row-${row.id}`}
								onclick={() => void appState.openDrilldown(row.id)}
							>
								<td class="num px-3 py-2 text-left" style="color: var(--fg-muted);">{i + 1}</td>
								<td class="px-3 py-2 text-left">
									<div class="font-semibold">{displayName(row)}</div>
									{#if subName(row)}
										<div class="text-[11px]" style="color: var(--fg-muted);">{subName(row)}</div>
									{/if}
								</td>
								<td class="num px-3 py-2 text-right">
									<div class="inline-flex items-center justify-end gap-2">
										<span class="h-1.5 w-14 overflow-hidden rounded-full" style="background: var(--surface-subtle);">
											<span
												class="block h-full rounded-full"
												style="width: {Math.min(row.r1, 100)}%; background: var(--cyan);"
											></span>
										</span>
										<span class="font-semibold" style="color: var(--cyan);">{row.r1.toFixed(1)}%</span>
									</div>
								</td>
								<td class="num whitespace-nowrap px-3 py-2 text-right">
									<span class="font-semibold">{row.sw}</span>
									<span style="color: var(--fg-muted);"> / {row.aw}</span>
								</td>
								<td class="num px-3 py-2 text-right">{row.roles}</td>
								<td class="num border-l px-3 py-2 text-right" style="border-color: var(--border);">
									{row.avgRate !== null ? row.avgRate.toFixed(2) : '—'}
								</td>
								<td class="num px-3 py-2 text-right" style="color: var(--fg-muted);">
									{row.siteAvg !== null ? row.siteAvg.toFixed(2) : '—'}
								</td>
								<td
									class="num px-3 py-2 text-right font-medium"
									style="color: {row.scoreDiff === null
										? 'var(--fg-muted)'
										: row.scoreDiff >= 0
											? 'var(--positive)'
											: 'var(--negative)'};"
								>
									{fmtDiff(row.scoreDiff)}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</section>
{/snippet}

<div class="space-y-4">
	{#if data.kind === 'cv'}
		{#each cvSections(data) as sec (sec.id)}
			{@render cvTableSection(sec.id, sec.title, sec.rows)}
		{/each}
	{:else}
		{@render staffTableSection(data.rows, data.kind)}
	{/if}
</div>
