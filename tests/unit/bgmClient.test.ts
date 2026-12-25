import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockSaveCachedPatch = vi.fn().mockResolvedValue(undefined);
const mockGetCachedPatch = vi.fn().mockResolvedValue(null);

vi.mock('$lib/data/graphStore', () => ({
	getCachedPatch: (...args: unknown[]) => mockGetCachedPatch(...args),
	saveCachedPatch: (...args: unknown[]) => mockSaveCachedPatch(...args),
}));

import { fetchSubjectsLivePatch } from '$lib/api/bgmClient';
import type { UserCollectionItem } from '$lib/engine/types';

const sampleItem: UserCollectionItem = {
	subjectId: 12345,
	type: 2,
	rate: 8,
	name: 'Test Anime',
	nameCn: '测试动画',
	year: 2026,
	siteScore: 7.5,
};

describe('fetchSubjectsLivePatch', () => {
	beforeEach(() => {
		vi.restoreAllMocks();
		mockSaveCachedPatch.mockClear();
		mockGetCachedPatch.mockReset().mockResolvedValue(null);
	});

	it('does not cache partial failure and omits failed cvEdges so offline fallback stays intact', async () => {
		vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
			const u = String(url);
			if (u.endsWith('/characters')) {
				return new Response('server error', { status: 500 });
			}
			return new Response(JSON.stringify([{ id: 100, name: 'Dir', relation: '导演', type: 1, career: [] }]), {
				status: 200,
				headers: { 'content-type': 'application/json' },
			});
		});

		const posMap = new Map([['导演', 2]]);
		const res = await fetchSubjectsLivePatch([sampleItem], posMap);

		expect(res.failedItems.map((i) => i.subjectId)).toEqual([12345]);
		expect(res.patches['12345']).toBeDefined();
		expect(res.patches['12345'].cvEdges).toBeUndefined();
		expect(res.patches['12345'].staffEdges).toEqual([100, 2]);
		expect(mockSaveCachedPatch).not.toHaveBeenCalled();
	});

	it('does not cache or return a patch when both endpoints fail', async () => {
		vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('error', { status: 503 }));
		const res = await fetchSubjectsLivePatch([sampleItem], new Map());

		expect(res.failedItems.map((i) => i.subjectId)).toEqual([12345]);
		expect(res.patches['12345']).toBeUndefined();
		expect(mockSaveCachedPatch).not.toHaveBeenCalled();
	});

	it('caches genuinely empty lists when both endpoints return 200 []', async () => {
		vi.spyOn(globalThis, 'fetch').mockImplementation(
			async () => new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } }),
		);
		const res = await fetchSubjectsLivePatch([sampleItem], new Map());

		expect(res.failedItems).toHaveLength(0);
		expect(res.patches['12345'].cvEdges).toEqual([]);
		expect(res.patches['12345'].staffEdges).toEqual([]);
		expect(mockSaveCachedPatch).toHaveBeenCalledTimes(1);
	});
});
