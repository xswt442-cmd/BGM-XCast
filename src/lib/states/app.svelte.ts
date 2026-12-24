import {
	BgmApiError,
	fetchMissingSubjectsPatch,
	fetchSubjectsLivePatch,
	fetchUserCollections,
	fetchUserProfile,
} from '$lib/api/bgmClient';
import {
	clearGraphCache,
	fetchManifest,
	getCacheSummary,
	loadCharsGraph,
	loadCoreGraph,
	loadStaffGraph,
} from '$lib/data/graphStore';
import type {
	CoreGraph,
	DrilldownResult,
	GenderMode,
	GraphManifest,
	PositionsData,
	QueryFilters,
	RankingResult,
	SortDir,
	TabKey,
	UserCollectionItem,
	UserProfile,
} from '$lib/engine/types';
import { EngineClient } from '$lib/workers/engineClient';
import { parseUrlState, serializeUrlState } from '$lib/utils/export';
import { historyState } from './history.svelte';
import { tokenState } from './token.svelte';
import * as m from '$lib/paraglide/messages';

const DEFAULT_STAFF_PRESET = [2, 74, 10, 3, 4, 5, 8, 7, 6, 14, 15, 11, 1];
const DEFAULT_STUDIO_PRESET = [67];
const FETCH_MODE_KEY = 'bgmxcast-fetch-mode';

export type FetchMode = 'cached' | 'live';

function readInitialFetchMode(): FetchMode {
	if (typeof localStorage === 'undefined') return 'cached';
	return localStorage.getItem(FETCH_MODE_KEY) === 'live' ? 'live' : 'cached';
}

