<script lang="ts">
	import * as m from '$lib/paraglide/messages';
	import { localeState } from '$lib/states/locale.svelte';
	import { themeState, type ThemeMode } from '$lib/states/theme.svelte';
	import { tokenState } from '$lib/states/token.svelte';
	import { appState } from '$lib/states/app.svelte';
	import Popover from './Popover.svelte';

	let tokenDraft = $state(tokenState.token);

	const themes: { key: ThemeMode; label: () => string; icon: string; bg: string; surface: string; accent: string }[] = [
		{
			key: 'sun',
			label: () => m.theme_sun(),
			icon: 'icon-[lucide--sun]',
			bg: '#f9f5ec',
			surface: '#fffdf8',
			accent: '#ff2e93',
		},
		{
			key: 'dark',
			label: () => m.theme_dark(),
			icon: 'icon-[lucide--moon]',
			bg: '#121520',
			surface: '#1e2333',
			accent: '#38bdf8',
		},
		{
			key: 'sky',
			label: () => m.theme_sky(),
			icon: 'icon-[lucide--cloud-sun]',
			bg: '#f2f7fd',
			surface: '#ffffff',
			accent: '#0284c7',
		},
	];

	const activeTheme = $derived(themes.find((t) => t.key === themeState.mode) ?? themes[0]);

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

<header
	class="sticky top-0 z-30 border-b backdrop-blur-md"
	style="background: color-mix(in srgb, var(--surface) 88%, transparent); border-color: var(--border);"
>
	<div class="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
		<a href="/" class="flex items-center gap-3 min-w-0">
			<img src="/logo-128.png" alt="BGM-XCast" class="h-9 w-9 rounded-lg object-contain" />
			<div class="min-w-0">
				<div class="font-pixel text-sm sm:text-base tracking-wide" style="color: var(--fg);">
					BGM-<span style="color: var(--brand);">X</span>Cast
				</div>
				<p class="hidden truncate text-xs sm:block" style="color: var(--fg-muted);">
					{m.app_tagline()}
				</p>
			</div>
		</a>

		<div class="flex items-center gap-1.5 sm:gap-2">
			<button
				type="button"
				class="chip flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium cursor-pointer"
				onclick={() => localeState.toggle()}
				aria-label="Toggle language"
				data-testid="locale-toggle"
			>
				<span class="icon-[lucide--languages] h-4 w-4"></span>
				<span>{localeState.current === 'zh' ? 'EN' : '中'}</span>
			</button>

			<!-- 3-scheme theme dropdown -->
			<Popover align="right" widthClass="w-44">
				{#snippet trigger({ toggle })}
					<button
						type="button"
						class="chip flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium cursor-pointer"
						onclick={toggle}
						aria-label={activeTheme.label()}
						data-testid="theme-trigger"
					>
						<span class="{activeTheme.icon} h-4 w-4"></span>
						<span class="hidden sm:inline">{activeTheme.label()}</span>
						<span class="icon-[lucide--chevron-down] h-3.5 w-3.5 opacity-60"></span>
					</button>
				{/snippet}
				{#snippet content({ close })}
					<div class="space-y-0.5">
						{#each themes as t (t.key)}
							<button
								type="button"
								data-testid={`theme-opt-${t.key}`}
								class="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs transition cursor-pointer hover:bg-[var(--surface-subtle)]"
								style="color: {themeState.mode === t.key
									? 'var(--brand)'
									: 'var(--fg)'}; font-weight: {themeState.mode === t.key ? '600' : '400'};"
								onclick={() => {
									themeState.set(t.key);
									close();
								}}
							>
								<span class="flex items-center gap-2">
									<span
										class="inline-flex h-4 w-4 overflow-hidden rounded-full border"
										style="border-color: var(--border); background: linear-gradient(135deg, {t.bg} 50%, {t.accent} 50%);"
									></span>
									<span>{t.label()}</span>
								</span>
								{#if themeState.mode === t.key}
									<span class="icon-[lucide--check] h-3.5 w-3.5"></span>
								{/if}
							</button>
						{/each}
					</div>
				{/snippet}
			</Popover>

			<!-- Anchored settings dropdown -->
			<Popover
				align="right"
				widthClass="w-[340px]"
				onopen={() => {
					tokenDraft = tokenState.token;
					void appState.refreshCacheInfo();
				}}
			>
				{#snippet trigger({ toggle, open })}
					<button
						type="button"
						class="chip flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium cursor-pointer {open
							? 'chip-active'
							: ''}"
						onclick={toggle}
						aria-label={m.nav_settings()}
						data-testid="settings-btn"
					>
						<span class="icon-[lucide--sliders-horizontal] h-4 w-4"></span>
						<span class="hidden sm:inline">{m.nav_settings()}</span>
					</button>
				{/snippet}
				{#snippet content({ close })}
					<div class="space-y-4 p-2.5" data-testid="settings-popover">
						<div class="flex items-center justify-between">
							<h2 class="text-sm font-semibold">{m.settings_title()}</h2>
							<button
								type="button"
								class="chip flex h-6 w-6 items-center justify-center rounded-md cursor-pointer"
								onclick={close}
								aria-label={m.drawer_close()}
							>
								<span class="icon-[lucide--x] h-3.5 w-3.5"></span>
							</button>
						</div>

						<div class="space-y-2">
							<label for="bgm-token-input" class="block text-xs font-medium">{m.settings_token_label()}</label>
							<p class="text-[11px] leading-relaxed" style="color: var(--fg-muted);">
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
								class="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none focus:border-[var(--brand)]"
								style="background: var(--surface-subtle); border-color: var(--border); color: var(--fg);"
							/>
							<div class="flex gap-2">
								<button
									type="button"
									class="btn-brand rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
									onclick={saveToken}
								>
									{m.settings_token_save()}
								</button>
								<button type="button" class="chip rounded-lg px-3.5 py-1.5 text-xs cursor-pointer" onclick={clearToken}>
									{m.settings_token_clear()}
								</button>
							</div>
						</div>

						<div class="space-y-2 border-t pt-3" style="border-color: var(--border);">
							<h3 class="text-xs font-medium">{m.settings_cache_title()}</h3>
							<p class="text-[11px]" style="color: var(--fg-muted);">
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
								class="chip rounded-lg px-3 py-1.5 text-xs cursor-pointer"
								onclick={() => void appState.clearCache()}
							>
								{m.settings_cache_clear()}
							</button>
						</div>
					</div>
				{/snippet}
			</Popover>

			<a
				href="https://github.com/xswt442-cmd/BGM-XCast"
				target="_blank"
				rel="noopener noreferrer"
				class="chip flex h-9 w-9 items-center justify-center rounded-lg"
				aria-label={m.footer_open_source()}
				title={m.footer_open_source()}
			>
				<span class="icon-[lucide--github] h-4 w-4"></span>
			</a>
		</div>
	</div>
</header>
