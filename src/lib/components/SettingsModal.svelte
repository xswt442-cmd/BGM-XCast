<script lang="ts">
	import * as m from '$lib/paraglide/messages';
	import { appState } from '$lib/states/app.svelte';
	import { tokenState } from '$lib/states/token.svelte';

	let tokenDraft = $state(tokenState.token);

	$effect(() => {
		if (appState.settingsOpen) {
			tokenDraft = tokenState.token;
		}
	});

	function saveToken() {
		tokenState.set(tokenDraft);
		appState.showToast(m.settings_saved());
	}

	function clearToken() {
		tokenDraft = '';
		tokenState.clear();
		appState.showToast(m.settings_saved());
	}
</script>

{#if appState.settingsOpen}
	<div
		class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
		role="dialog"
		aria-modal="true"
		tabindex="-1"
		onclick={(e) => {
			if (e.target === e.currentTarget) appState.settingsOpen = false;
		}}
		onkeydown={(e) => {
			if (e.key === 'Escape') appState.settingsOpen = false;
		}}
	>
		<div class="card-surface w-full max-w-md space-y-5 p-5 shadow-xl">
			<div class="flex items-center justify-between">
				<h2 class="text-base font-semibold">{m.settings_title()}</h2>
				<button
					type="button"
					class="chip flex h-8 w-8 items-center justify-center rounded-lg cursor-pointer"
					onclick={() => (appState.settingsOpen = false)}
					aria-label={m.drawer_close()}
				>
					<span class="icon-[lucide--x] h-4 w-4"></span>
				</button>
			</div>

			<div class="space-y-2">
				<label for="bgm-token-input" class="block text-sm font-medium">{m.settings_token_label()}</label>
				<p class="text-xs leading-relaxed" style="color: var(--fg-muted);">
					{m.settings_token_desc()}
					<a
						href="https://next.bgm.tv/demo/access-token"
						target="_blank"
						rel="noopener noreferrer"
						class="underline"
						style="color: var(--cyan);"
					>
						{m.settings_token_link()}
					</a>
				</p>
				<input
					id="bgm-token-input"
					type="password"
					bind:value={tokenDraft}
					placeholder="Bearer token..."
					class="w-full rounded-lg border px-3 py-2 text-sm outline-none focus:border-[var(--brand)]"
					style="background: var(--surface-subtle); border-color: var(--border); color: var(--fg);"
				/>
				<div class="flex gap-2">
					<button
						type="button"
						class="btn-brand rounded-lg px-4 py-1.5 text-xs font-semibold cursor-pointer"
						onclick={saveToken}
					>
						{m.settings_token_save()}
					</button>
					<button type="button" class="chip rounded-lg px-4 py-1.5 text-xs cursor-pointer" onclick={clearToken}>
						{m.settings_token_clear()}
					</button>
				</div>
			</div>

			<div class="space-y-2 border-t pt-4" style="border-color: var(--border);">
				<h3 class="text-sm font-medium">{m.settings_cache_title()}</h3>
				<p class="text-xs" style="color: var(--fg-muted);">
					{#if appState.cacheInfo.version}
						{m.settings_cache_status({
							version: appState.cacheInfo.version,
							parts: appState.cacheInfo.parts.join(', '),
						})}
					{:else}
						{m.settings_cache_empty()}
					{/if}
				</p>
				<button
					type="button"
					class="chip rounded-lg px-3.5 py-1.5 text-xs cursor-pointer"
					onclick={() => void appState.clearCache()}
				>
					{m.settings_cache_clear()}
				</button>
			</div>
		</div>
	</div>
{/if}
