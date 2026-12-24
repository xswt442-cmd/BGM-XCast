import type {
	CharsGraph,
	CoreGraph,
	GraphManifest,
	RuntimeSubjectPatch,
	StaffGraph,
	SubjectTypeKey,
} from '$lib/engine/types';

const DB_NAME = 'bgm-xcast-db';
const DB_VERSION = 1;
const STORE_GRAPHS = 'graphs';
const STORE_PATCHES = 'subjectPatches';
const PATCH_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Configurable base URL for graph shards (swap to R2 CDN URL when needed). */
export const DATA_BASE_URL =
	(import.meta.env.PUBLIC_DATA_BASE_URL as string | undefined)?.replace(/\/+$/, '') || '/data';

interface StoredGraph<T> {
	key: string;
	version: string;
	savedAt: number;
	payload: T;
}

function openDb(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const req = indexedDB.open(DB_NAME, DB_VERSION);
		req.onupgradeneeded = () => {
			const db = req.result;
			if (!db.objectStoreNames.contains(STORE_GRAPHS)) {
				db.createObjectStore(STORE_GRAPHS, { keyPath: 'key' });
			}
			if (!db.objectStoreNames.contains(STORE_PATCHES)) {
				db.createObjectStore(STORE_PATCHES, { keyPath: 'sid' });
			}
		};
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});
}

async function idbGet<T>(storeName: string, key: IDBValidKey): Promise<T | undefined> {
	const db = await openDb();
	try {
		return await new Promise<T | undefined>((resolve, reject) => {
			const tx = db.transaction(storeName, 'readonly');
			const req = tx.objectStore(storeName).get(key);
			req.onsuccess = () => resolve(req.result as T | undefined);
			req.onerror = () => reject(req.error);
		});
	} finally {
		db.close();
	}
}

async function idbPut<T>(storeName: string, value: T): Promise<void> {
	const db = await openDb();
	try {
		await new Promise<void>((resolve, reject) => {
			const tx = db.transaction(storeName, 'readwrite');
			const req = tx.objectStore(storeName).put(value);
			req.onsuccess = () => resolve();
			req.onerror = () => reject(req.error);
		});
	} finally {
		db.close();
	}
}

export async function clearGraphCache(): Promise<void> {
	if (typeof indexedDB === 'undefined') return;
	const db = await openDb();
	try {
		await new Promise<void>((resolve, reject) => {
			const tx = db.transaction([STORE_GRAPHS, STORE_PATCHES], 'readwrite');
			tx.objectStore(STORE_GRAPHS).clear();
			tx.objectStore(STORE_PATCHES).clear();
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
		});
	} finally {
		db.close();
	}
}

export async function getCacheSummary(subjectType: SubjectTypeKey = 'anime'): Promise<{
	version: string | null;
	parts: string[];
	savedAt: number | null;
}> {
	if (typeof indexedDB === 'undefined') return { version: null, parts: [], savedAt: null };
	const parts: string[] = [];
	let version: string | null = null;
	let savedAt: number | null = null;
	for (const part of ['core', 'staff', 'chars']) {
		const row = await idbGet<StoredGraph<unknown>>(STORE_GRAPHS, `${subjectType}:${part}`).catch(() => undefined);
		if (row) {
			parts.push(part);
			version = row.version;
			savedAt = Math.max(savedAt ?? 0, row.savedAt);
		}
	}
	return { version, parts, savedAt };
}

export async function fetchManifest(subjectType: SubjectTypeKey = 'anime'): Promise<GraphManifest> {
	const res = await fetch(`${DATA_BASE_URL}/${subjectType}/manifest.json`, { cache: 'no-cache' });
	if (!res.ok) {
		throw new Error(`Failed to load ${subjectType} manifest: HTTP ${res.status}`);
	}
	return (await res.json()) as GraphManifest;
}

async function fetchJsonWithProgress<T>(url: string, onProgress?: (loaded: number, total: number) => void): Promise<T> {
	const res = await fetch(url);
	if (!res.ok) {
		throw new Error(`Failed to fetch ${url}: HTTP ${res.status}`);
	}
	if (!onProgress || !res.body) {
		return (await res.json()) as T;
	}
	const total = Number(res.headers.get('content-length') || 0);
	const reader = res.body.getReader();
	const chunks: Uint8Array[] = [];
	let loaded = 0;
	while (true) {
		const { done, value } = await reader.read();
		if (done) break;
		chunks.push(value);
		loaded += value.byteLength;
		onProgress(loaded, total);
	}
	const merged = new Uint8Array(loaded);
	let offset = 0;
	for (const chunk of chunks) {
		merged.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return JSON.parse(new TextDecoder('utf-8').decode(merged)) as T;
}

async function loadShard<T>(
	subjectType: SubjectTypeKey,
	part: 'core' | 'staff' | 'chars',
	manifest: GraphManifest,
	onProgress?: (loaded: number, total: number) => void,
): Promise<T> {
	const key = `${subjectType}:${part}`;
	if (typeof indexedDB !== 'undefined') {
		const cached = await idbGet<StoredGraph<T>>(STORE_GRAPHS, key).catch(() => undefined);
		if (cached && cached.version === manifest.version) {
			return cached.payload;
		}
	}
	const fileName = manifest.files[part];
	const payload = await fetchJsonWithProgress<T>(
		`${DATA_BASE_URL}/${subjectType}/${fileName}?v=${encodeURIComponent(manifest.version)}`,
		onProgress,
	);
	if (typeof indexedDB !== 'undefined') {
		await idbPut<StoredGraph<T>>(STORE_GRAPHS, {
			key,
			version: manifest.version,
			savedAt: Date.now(),
			payload,
		}).catch(() => undefined);
	}
	return payload;
}

export async function loadCoreGraph(
	manifest: GraphManifest,
	onProgress?: (loaded: number, total: number) => void,
): Promise<CoreGraph> {
	return loadShard<CoreGraph>(manifest.subjectType, 'core', manifest, onProgress);
}

export async function loadStaffGraph(
	manifest: GraphManifest,
	onProgress?: (loaded: number, total: number) => void,
): Promise<StaffGraph> {
	return loadShard<StaffGraph>(manifest.subjectType, 'staff', manifest, onProgress);
}

export async function loadCharsGraph(
	manifest: GraphManifest,
	onProgress?: (loaded: number, total: number) => void,
): Promise<CharsGraph> {
	return loadShard<CharsGraph>(manifest.subjectType, 'chars', manifest, onProgress);
}

export async function getCachedPatch(sid: number): Promise<RuntimeSubjectPatch | null> {
	if (typeof indexedDB === 'undefined') return null;
	const row = await idbGet<RuntimeSubjectPatch>(STORE_PATCHES, sid).catch(() => undefined);
	if (!row) return null;
	if (Date.now() - row.fetchedAt > PATCH_TTL_MS) return null;
	return row;
}

export async function saveCachedPatch(patch: RuntimeSubjectPatch): Promise<void> {
	if (typeof indexedDB === 'undefined') return;
	await idbPut(STORE_PATCHES, patch).catch(() => undefined);
}
