import {
	BgmApiError,
	fetchMissingSubjectsPatch,
	fetchSubjectsLivePatch,
	fetchUserCollections,
	fetchUserProfile,
	mergeSubjectPatch,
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
	RuntimeSubjectPatch,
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
		excludeNarration: false,
		excludeCameo: false,
		excludeNonJpDub: false,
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
		metricFilters: {},
	});

	let loading = $state(false);
	let fetchMode = $state<FetchMode>(readInitialFetchMode());
	let liveProgress = $state<{ done: number; total: number; cacheHits: number } | null>(null);
	let queryAbort: AbortController | null = null;
	let patchAbort: AbortController | null = null;
	let currentPatches: Record<string, RuntimeSubjectPatch> = {};
	let failedPatchItems = $state<UserCollectionItem[]>([]);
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
	let querySeq = 0;

	function setFetchMode(mode: FetchMode) {
		fetchMode = mode;
		filters.preferPatch = mode === 'live';
		if (typeof localStorage !== 'undefined') {
			localStorage.setItem(FETCH_MODE_KEY, mode);
		}
	}

	function cancelLiveFetch() {
		patchAbort?.abort();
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
			excludeNarration: filters.excludeNarration,
			excludeCameo: filters.excludeCameo,
			excludeNonJpDub: filters.excludeNonJpDub,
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
		if (!coreLoaded || loading || collections.length === 0) return;
		const seq = ++computeSeq;
		statusText = m.status_computing();
		try {
			const res = await worker.compute($state.snapshot(filters));
			if (seq !== computeSeq) return;
			result = res;
			syncUrl();
		} catch (err) {
			if (seq !== computeSeq) return;
			errorText = err instanceof Error ? err.message : String(err);
		} finally {
			if (seq === computeSeq) {
				statusText = '';
			}
		}
	}

	async function queryUser(rawInput?: string) {
		const target = (rawInput ?? userInput).trim();
		if (!target) return;
		queryAbort?.abort();
		patchAbort?.abort();
		const controller = new AbortController();
		queryAbort = controller;
		patchAbort = null;
		const seq = ++querySeq;
		computeSeq += 1;

		userInput = target;
		errorText = '';
		loading = true;
		drawerOpen = false;
		drawerData = null;

		try {
			const core = await ensureManifestAndCore();
			if (seq !== querySeq) return;
			if (filters.tab !== 'cv') {
				await ensureStaffLoaded();
				if (seq !== querySeq) return;
			}

			const prof = await fetchUserProfile(target, tokenState.token, controller.signal);
			if (seq !== querySeq) return;

			statusText = m.status_loading_collections({ loaded: 0, total: '...' });
			const colls = await fetchUserCollections(
				prof.username,
				2,
				tokenState.token,
				(loaded, total) => {
					if (seq === querySeq) {
						statusText = m.status_loading_collections({ loaded, total });
					}
				},
				controller.signal,
			);
			if (seq !== querySeq) return;

			const posNameToId = new Map<string, number>();
			for (const [idStr, meta] of Object.entries(core.positions.positions)) {
				if (meta.cn) posNameToId.set(meta.cn, Number(idStr));
			}

			let nextPatches: Record<string, RuntimeSubjectPatch> = {};
			let nextFailed: UserCollectionItem[] = [];
			const preferPatch = fetchMode === 'live';

			if (preferPatch) {
				const allowed = new Set(filters.collectionTypes);
				const targets = colls.filter((c) => allowed.has(c.type));
				const pController = new AbortController();
				patchAbort = pController;
				const patchSignal = AbortSignal.any([controller.signal, pController.signal]);
				liveProgress = { done: 0, total: targets.length, cacheHits: 0 };
				statusText = m.status_live_fetching({ done: 0, total: targets.length, hits: 0 });
				const patchRes = await fetchSubjectsLivePatch(targets, posNameToId, tokenState.token, {
					concurrency: 4,
					signal: patchSignal,
					onProgress: (done, total, cacheHits) => {
						if (seq === querySeq) {
							liveProgress = { done, total, cacheHits };
							statusText = m.status_live_fetching({ done, total, hits: cacheHits });
						}
					},
				});
				patchAbort = null;
				if (seq !== querySeq) return;
				liveProgress = null;
				nextPatches = patchRes.patches;
				nextFailed = patchRes.failedItems;
			} else {
				// Patch newly released anime missing from weekly archive snapshot
				const missing = colls.filter((c) => !core.subjects[String(c.subjectId)]);
				if (missing.length > 0 && missing.length <= 50) {
					const pController = new AbortController();
					patchAbort = pController;
					const patchSignal = AbortSignal.any([controller.signal, pController.signal]);
					statusText = m.status_patching({ done: 0, total: missing.length });
					const patchRes = await fetchMissingSubjectsPatch(
						missing,
						posNameToId,
						tokenState.token,
						(done, total) => {
							if (seq === querySeq) {
								statusText = m.status_patching({ done, total });
							}
						},
						patchSignal,
					);
					patchAbort = null;
					if (seq !== querySeq) return;
					nextPatches = patchRes.patches;
					nextFailed = patchRes.failedItems;
				}
			}

			const nextFilters: QueryFilters = $state.snapshot(filters);
			nextFilters.preferPatch = preferPatch;
			// Adapt default minWorks if user has very few anime (e.g. small fixture/new account)
			if (colls.length > 0 && colls.length < 20 && nextFilters.minWorks > 1) {
				nextFilters.minWorks = 1;
			}

			statusText = m.status_computing();
			await worker.setCollections(colls);
			await worker.setPatches(nextPatches);
			const res = await worker.compute(nextFilters);
			if (seq !== querySeq) return;

			// Atomically commit profile, collections, patches, and ranking result together.
			filters.preferPatch = nextFilters.preferPatch;
			filters.minWorks = nextFilters.minWorks;
			profile = prof;
			collections = colls;
			currentPatches = nextPatches;
			failedPatchItems = nextFailed;
			result = res;
			historyState.push({ id: prof.id, username: prof.username, nickname: prof.nickname });
			syncUrl();
		} catch (err) {
			if (seq !== querySeq) return;
			if (err instanceof DOMException && err.name === 'AbortError') return;
			if (err instanceof BgmApiError && err.status === 404) {
				errorText = m.error_user_not_found();
			} else if (err instanceof BgmApiError && err.status === 429) {
				errorText = m.error_rate_limited();
			} else {
				errorText = m.error_generic({ message: err instanceof Error ? err.message : String(err) });
			}
		} finally {
			if (seq === querySeq) {
				loading = false;
				queryAbort = null;
				patchAbort = null;
				liveProgress = null;
				statusText = '';
			}
		}
	}

	async function retryFailedPatches() {
		if (!coreRef || loading || failedPatchItems.length === 0) return;
		const targets = [...failedPatchItems];
		const controller = new AbortController();
		const pController = new AbortController();
		queryAbort = controller;
		patchAbort = pController;
		const patchSignal = AbortSignal.any([controller.signal, pController.signal]);
		const seq = ++querySeq;
		loading = true;
		errorText = '';

		try {
			const posNameToId = new Map<string, number>();
			for (const [idStr, meta] of Object.entries(coreRef.positions.positions)) {
				if (meta.cn) posNameToId.set(meta.cn, Number(idStr));
			}
			liveProgress = { done: 0, total: targets.length, cacheHits: 0 };
			statusText = m.status_live_fetching({ done: 0, total: targets.length, hits: 0 });
			const patchRes = await fetchSubjectsLivePatch(targets, posNameToId, tokenState.token, {
				concurrency: 4,
				signal: patchSignal,
				existingPatches: currentPatches,
				onProgress: (done, total, cacheHits) => {
					if (seq === querySeq) {
						liveProgress = { done, total, cacheHits };
						statusText = m.status_live_fetching({ done, total, hits: cacheHits });
					}
				},
			});
			patchAbort = null;
			if (seq !== querySeq) return;

			const merged: Record<string, RuntimeSubjectPatch> = { ...currentPatches };
			for (const [sid, p] of Object.entries(patchRes.patches)) {
				merged[sid] = mergeSubjectPatch(merged[sid], p);
			}
			await worker.setPatches(merged);
			const res = await worker.compute($state.snapshot(filters));
			if (seq !== querySeq) return;

			currentPatches = merged;
			failedPatchItems = patchRes.failedItems;
			result = res;
			syncUrl();
		} catch (err) {
			if (seq !== querySeq) return;
			if (err instanceof DOMException && err.name === 'AbortError') return;
			errorText = m.error_generic({ message: err instanceof Error ? err.message : String(err) });
		} finally {
			if (seq === querySeq) {
				loading = false;
				queryAbort = null;
				patchAbort = null;
				liveProgress = null;
				statusText = '';
			}
		}
	}

	async function setTab(tab: TabKey) {
		if (loading || filters.tab === tab) return;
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
		if (loading) return;
		if (filters.sortKey === key) {
			filters.sortDir = filters.sortDir === 'desc' ? 'asc' : 'desc';
		} else {
			filters.sortKey = key;
			filters.sortDir = key === 'name' ? 'asc' : 'desc';
		}
		void recompute();
	}

	function setSort(key: string, dir: SortDir) {
		if (loading) return;
		filters.sortKey = key;
		filters.sortDir = dir;
		void recompute();
	}

	function toggleCollectionType(typeId: number) {
		if (loading) return;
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
		if (loading) return;
		filters.genderMode = mode;
		void recompute();
	}

	function setPositionIds(ids: number[], target: 'staff' | 'studio' = 'staff') {
		if (loading) return;
		if (target === 'studio') filters.studioPositionIds = [...ids];
		else filters.positionIds = [...ids];
		void recompute();
	}

	function setMetricFilter(key: string, bound: 'min' | 'max', value: number | null) {
		if (loading) return;
		const current = { ...(filters.metricFilters ?? {}) };
		const nextRange = { ...(current[key] ?? {}) };
		if (value === null || !Number.isFinite(value)) {
			delete nextRange[bound];
		} else {
			nextRange[bound] = value;
		}
		if (nextRange.min === undefined && nextRange.max === undefined) {
			delete current[key];
		} else {
			current[key] = nextRange;
		}
		filters.metricFilters = current;
		void recompute();
	}

	function resetMetricFilters() {
		if (loading) return;
		filters.minWorks = collections.length > 0 && collections.length < 20 ? 1 : 5;
		filters.metricFilters = {};
		void recompute();
	}

	async function openDrilldown(entityId: number) {
		if (!coreLoaded || loading) return;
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
		queryAbort?.abort();
		patchAbort?.abort();
		queryAbort = null;
		patchAbort = null;
		querySeq += 1;
		computeSeq += 1;
		await clearGraphCache();
		coreLoaded = false;
		staffLoaded = false;
		charsLoaded = false;
		coreRef = null;
		profile = null;
		collections = [];
		currentPatches = {};
		failedPatchItems = [];
		result = null;
		drawerOpen = false;
		drawerData = null;
		loading = false;
		liveProgress = null;
		statusText = '';
		errorText = '';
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
		if (urlState.excludeNarration !== undefined) filters.excludeNarration = urlState.excludeNarration;
		if (urlState.excludeCameo !== undefined) filters.excludeCameo = urlState.excludeCameo;
		if (urlState.excludeNonJpDub !== undefined) filters.excludeNonJpDub = urlState.excludeNonJpDub;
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
		get failedPatchCount() {
			return failedPatchItems.length;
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
		retryFailedPatches,
		refreshCacheInfo,
		queryUser,
		recompute,
		setTab,
		toggleSort,
		setSort,
		toggleCollectionType,
		setGenderMode,
		setPositionIds,
		setMetricFilter,
		resetMetricFilters,
		openDrilldown,
		closeDrawer,
		clearCache,
		initFromUrl,
		dispose: () => worker.dispose(),
	};
}

export const appState = createAppState();
