<script lang="ts">
	import * as m from '$lib/paraglide/messages';
	import { appState } from '$lib/states/app.svelte';
</script>

{#if appState.profile && appState.result}
	<section class="card-surface flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
		<div class="flex items-center gap-3 min-w-0">
			{#if appState.profile.avatarUrl}
				<img
					src={appState.profile.avatarUrl}
					alt={appState.profile.nickname}
					class="h-12 w-12 shrink-0 rounded-full border object-cover"
					style="border-color: var(--border);"
				/>
			{:else}
				<div
					class="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-lg font-bold"
					style="background: var(--brand-soft); color: var(--brand);"
				>
					{appState.profile.nickname.slice(0, 1).toUpperCase()}
				</div>
			{/if}
			<div class="min-w-0">
				<div class="flex items-center gap-2">
					<h2 class="truncate text-base font-bold" data-testid="profile-nickname">{appState.profile.nickname}</h2>
					<span class="num shrink-0 text-xs" style="color: var(--fg-muted);">UID {appState.profile.id}</span>
				</div>
				<a
					href={`https://bgm.tv/user/${encodeURIComponent(appState.profile.username)}`}
					target="_blank"
					rel="noopener noreferrer"
					class="inline-flex items-center gap-1 text-xs hover:underline"
					style="color: var(--cyan);"
				>
					<span>bgm.tv/user/{appState.profile.username}</span>
					<span class="icon-[lucide--external-link] h-3 w-3"></span>
				</a>
			</div>
		</div>

		<div class="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-center sm:gap-6">
			<div>
				<div class="text-[11px]" style="color: var(--fg-muted);">{m.summary_matched()}</div>
				<div class="font-pixel text-sm sm:text-base num" data-testid="summary-matched">
					{appState.result.summary.matchedAnime}
				</div>
			</div>
			<div>
				<div class="text-[11px]" style="color: var(--fg-muted);">{m.summary_rated()}</div>
				<div class="font-pixel text-sm sm:text-base num">{appState.result.summary.ratedAnime}</div>
			</div>
			<div>
				<div class="text-[11px]" style="color: var(--fg-muted);">{m.summary_mean()}</div>
				<div class="font-pixel text-sm sm:text-base num" style="color: var(--brand);">
					{appState.result.summary.meanScore !== null ? appState.result.summary.meanScore.toFixed(2) : '—'}
				</div>
			</div>
			<div>
				<div class="text-[11px]" style="color: var(--fg-muted);">{m.summary_entities()}</div>
				<div class="font-pixel text-sm sm:text-base num" style="color: var(--cyan);">
					{appState.result.summary.entityCount}
				</div>
			</div>
			{#if appState.result.summary.patchedCount > 0}
				<div>
					<div class="text-[11px]" style="color: var(--fg-muted);">{m.summary_patched()}</div>
					<div class="font-pixel text-sm sm:text-base num">+{appState.result.summary.patchedCount}</div>
				</div>
			{/if}
		</div>
	</section>
{/if}
