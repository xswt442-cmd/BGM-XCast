import { describe, expect, it } from 'vitest';
import { buildCsv, buildJson, getVisibleCvRows, parseUrlState, serializeUrlState } from '$lib/utils/export';
import type { CvRow, RankingResult } from '$lib/engine/types';

function makeCvRow(id: number, name: string, gender: 'f' | 'm'): CvRow {
	return {
		id,
		name,
		cnName: name,
		gender,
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
	};
}

const cvResult: RankingResult = {
	kind: 'cv',
	summary: { totalCollected: 10, matchedAnime: 10, ratedAnime: 8, meanScore: 7.5, patchedCount: 0, entityCount: 3 },
	all: [makeCvRow(1, 'AllFirst', 'f'), makeCvRow(3, 'AllSecond', 'm')],
	female: [makeCvRow(10, 'Female1', 'f'), makeCvRow(11, 'Female2', 'f')],
	male: [makeCvRow(20, 'Male1', 'm')],
};

describe('export and url utils', () => {
	it('builds UTF-8 BOM CSV and properly escapes commas/quotes', () => {
		const csv = buildCsv(cvResult, 'all');
		expect(csv.startsWith('\uFEFF')).toBe(true);
		expect(csv).toContain('composite_rate');
		expect(csv).toContain('1,AllFirst,AllFirst,f');
	});

	it('aligns CV CSV rows and order with the active genderMode', () => {
		const idsOf = (csv: string) =>
			csv
				.replace(/^\uFEFF/, '')
				.trim()
				.split(/\r?\n/)
				.slice(1)
				.map((line) => Number(line.split(',')[0]));

		expect(idsOf(buildCsv(cvResult, 'split'))).toEqual([10, 11, 20]);
		expect(idsOf(buildCsv(cvResult, 'female'))).toEqual([10, 11]);
		expect(idsOf(buildCsv(cvResult, 'male'))).toEqual([20]);
		expect(idsOf(buildCsv(cvResult, 'all'))).toEqual([1, 3]);
		expect(getVisibleCvRows(cvResult, 'split').map((r) => r.id)).toEqual([10, 11, 20]);
	});

	it('builds valid JSON export payload', () => {
		const parsed = JSON.parse(buildJson(cvResult, 'tester'));
		expect(parsed.user).toBe('tester');
		expect(parsed.kind).toBe('cv');
		expect(parsed.data.all).toHaveLength(2);
	});

	it('round-trips URL query state', () => {
		const qs = serializeUrlState({
			user: '844595',
			tab: 'studio',
			minWorks: 5,
			excludeMinor: false,
			excludeNarration: true,
			excludeCameo: true,
			excludeNonJpDub: true,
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
			excludeNarration: true,
			excludeCameo: true,
			excludeNonJpDub: true,
			genderMode: 'female',
			topN: 50,
			sortKey: 'avgRate',
			sortDir: 'asc',
			view: 'cards',
		});
	});
});
