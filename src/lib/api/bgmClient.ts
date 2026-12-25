import pLimit from 'p-limit';
import type { PersonTuple, RuntimeSubjectPatch, UserCollectionItem, UserProfile } from '$lib/engine/types';
import { getCachedPatch, saveCachedPatch } from '$lib/data/graphStore';

const BGM_API_BASE = 'https://api.bgm.tv';
const REQUEST_TIMEOUT_MS = 15_000;

const RELATION_TO_ROLE: Record<string, number> = {
	主角: 1,
	配角: 2,
	客串: 3,
	闲角: 4,
	旁白: 5,
	声库: 6,
};

export class BgmApiError extends Error {
	status: number;
	constructor(status: number, message: string) {
		super(message);
		this.name = 'BgmApiError';
		this.status = status;
	}
}

async function bgmGet<T>(path: string, token?: string, signal?: AbortSignal, retries = 3): Promise<T> {
	const headers = new Headers();
	if (token?.trim()) {
		headers.set('Authorization', `Bearer ${token.trim()}`);
	}
	for (let attempt = 0; attempt <= retries; attempt += 1) {
		if (signal?.aborted) {
			throw new DOMException('Aborted', 'AbortError');
		}
		const timeoutSignal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
		const reqSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;
		const res = await fetch(`${BGM_API_BASE}${path}`, {
			headers,
			signal: reqSignal,
		});
		if (res.status === 429 && attempt < retries) {
			const waitMs = 1200 * (attempt + 1);
			await new Promise((r) => setTimeout(r, waitMs));
			continue;
		}
		if (!res.ok) {
			throw new BgmApiError(res.status, `Bangumi API error ${res.status} on ${path}`);
		}
		return (await res.json()) as T;
	}
	throw new BgmApiError(429, `Bangumi API rate limited on ${path}`);
}

interface RawUser {
	id: number;
	username: string;
	nickname?: string;
	avatar?: { medium?: string; large?: string; small?: string };
}

export async function fetchUserProfile(
	usernameOrUid: string,
	token?: string,
	signal?: AbortSignal,
): Promise<UserProfile> {
	const id = encodeURIComponent(usernameOrUid.trim());
	const data = await bgmGet<RawUser>(`/v0/users/${id}`, token, signal);
	return {
		id: data.id,
		username: data.username || usernameOrUid.trim(),
		nickname: data.nickname || data.username || usernameOrUid.trim(),
		avatarUrl: data.avatar?.medium || data.avatar?.large || data.avatar?.small || '',
	};
}

interface RawCollectionResponse {
	data: Array<{
		subject_id: number;
		type: number;
		rate?: number;
		subject?: {
			name?: string;
			name_cn?: string;
			date?: string;
			score?: number;
		};
	}>;
	total: number;
	limit: number;
	offset: number;
}

export async function fetchUserCollections(
	username: string,
	subjectTypeId = 2,
	token?: string,
	onProgress?: (loaded: number, total: number) => void,
	signal?: AbortSignal,
): Promise<UserCollectionItem[]> {
	const enc = encodeURIComponent(username);
	const pageSize = 100;
	const first = await bgmGet<RawCollectionResponse>(
		`/v0/users/${enc}/collections?subject_type=${subjectTypeId}&limit=${pageSize}&offset=0`,
		token,
		signal,
	);
	const total = first.total ?? first.data.length;
	const items = first.data.map(normalizeCollection);
	onProgress?.(items.length, total);

	if (total > pageSize && first.data.length === pageSize) {
		const offsets: number[] = [];
		for (let off = pageSize; off < total; off += pageSize) {
			offsets.push(off);
		}
		const limit = pLimit(4);
		const pages = await Promise.all(
			offsets.map((off) =>
				limit(async () => {
					const page = await bgmGet<RawCollectionResponse>(
						`/v0/users/${enc}/collections?subject_type=${subjectTypeId}&limit=${pageSize}&offset=${off}`,
						token,
						signal,
					);
					const normalized = page.data.map(normalizeCollection);
					onProgress?.(Math.min(items.length + normalized.length, total), total);
					return normalized;
				}),
			),
		);
		for (const page of pages) {
			items.push(...page);
		}
	}

	// Deduplicate by subjectId keeping latest entry
	const map = new Map<number, UserCollectionItem>();
	for (const item of items) {
		map.set(item.subjectId, item);
	}
	return Array.from(map.values());
}

function normalizeCollection(row: RawCollectionResponse['data'][number]): UserCollectionItem {
	const date = row.subject?.date || '';
	const year = date.length >= 4 && /^\d{4}/.test(date) ? Number(date.slice(0, 4)) : 0;
	return {
		subjectId: row.subject_id,
		type: row.type,
		rate: typeof row.rate === 'number' && row.rate > 0 ? row.rate : 0,
		name: row.subject?.name || String(row.subject_id),
		nameCn: row.subject?.name_cn || row.subject?.name || String(row.subject_id),
		year,
		siteScore: typeof row.subject?.score === 'number' && row.subject.score > 0 ? row.subject.score : 0,
	};
}

interface RawSubjectCharacter {
	id: number;
	name?: string;
	relation?: string;
	actors?: Array<{
		id: number;
		name?: string;
		career?: string[];
		type?: number;
	}>;
}

interface RawSubjectPerson {
	id: number;
	name?: string;
	relation?: string;
	type?: number;
	career?: string[];
}

export interface LivePatchResult {
	patches: Record<string, RuntimeSubjectPatch>;
	failedItems: UserCollectionItem[];
}