function createAppState() {
	const worker = new EngineClient();

	let manifest = $state<GraphManifest | null>(null);
	let positions = $state<PositionsData | null>(null);
	let coreLoaded = $state(false);
	let staffLoaded = $state(false);
	let charsLoaded = $state(false);
	let coreRef: CoreGraph | null = null;

	let userInput = $state('');
	let profile = $state<UserProfile | null>(null);
	let collections = $state<UserCollectionItem[]>([]);
	let viewMode = $state<'table' | 'cards'>('table');

	const filters = $state<QueryFilters>({
		tab: 'cv',
		collectionTypes: [2],
		minWorks: 5,
		excludeMinor: true,
		seiyuOnly: true,
		genderMode: 'split',
		yearFrom: null,
		yearTo: null,
		search: '',
		topN: 100,
		positionIds: [...DEFAULT_STAFF_PRESET],
		studioPositionIds: [...DEFAULT_STUDIO_PRESET],
		sortKey: 'avg',
		sortDir: 'desc',
	});

	let loading = $state(false);
	let fetchMode = $state<FetchMode>(readInitialFetchMode());
	let liveProgress = $state<{ done: number; total: number; cacheHits: number } | null>(null);
	let liveAbort: AbortController | null = null;
	let statusText = $state('');
	let errorText = $state('');
	let result = $state<RankingResult | null>(null);

	let drawerOpen = $state(false);
	let drawerLoading = $state(false);
	let drawerData = $state<DrilldownResult | null>(null);
	let cacheInfo = $state<{ version: string | null; parts: string[]; savedAt: number | null }>({
		version: null,
		parts: [],
		savedAt: null,
	});
	let toast = $state('');
	let toastTimer: ReturnType<typeof setTimeout> | null = null;

	let computeSeq = 0;

	function setFetchMode(mode: FetchMode) {
		fetchMode = mode;
		filters.preferPatch = mode === 'live';
		if (typeof localStorage !== 'undefined') {
			localStorage.setItem(FETCH_MODE_KEY, mode);
		}
	}

	function cancelLiveFetch() {
		liveAbort?.abort();
	}

	function showToast(text: string) {
		toast = text;
		if (toastTimer) clearTimeout(toastTimer);
		toastTimer = setTimeout(() => {
			toast = '';
		}, 2400);
	}

	function syncUrl() {
		if (typeof window === 'undefined') return;
		const qs = serializeUrlState({
			user: profile?.username || userInput.trim(),
			tab: filters.tab,
			minWorks: filters.minWorks,
			excludeMinor: filters.excludeMinor,
			genderMode: filters.genderMode,
			topN: filters.topN,
			sortKey: filters.sortKey,
			sortDir: filters.sortDir,
			view: viewMode,
		});
		const next = `${window.location.pathname}${qs}`;
		if (next !== `${window.location.pathname}${window.location.search}`) {
			window.history.replaceState({}, '', next);
		}
	}

	async function refreshCacheInfo() {
		cacheInfo = await getCacheSummary('anime');
	}

	async function ensureManifestAndCore(): Promise<CoreGraph> {
		if (!manifest) {
			statusText = m.status_loading_manifest();
			manifest = await fetchManifest('anime');
		}
		if (!coreLoaded || !coreRef) {
			statusText = m.status_loading_core();
			const core = await loadCoreGraph(manifest);
			coreRef = core;
			positions = core.positions;
			await worker.setCore(core);
			coreLoaded = true;
			void refreshCacheInfo();
		}
		return coreRef;
	}

	async function ensureStaffLoaded(): Promise<void> {
		if (staffLoaded) return;
		if (!manifest) manifest = await fetchManifest('anime');
		statusText = m.status_loading_staff();
		const staff = await loadStaffGraph(manifest);
		await worker.setStaff(staff);
		staffLoaded = true;
		void refreshCacheInfo();
	}

	async function ensureCharsLoaded(): Promise<void> {
		if (charsLoaded) return;
		if (!manifest) manifest = await fetchManifest('anime');
		const chars = await loadCharsGraph(manifest);
		await worker.setChars(chars);
		charsLoaded = true;
		void refreshCacheInfo();
	}

	async function recompute() {
		if (!coreLoaded || collections.length === 0) return;
		const seq = ++computeSeq;
		const prevLoading = loading;
		if (!prevLoading) statusText = m.status_computing();
		try {
			const res = await worker.compute($state.snapshot(filters));
			if (seq !== computeSeq) return;
			result = res;
			syncUrl();
		} catch (err) {
			if (seq !== computeSeq) return;
			errorText = err instanceof Error ? err.message : String(err);
		} finally {
			if (seq === computeSeq && !prevLoading) {
				statusText = '';
			}
		}
	}

	async function queryUser(rawInput?: string) {
		const target = (rawInput ?? userInput).trim();
		if (!target) return;
		userInput = target;
		errorText = '';
		loading = true;
		drawerOpen = false;
		drawerData = null;

		try {
			const core = await ensureManifestAndCore();
			if (filters.tab !== 'cv') {
				await ensureStaffLoaded();
			}

			const prof = await fetchUserProfile(target, tokenState.token);
			profile = prof;
			historyState.push({ id: prof.id, username: prof.username, nickname: prof.nickname });

			statusText = m.status_loading_collections({ loaded: 0, total: '...' });
			const colls = await fetchUserCollections(prof.username, 2, tokenState.token, (loaded, total) => {
				statusText = m.status_loading_collections({ loaded, total });
			});
			collections = colls;
			await worker.setCollections(colls);

			const posNameToId = new Map<string, number>();
			for (const [idStr, meta] of Object.entries(core.positions.positions)) {
				if (meta.cn) posNameToId.set(meta.cn, Number(idStr));
			}

			if (fetchMode === 'live') {
				filters.preferPatch = true;
				liveAbort = new AbortController();
				const allowed = new Set(filters.collectionTypes);
				const targets = colls.filter((c) => allowed.has(c.type));
				liveProgress = { done: 0, total: targets.length, cacheHits: 0 };
				statusText = m.status_live_fetching({ done: 0, total: targets.length, hits: 0 });
				const patches = await fetchSubjectsLivePatch(targets, posNameToId, tokenState.token, {
					concurrency: 4,
					signal: liveAbort.signal,
					onProgress: (done, total, cacheHits) => {
						liveProgress = { done, total, cacheHits };
						statusText = m.status_live_fetching({ done, total, hits: cacheHits });
					},
				});
				liveAbort = null;
				liveProgress = null;
				await worker.setPatches(patches);
			} else {
				filters.preferPatch = false;
				// Patch newly released anime missing from weekly archive snapshot
				const missing = colls.filter((c) => !core.subjects[String(c.subjectId)]);
				if (missing.length > 0 && missing.length <= 50) {
					statusText = m.status_patching({ done: 0, total: missing.length });
					const patches = await fetchMissingSubjectsPatch(missing, posNameToId, tokenState.token, (done, total) => {
						statusText = m.status_patching({ done, total });
					});
					await worker.setPatches(patches);
				} else {
					await worker.setPatches({});
				}
			}

			statusText = m.status_computing();
			// Adapt default minWorks if user has very few anime (e.g. small fixture/new account)
			if (colls.length > 0 && colls.length < 20 && filters.minWorks > 1) {
				filters.minWorks = 1;
			}
			const res = await worker.compute($state.snapshot(filters));
			result = res;
			syncUrl();
		} catch (err) {
			if (err instanceof BgmApiError && err.status === 404) {
				errorText = m.error_user_not_found();
			} else if (err instanceof BgmApiError && err.status === 429) {
				errorText = m.error_rate_limited();
			} else {
				errorText = m.error_generic({ message: err instanceof Error ? err.message : String(err) });
			}
		} finally {
			loading = false;
			liveAbort = null;
			liveProgress = null;
			statusText = '';
		}
	}

	async function setTab(tab: TabKey) {
		if (filters.tab === tab) return;
		filters.tab = tab;
		filters.sortKey = tab === 'cv' ? 'avg' : 'sw';
		filters.sortDir = 'desc';
		drawerOpen = false;
		drawerData = null;

		if (tab !== 'cv' && !staffLoaded && coreLoaded) {
			loading = true;
			try {
				await ensureStaffLoaded();
			} finally {
				loading = false;
				statusText = '';
			}
		}
		await recompute();
	}

	function toggleSort(key: string) {
		if (filters.sortKey === key) {
			filters.sortDir = filters.sortDir === 'desc' ? 'asc' : 'desc';
		} else {
			filters.sortKey = key;
			filters.sortDir = key === 'name' ? 'asc' : 'desc';
		}
		void recompute();
	}

	function setSort(key: string, dir: SortDir) {
		filters.sortKey = key;
		filters.sortDir = dir;
		void recompute();
	}

	function toggleCollectionType(typeId: number) {
		const idx = filters.collectionTypes.indexOf(typeId);
		if (idx >= 0) {
			if (filters.collectionTypes.length === 1) return; // keep at least one
			filters.collectionTypes = filters.collectionTypes.filter((t) => t !== typeId);
		} else {
			filters.collectionTypes = [...filters.collectionTypes, typeId].sort((a, b) => a - b);
		}
		void recompute();
	}

	function setGenderMode(mode: GenderMode) {
		filters.genderMode = mode;
		void recompute();
	}

	function setPositionIds(ids: number[], target: 'staff' | 'studio' = 'staff') {
		if (target === 'studio') filters.studioPositionIds = [...ids];
		else filters.positionIds = [...ids];
		void recompute();
	}

	async function openDrilldown(entityId: number) {
		if (!coreLoaded) return;
		drawerOpen = true;
		drawerLoading = true;
		drawerData = null;
		try {
			if (filters.tab === 'cv' && !charsLoaded) {
				await ensureCharsLoaded();
			}
			const dd = await worker.drilldown($state.snapshot(filters), entityId);
			drawerData = dd;
		} catch (err) {
			errorText = err instanceof Error ? err.message : String(err);
		} finally {
			drawerLoading = false;
		}
	}

	function closeDrawer() {
		drawerOpen = false;
	}

	async function clearCache() {
		await clearGraphCache();
		coreLoaded = false;
		staffLoaded = false;
		charsLoaded = false;
		coreRef = null;
		await refreshCacheInfo();
		showToast(m.settings_cleared());
	}

	async function initFromUrl() {
		if (typeof window === 'undefined') return;
		void refreshCacheInfo();
		// Softly fetch manifest so user sees snapshot version badge immediately
		fetchManifest('anime')
			.then((mf) => {
				manifest = mf;
			})
			.catch(() => undefined);

		const urlState = parseUrlState(window.location.search);
		filters.tab = urlState.tab;
		if (urlState.minWorks !== undefined) filters.minWorks = urlState.minWorks;
		if (urlState.excludeMinor !== undefined) filters.excludeMinor = urlState.excludeMinor;
		if (urlState.genderMode) filters.genderMode = urlState.genderMode;
		if (urlState.topN !== undefined) filters.topN = urlState.topN;
		if (urlState.sortKey) filters.sortKey = urlState.sortKey;
		if (urlState.sortDir) filters.sortDir = urlState.sortDir;
		if (urlState.view) viewMode = urlState.view;
		if (urlState.user) {
			await queryUser(urlState.user);
		}
	}

	return {
		get manifest() {
			return manifest;
		},
		get positions() {
			return positions;
		},
		get userInput() {
			return userInput;
		},
		set userInput(v: string) {
			userInput = v;
		},
		get profile() {
			return profile;
		},
		get filters() {
			return filters;
		},
		get viewMode() {
			return viewMode;
		},
		set viewMode(v: 'table' | 'cards') {
			viewMode = v;
			syncUrl();
		},
		get loading() {
			return loading;
		},
		get fetchMode() {
			return fetchMode;
		},
		get liveProgress() {
			return liveProgress;
		},
		get statusText() {
			return statusText;
		},
		get errorText() {
			return errorText;
		},
		get result() {
			return result;
		},
		get drawerOpen() {
			return drawerOpen;
		},
		get drawerLoading() {
			return drawerLoading;
		},
		get drawerData() {
			return drawerData;
		},
		get cacheInfo() {
			return cacheInfo;
		},
		get toast() {
			return toast;
		},
		showToast,
		setFetchMode,
		cancelLiveFetch,
		refreshCacheInfo,
		queryUser,
		recompute,
		setTab,
		toggleSort,
		setSort,
		toggleCollectionType,
		setGenderMode,
		setPositionIds,
		openDrilldown,
		closeDrawer,
		clearCache,
		initFromUrl,
		dispose: () => worker.dispose(),
	};
}

export const appState = createAppState();
