<script lang="ts">
	import * as m from '$lib/paraglide/messages';
	import { appState } from '$lib/states/app.svelte';
	import { localeState } from '$lib/states/locale.svelte';

	function roleLabel(rt?: number): string {
		switch (rt) {
			case 1:
				return m.role_1();
			case 2:
				return m.role_2();
			case 3:
				return m.role_3();
			case 4:
				return m.role_4();
			case 5:
				return m.role_5();
			case 6:
				return m.role_6();
			default:
				return '';
		}
	}

	function positionLabel(posId?: number): string {
		if (!posId) return '';
		const meta = appState.positions?.positions[String(posId)];
		if (!meta) return `#${posId}`;
		return localeState.current === 'en' && meta.en ? meta.en : meta.cn || meta.en;
	}
</script>

{#if appState.drawerOpen}
	<div
		class="fixed inset-0 z-40 flex justify-end bg-black/45 backdrop-blur-xs"
		role="dialog"
		aria-modal="true"
		tabindex="-1"
		data-testid="detail-drawer"
		onclick={(e) => {
			if (e.target === e.currentTarget) appState.closeDrawer();
		}}
		onkeydown={(e) => {
			if (e.key === 'Escape') appState.closeDrawer();
		}}
	>
		<aside
			class="flex h-full w-full max-w-lg flex-col border-l shadow-2xl"
			style="background: var(--surface); border-color: var(--border);"
		>
			<div class="flex items-start justify-between gap-3 border-b p-4" style="border-color: var(--border);">
				<div class="min-w-0">
					{#if appState.drawerData}
						<h2 class="truncate text-base font-bold">
							{localeState.current === 'zh' && appState.drawerData.cnName
								? appState.drawerData.cnName
								: appState.drawerData.name}
						</h2>
						{#if localeState.current === 'zh' && appState.drawerData.cnName && appState.drawerData.cnName !== appState.drawerData.name}
							<p class="truncate text-xs" style="color: var(--fg-muted);">{appState.drawerData.name}</p>
						{/if}
						<div class="mt-1.5 flex items-center gap-3 text-xs">
							<span style="color: var(--fg-muted);">
								{m.drawer_works_count({ count: appState.drawerData.works.length })}
							</span>
							<a
								href={`https://bgm.tv/person/${appState.drawerData.entityId}`}
								target="_blank"
								rel="noopener noreferrer"
								class="inline-flex items-center gap-1 hover:underline"
								style="color: var(--cyan);"
							>
								<span>{m.drawer_open_bgm()}</span>
								<span class="icon-[lucide--external-link] h-3 w-3"></span>
							</a>
						</div>
					{:else}
						<h2 class="text-sm font-medium" style="color: var(--fg-muted);">{m.status_loading_chars()}</h2>
					{/if}
				</div>
				<button
					type="button"
					class="chip flex h-8 w-8 shrink-0 items-center justify-center rounded-lg cursor-pointer"
					onclick={() => appState.closeDrawer()}
					aria-label={m.drawer_close()}
					data-testid="drawer-close"
				>
					<span class="icon-[lucide--x] h-4 w-4"></span>
				</button>
			</div>

			<div class="flex-1 overflow-y-auto p-4">
				{#if appState.drawerLoading}
					<div class="flex items-center justify-center gap-2 py-12 text-xs" style="color: var(--fg-muted);">
						<span class="icon-[lucide--loader-2] h-4 w-4 animate-spin"></span>
						<span>{m.search_loading()}</span>
					</div>
				{:else if appState.drawerData}
					<ul class="space-y-2.5">
						{#each appState.drawerData.works as work (work.subjectId)}
							<li class="rounded-lg border p-3" style="background: var(--surface-subtle); border-color: var(--border);">
								<div class="flex items-start justify-between gap-2">
									<a
										href={`https://bgm.tv/subject/${work.subjectId}`}
										target="_blank"
										rel="noopener noreferrer"
										class="text-sm font-semibold hover:underline"
									>
										{work.title}
									</a>
									{#if work.year > 0}
										<span class="num shrink-0 text-[11px]" style="color: var(--fg-muted);">{work.year}</span>
									{/if}
								</div>

								<div class="mt-1.5 flex flex-wrap items-center gap-1.5">
									{#each work.roles as role, idx (idx)}
										{#if role.characterName}
											<span
												class="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px]"
												style="background: var(--surface); border: 1px solid var(--border);"
											>
												<span>{role.characterName}</span>
												{#if role.roleType}
													<span style="color: {role.roleType === 1 ? 'var(--brand)' : 'var(--fg-muted)'};">
														{roleLabel(role.roleType)}
													</span>
												{/if}
											</span>
										{:else if role.positionId}
											<span
												class="rounded-md px-2 py-0.5 text-[11px]"
												style="background: var(--cyan-soft); color: var(--cyan);"
											>
												{positionLabel(role.positionId)}
											</span>
										{/if}
									{/each}
								</div>

								<div class="mt-2 flex items-center gap-4 text-[11px] num" style="color: var(--fg-muted);">
									<span>
										{m.drawer_user_score()}:
										<strong style="color: var(--brand);">{work.userRate ?? '—'}</strong>
									</span>
									<span>
										{m.drawer_site_score()}:
										<strong>{work.siteScore !== null ? work.siteScore.toFixed(1) : '—'}</strong>
									</span>
								</div>
							</li>
						{/each}
					</ul>
				{/if}
			</div>
		</aside>
	</div>
{/if}
