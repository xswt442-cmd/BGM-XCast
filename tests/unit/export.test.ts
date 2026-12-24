import { describe, expect, it } from 'vitest';
import { buildCsv, buildJson, parseUrlState, serializeUrlState } from '$lib/utils/export';
import type { RankingResult } from '$lib/engine/types';

const cvResult: RankingResult = {
	kind: 'cv',
	summary: { totalCollected: 10, matchedAnime: 10, ratedAnime: 8, meanScore: 7.5, patchedCount: 0, entityCount: 1 },
	all: [
		{
			id: 4765,
			name: '花澤香菜',
			cnName: '花泽香菜',
			gender: 'f',
			isSeiyu: true,
			sw: 10,
			aw: 100,
			r1: 10,
			sc: 8,
			ac: 80,
			r2: 10,
			sr: 10,
			ar: 100,
			r3: 10,
			sl: 4,
			al: 40,
			r4: 10,
			avg: 10,
			avgRate: 8.1,
			avgRateLead: 8.5,
			avgRateNon: 7.7,
			siteAvg: 7.8,
			scoreDiff: 0.3,
			ratedWorks: 8,
		},
	],
	female: [],
	male: [],
};

describe('export and url utils', () => {
	it('builds UTF-8 BOM CSV and properly escapes commas/quotes', () => {
		const csv = buildCsv(cvResult);
		expect(csv.startsWith('\uFEFF')).toBe(true);
		expect(csv).toContain('composite_rate');
		expect(csv).toContain('4765,花澤香菜,花泽香菜,f');
	});

	it('builds valid JSON export payload', () => {
		const parsed = JSON.parse(buildJson(cvResult, 'tester'));
		expect(parsed.user).toBe('tester');
		expect(parsed.kind).toBe('cv');
		expect(parsed.data.all).toHaveLength(1);
	});

	it('round-trips URL query state', () => {
		const qs = serializeUrlState({
			user: '844595',
			tab: 'studio',
			minWorks: 5,
			excludeMinor: false,
			genderMode: 'female',
			topN: 50,
			sortKey: 'avgRate',
			sortDir: 'asc',
			view: 'cards',
		});
		const parsed = parseUrlState(qs);
		expect(parsed).toEqual({
			user: '844595',
			tab: 'studio',
			minWorks: 5,
			excludeMinor: false,
			genderMode: 'female',
			topN: 50,
			sortKey: 'avgRate',
			sortDir: 'asc',
			view: 'cards',
		});
	});
});
