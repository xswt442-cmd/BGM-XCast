<script lang="ts">
	import * as m from '$lib/paraglide/messages';
	import { appState, type FetchMode } from '$lib/states/app.svelte';
	import { historyState } from '$lib/states/history.svelte';
	import Popover from './Popover.svelte';

	const modes: { key: FetchMode; icon: string; title: () => string; desc: () => string }[] = [
		{
			key: 'cached',
			icon: 'icon-[lucide--zap]',
			title: () => m.mode_cached(),
			desc: () => m.mode_cached_desc(),
		},
		{
			key: 'live',
			icon: 'icon-[lucide--radio]',
			title: () => m.mode_live(),
			desc: () => m.mode_live_desc(),
		},
	];

	function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		void appState.queryUser();
	}
</script>

<section class="card-surface p-4 sm:p-5">
	<form onsubmit={handleSubmit} class="flex flex-col gap-3 sm:flex-row sm:items-center">
		<div class="relative flex-1">
			<span
				class="icon-[lucide--search] pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
				style="color: var(--fg-muted);"
			></span>
			<input
				type="text"
				bind:value={appState.userInput}
				placeholder={m.search_placeholder()}
				data-testid="user-input"
				class="w-full rounded-lg border py-2.5 pl-10 pr-4 text-sm outline-none transition focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--brand-soft)]"
				style="background: var(--surface-subtle); border-color: var(--border); color: var(--fg);"
			/>
		</div>

		<!-- Split Query Button with Data Source Mode Dropdown -->
		<div class="inline-flex h-[42px] shrink-0 items-stretch">
			<button
				type="submit"
				disabled={appState.loading || !appState.userInput.trim()}
				data-testid="search-submit"
				class="btn-brand flex items-center justify-center gap-2 rounded-l-lg px-4 text-sm font-semibold cursor-pointer"
			>
				{#if appState.loading}
					<span class="icon-[lucide--loader-2] h-4 w-4 animate-spin"></span>
					<span>{m.search_loading()}</span>
				{:else}
					<span class="{appState.fetchMode === 'live' ? 'icon-[lucide--radio]' : 'icon-[lucide--sparkles]'} h-4 w-4"
					></span>
					<span>{m.search_button()}</span>
				{/if}
			</button>

			<Popover align="right" widthClass="w-72">
				{#snippet trigger({ toggle })}
					<button
						type="button"
						disabled={appState.loading}
						data-testid="mode-trigger"
						aria-label="Select fetch mode"
						class="btn-brand flex h-[42px] w-9 items-center justify-center rounded-r-lg border-l border-white/25 cursor-pointer"
						onclick={toggle}
					>
						<span class="icon-[lucide--chevron-down] h-4 w-4"></span>
					</button>
				{/snippet}
				{#snippet content({ close })}
					<div class="space-y-1 p-1">
						{#each modes as mode (mode.key)}
							<button
								type="button"
								data-testid={`mode-${mode.key}`}
								class="flex w-full items-start gap-2.5 rounded-lg p-2.5 text-left transition cursor-pointer hover:bg-[var(--surface-subtle)]"
								style="background: {appState.fetchMode === mode.key ? 'var(--brand-soft)' : 'transparent'};"
								onclick={() => {
									appState.setFetchMode(mode.key);
									close();
								}}
							>
								<span
									class="{mode.icon} mt-0.5 h-4 w-4 shrink-0"
									style="color: {appState.fetchMode === mode.key ? 'var(--brand)' : 'var(--fg-muted)'};"
								></span>
								<div class="min-w-0 flex-1">
									<div
										class="flex items-center justify-between text-xs font-semibold"
										style="color: {appState.fetchMode === mode.key ? 'var(--brand)' : 'var(--fg)'};"
									>
										<span>{mode.title()}</span>
										{#if appState.fetchMode === mode.key}
											<span class="icon-[lucide--check] h-3.5 w-3.5"></span>
										{/if}
									</div>
									<p class="mt-0.5 text-[11px] leading-snug" style="color: var(--fg-muted);">{mode.desc()}</p>
								</div>
							</button>
						{/each}
					</div>
				{/snippet}
			</Popover>
		</div>
	</form>

	<div class="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
		<div class="flex flex-wrap items-center gap-1.5">
			{#if historyState.items.length > 0}
				<span style="color: var(--fg-muted);">{m.search_recent()}:</span>
				{#each historyState.items as item (item.id)}
					<button
						type="button"
						disabled={appState.loading}
						class="chip rounded-full px-2.5 py-0.5 text-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
						onclick={() => void appState.queryUser(item.username)}
					>
						{item.nickname}
					</button>
				{/each}
			{/if}
		</div>

		<div class="flex flex-wrap items-center gap-2">
			{#if appState.fetchMode === 'live'}
				<span
					class="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium"
					style="background: var(--brand-soft); color: var(--brand);"
				>
					<span class="icon-[lucide--radio] h-3 w-3"></span>
					{m.mode_live()}
				</span>
			{/if}
			{#if appState.manifest}
				<span
					class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 num"
					style="background: var(--cyan-soft); color: var(--cyan);"
				>
					<span class="icon-[lucide--database] h-3 w-3"></span>
					{m.search_snapshot({ version: appState.manifest.version.slice(0, 10) })}
				</span>
			{/if}
		</div>
	</div>

	{#if appState.statusText}
		<div class="mt-3 flex flex-wrap items-center gap-3 text-xs" style="color: var(--cyan);" data-testid="status-text">
			<span class="inline-flex items-center gap-1.5">
				<span class="icon-[lucide--loader-2] h-3.5 w-3.5 animate-spin"></span>
				<span>{appState.statusText}</span>
			</span>
			{#if appState.liveProgress && appState.liveProgress.total > 0}
				<div class="h-1.5 w-36 overflow-hidden rounded-full" style="background: var(--surface-subtle);">
					<div
						class="h-full rounded-full transition-all"
						style="width: {Math.min(
							(appState.liveProgress.done / appState.liveProgress.total) * 100,
							100,
						)}%; background: var(--brand);"
					></div>
				</div>
				<button
					type="button"
					class="chip rounded-md px-2 py-0.5 text-[11px] cursor-pointer"
					onclick={() => appState.cancelLiveFetch()}
				>
					{m.action_stop()}
				</button>
			{/if}
		</div>
	{/if}

	{#if appState.failedPatchCount > 0 && !appState.loading}
		<div
			class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs"
			style="background: var(--cyan-soft); border-color: color-mix(in srgb, var(--cyan) 35%, transparent); color: var(--cyan);"
			data-testid="patch-failed-banner"
		>
			<span class="inline-flex items-center gap-1.5">
				<span class="icon-[lucide--alert-triangle] h-3.5 w-3.5 shrink-0"></span>
				<span>{m.status_patch_failed({ count: appState.failedPatchCount })}</span>
			</span>
			<button
				type="button"
				class="chip rounded-md px-2.5 py-0.5 text-[11px] font-medium cursor-pointer"
				onclick={() => void appState.retryFailedPatches()}
			>
				{m.action_retry()}
			</button>
		</div>
	{/if}

	{#if appState.errorText}
		<div
			class="mt-3 flex items-center gap-2 rounded-lg border px-3 py-2 text-xs"
			style="background: rgba(220,38,38,0.08); border-color: rgba(220,38,38,0.3); color: var(--negative);"
			role="alert"
		>
			<span class="icon-[lucide--alert-circle] h-4 w-4 shrink-0"></span>
			<span>{appState.errorText}</span>
		</div>
	{/if}
</section>
