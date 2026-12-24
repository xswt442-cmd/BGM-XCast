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

async function bgmGet<T>(path: string, token?: string): Promise<T> {
	const headers = new Headers();
	if (token?.trim()) {
		headers.set('Authorization', `Bearer ${token.trim()}`);
	}
	const res = await fetch(`${BGM_API_BASE}${path}`, {
		headers,
		signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
	});
	if (!res.ok) {
		throw new BgmApiError(res.status, `Bangumi API error ${res.status} on ${path}`);
	}
	return (await res.json()) as T;
}

interface RawUser {
	id: number;
	username: string;
	nickname?: string;
	avatar?: { medium?: string; large?: string; small?: string };
}

export async function fetchUserProfile(usernameOrUid: string, token?: string): Promise<UserProfile> {
	const id = encodeURIComponent(usernameOrUid.trim());
	const data = await bgmGet<RawUser>(`/v0/users/${id}`, token);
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
): Promise<UserCollectionItem[]> {
	const enc = encodeURIComponent(username);
	const pageSize = 100;
	const first = await bgmGet<RawCollectionResponse>(
		`/v0/users/${enc}/collections?subject_type=${subjectTypeId}&limit=${pageSize}&offset=0`,
		token,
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

export async function fetchMissingSubjectsPatch(
	missingItems: UserCollectionItem[],
	positionNameToId: Map<string, number>,
	token?: string,
	onProgress?: (done: number, total: number) => void,
): Promise<Record<string, RuntimeSubjectPatch>> {
	const out: Record<string, RuntimeSubjectPatch> = {};
	if (missingItems.length === 0) return out;
	const limit = pLimit(3);
	let done = 0;

	await Promise.all(
		missingItems.map((item) =>
			limit(async () => {
				try {
					const cached = await getCachedPatch(item.subjectId);
					if (cached) {
						out[String(item.subjectId)] = cached;
						return;
					}
					const [chars, persons] = await Promise.all([
						bgmGet<RawSubjectCharacter[]>(`/v0/subjects/${item.subjectId}/characters`, token).catch(() => []),
						bgmGet<RawSubjectPerson[]>(`/v0/subjects/${item.subjectId}/persons`, token).catch(() => []),
					]);
					const cvEdges: number[] = [];
					const staffEdges: number[] = [];
					const personMap: Record<string, PersonTuple> = {};
					const charMap: Record<string, string> = {};

					for (const ch of chars) {
						const rt = RELATION_TO_ROLE[ch.relation || ''] || 2;
						charMap[String(ch.id)] = ch.name || '';
						for (const actor of ch.actors || []) {
							const isSeiyu = (actor.career || []).includes('seiyu') ? 1 : 0;
							personMap[String(actor.id)] = [actor.name || '', '', actor.type || 1, '', isSeiyu];
							cvEdges.push(actor.id, ch.id, rt);
						}
					}
					for (const p of persons) {
						const posId = positionNameToId.get(p.relation || '');
						if (!posId) continue;
						const isSeiyu = (p.career || []).includes('seiyu') ? 1 : 0;
						if (!personMap[String(p.id)]) {
							personMap[String(p.id)] = [p.name || '', '', p.type || 1, '', isSeiyu];
						}
						staffEdges.push(p.id, posId);
					}

					const patch: RuntimeSubjectPatch = {
						sid: item.subjectId,
						fetchedAt: Date.now(),
						subject: [item.nameCn || item.name, item.name, item.year, item.siteScore, 0],
						persons: personMap,
						characters: charMap,
						cvEdges,
						staffEdges,
					};
					out[String(item.subjectId)] = patch;
					await saveCachedPatch(patch);
				} finally {
					done += 1;
					onProgress?.(done, missingItems.length);
				}
			}),
		),
	);

	return out;
}
