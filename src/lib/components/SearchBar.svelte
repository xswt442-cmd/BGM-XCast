<script lang="ts">
	import * as m from '$lib/paraglide/messages';
	import { appState } from '$lib/states/app.svelte';
	import { historyState } from '$lib/states/history.svelte';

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
		<button
			type="submit"
			disabled={appState.loading || !appState.userInput.trim()}
			data-testid="search-submit"
			class="btn-brand flex h-[42px] shrink-0 items-center justify-center gap-2 rounded-lg px-5 text-sm font-semibold cursor-pointer"
		>
			{#if appState.loading}
				<span class="icon-[lucide--loader-2] h-4 w-4 animate-spin"></span>
				<span>{m.search_loading()}</span>
			{:else}
				<span class="icon-[lucide--sparkles] h-4 w-4"></span>
				<span>{m.search_button()}</span>
			{/if}
		</button>
	</form>

	<div class="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
		<div class="flex flex-wrap items-center gap-1.5">
			{#if historyState.items.length > 0}
				<span style="color: var(--fg-muted);">{m.search_recent()}:</span>
				{#each historyState.items as item (item.id)}
					<button
						type="button"
						class="chip rounded-full px-2.5 py-0.5 text-xs cursor-pointer"
						onclick={() => void appState.queryUser(item.username)}
					>
						{item.nickname}
					</button>
				{/each}
			{/if}
		</div>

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

	{#if appState.statusText}
		<div class="mt-3 flex items-center gap-2 text-xs" style="color: var(--cyan);" data-testid="status-text">
			<span class="icon-[lucide--loader-2] h-3.5 w-3.5 animate-spin"></span>
			<span>{appState.statusText}</span>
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
