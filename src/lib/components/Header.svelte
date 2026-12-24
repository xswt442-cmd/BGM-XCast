<script lang="ts">
	import * as m from '$lib/paraglide/messages';
	import { localeState } from '$lib/states/locale.svelte';
	import { themeState } from '$lib/states/theme.svelte';
	import { appState } from '$lib/states/app.svelte';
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

			<button
				type="button"
				class="chip flex h-9 w-9 items-center justify-center rounded-lg cursor-pointer"
				onclick={() => themeState.toggle()}
				aria-label={themeState.mode === 'dark' ? m.nav_theme_light() : m.nav_theme_dark()}
				title={themeState.mode === 'dark' ? m.nav_theme_light() : m.nav_theme_dark()}
				data-testid="theme-toggle"
			>
				{#if themeState.mode === 'dark'}
					<span class="icon-[lucide--sun] h-4 w-4"></span>
				{:else}
					<span class="icon-[lucide--moon] h-4 w-4"></span>
				{/if}
			</button>

			<button
				type="button"
				class="chip flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium cursor-pointer"
				onclick={() => (appState.settingsOpen = true)}
				aria-label={m.nav_settings()}
				data-testid="settings-btn"
			>
				<span class="icon-[lucide--sliders-horizontal] h-4 w-4"></span>
				<span class="hidden sm:inline">{m.nav_settings()}</span>
			</button>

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