export function mergeSubjectPatch(
	prev: RuntimeSubjectPatch | undefined,
	next: RuntimeSubjectPatch,
): RuntimeSubjectPatch {
	if (!prev) return next;
	const cvEdges = next.cvEdges !== undefined ? next.cvEdges : prev.cvEdges;
	const characters = next.cvEdges !== undefined ? next.characters : prev.characters;
	const staffEdges = next.staffEdges !== undefined ? next.staffEdges : prev.staffEdges;
	return {
		sid: next.sid,
		fetchedAt: Math.max(prev.fetchedAt, next.fetchedAt),
		subject: next.subject,
		persons: { ...prev.persons, ...next.persons },
		characters,
		cvEdges,
		staffEdges,
	};
}

export async function fetchSubjectsLivePatch(
	items: UserCollectionItem[],
	positionNameToId: Map<string, number>,
	token?: string,
	options?: {
		concurrency?: number;
		signal?: AbortSignal;
		existingPatches?: Record<string, RuntimeSubjectPatch>;
		onProgress?: (done: number, total: number, cacheHits: number) => void;
	},
): Promise<LivePatchResult> {
	const out: Record<string, RuntimeSubjectPatch> = {};
	const failedItems: UserCollectionItem[] = [];
	if (items.length === 0) return { patches: out, failedItems };
	const limit = pLimit(options?.concurrency ?? 4);
	let done = 0;
	let cacheHits = 0;

	await Promise.all(
		items.map((item) =>
			limit(async () => {
				if (options?.signal?.aborted) {
					failedItems.push(item);
					return;
				}
				try {
					const cached = await getCachedPatch(item.subjectId);
					if (cached) {
						out[String(item.subjectId)] = cached;
						cacheHits += 1;
						return;
					}

					let charsOk = false;
					let personsOk = false;
					let chars: RawSubjectCharacter[] = [];
					let persons: RawSubjectPerson[] = [];

					const [charsRes, personsRes] = await Promise.all([
						bgmGet<RawSubjectCharacter[]>(`/v0/subjects/${item.subjectId}/characters`, token, options?.signal).then(
							(data) => ({ ok: true as const, data }),
							(err: unknown) => {
								if (err instanceof DOMException && err.name === 'AbortError') throw err;
								return { ok: false as const };
							},
						),
						bgmGet<RawSubjectPerson[]>(`/v0/subjects/${item.subjectId}/persons`, token, options?.signal).then(
							(data) => ({ ok: true as const, data }),
							(err: unknown) => {
								if (err instanceof DOMException && err.name === 'AbortError') throw err;
								return { ok: false as const };
							},
						),
					]);
					if (options?.signal?.aborted) {
						failedItems.push(item);
						return;
					}

					if (charsRes.ok) {
						charsOk = true;
						chars = charsRes.data;
					}
					if (personsRes.ok) {
						personsOk = true;
						persons = personsRes.data;
					}

					if (!charsOk && !personsOk) {
						failedItems.push(item);
						return;
					}

					const personMap: Record<string, PersonTuple> = {};
					const charMap: Record<string, string> = {};
					const cvEdges: number[] | undefined = charsOk ? [] : undefined;
					const staffEdges: number[] | undefined = personsOk ? [] : undefined;

					if (cvEdges) {
						for (const ch of chars) {
							const rt = RELATION_TO_ROLE[ch.relation || ''] || 2;
							charMap[String(ch.id)] = ch.name || '';
							for (const actor of ch.actors || []) {
								const isSeiyu = (actor.career || []).includes('seiyu') ? 1 : 0;
								personMap[String(actor.id)] = [actor.name || '', '', actor.type || 1, '', isSeiyu];
								cvEdges.push(actor.id, ch.id, rt);
							}
						}
					}
					if (staffEdges) {
						for (const p of persons) {
							const posId = positionNameToId.get(p.relation || '');
							if (!posId) continue;
							const isSeiyu = (p.career || []).includes('seiyu') ? 1 : 0;
							if (!personMap[String(p.id)]) {
								personMap[String(p.id)] = [p.name || '', '', p.type || 1, '', isSeiyu];
							}
							staffEdges.push(p.id, posId);
						}
					}

					const patch: RuntimeSubjectPatch = {
						sid: item.subjectId,
						fetchedAt: Date.now(),
						subject: [item.nameCn || item.name, item.name, item.year, item.siteScore, 0],
						persons: personMap,
						characters: charsOk ? charMap : undefined,
						cvEdges,
						staffEdges,
					};
					const merged = mergeSubjectPatch(options?.existingPatches?.[String(item.subjectId)], patch);
					out[String(item.subjectId)] = merged;

					// Persist to IndexedDB only when both dimensions are present so partial failures never poison cache.
					if (merged.cvEdges !== undefined && merged.staffEdges !== undefined) {
						await saveCachedPatch(merged);
					} else {
						failedItems.push(item);
					}
				} catch (err) {
					if (err instanceof DOMException && err.name === 'AbortError') {
						failedItems.push(item);
						return;
					}
					failedItems.push(item);
				} finally {
					done += 1;
					options?.onProgress?.(done, items.length, cacheHits);
				}
			}),
		),
	);

	return { patches: out, failedItems };
}

export async function fetchMissingSubjectsPatch(
	missingItems: UserCollectionItem[],
	positionNameToId: Map<string, number>,
	token?: string,
	onProgress?: (done: number, total: number) => void,
	signal?: AbortSignal,
): Promise<LivePatchResult> {
	return fetchSubjectsLivePatch(missingItems, positionNameToId, token, {
		concurrency: 3,
		signal,
		onProgress: onProgress ? (done, total) => onProgress(done, total) : undefined,
	});
}
