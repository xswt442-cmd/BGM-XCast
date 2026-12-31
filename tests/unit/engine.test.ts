import { describe, expect, it } from 'vitest';
import { computeRanking, getDrilldown, sortRows } from '$lib/engine/ranker';
import type {
	CharsGraph,
	CoreGraph,
	QueryFilters,
	RuntimeSubjectPatch,
	StaffGraph,
	UserCollectionItem,
} from '$lib/engine/types';

const core: CoreGraph = {
	manifest: {
		schemaVersion: 1,
		subjectType: 'anime',
		subjectTypeId: 2,
		version: 'test-v1',
		generatedAt: '2026-12-25T00:00:00Z',
		archiveName: 'test.zip',
		archiveSha256: 'abc',
		stats: { subjects: 4, persons: 5, cvEdges: 6, staffEdges: 6, characters: 5 },
		files: { core: 'anime-core.json', staff: 'anime-staff.json', chars: 'anime-chars.json' },
	},
	positions: {
		subjectType: 'anime',
		subjectTypeId: 2,
		categories: [],
		presets: { staffCore: [2, 4, 10], studioCore: [67] },
		positions: {
			'2': { id: 2, cn: '导演', en: 'Director', categories: ['director'] },
			'4': { id: 4, cn: '分镜', en: 'Storyboard', categories: ['storyboard'] },
			'42': { id: 42, cn: '製作', en: 'Production', categories: ['production'] },
			'67': { id: 67, cn: '动画制作', en: 'Animation Work', categories: ['production'] },
		},
	},
	subjects: {
		'8': ['反叛的鲁路修 R2', 'Code Geass R2', 2008, 8.2, 0],
		'253': ['星际牛仔', 'Cowboy Bebop', 1998, 9.1, 0],
		'18635': ['罪恶王冠', 'Guilty Crown', 2011, 6.6, 0],
		'328609': ['孤独摇滚！', 'Bocchi the Rock!', 2022, 8.4, 0],
	},
	persons: {
		'4765': ['花澤香菜', '花泽香菜', 1, 'f', 1],
		'4232': ['神谷浩史', '神谷浩史', 1, 'm', 1],
		'1001': ['谷口悟朗', '谷口悟朗', 1, 'm', 0],
		'2001': ['サンライズ', '日升', 2, '', 0],
		'2002': ['CloverWorks', 'CloverWorks', 2, '', 0],
	},
	// [worksNo4, charsNo4, rowsNo4, leadNo4, worksAll, charsAll, rowsAll]
	cvDen: {
		'4765': [2, 2, 2, 1, 3, 3, 3],
		'4232': [2, 2, 2, 2, 2, 2, 2],
	},
	cvEdges: {
		'8': [4765, 2, 1, 4765, 3, 4, 4232, 1, 1],
		'253': [4232, 4, 1],
		'18635': [4765, 5, 2],
	},
};

const staff: StaffGraph = {
	version: 'test-v1',
	staffEdges: {
		'8': [1001, 2, 1001, 4, 2001, 67, 2001, 42],
		'253': [2001, 67],
		'328609': [2002, 67],
	},
};

const chars: CharsGraph = {
	version: 'test-v1',
	characters: {
		'1': 'ルルーシュ',
		'2': 'C.C.',
		'3': 'モブ',
		'4': 'スパイク',
		'5': '楪いのり',
	},
};

const collections: UserCollectionItem[] = [
	{ subjectId: 8, type: 2, rate: 9, name: 'Code Geass R2', nameCn: '反叛的鲁路修 R2', year: 2008, siteScore: 8.2 },
	{ subjectId: 253, type: 2, rate: 10, name: 'Cowboy Bebop', nameCn: '星际牛仔', year: 1998, siteScore: 9.1 },
	{ subjectId: 18635, type: 2, rate: 6, name: 'Guilty Crown', nameCn: '罪恶王冠', year: 2011, siteScore: 6.6 },
	{ subjectId: 328609, type: 3, rate: 8, name: 'Bocchi the Rock!', nameCn: '孤独摇滚！', year: 2022, siteScore: 8.4 },
];

const baseFilters = (overrides: Partial<QueryFilters> = {}): QueryFilters => ({
	tab: 'cv',
	collectionTypes: [2],
	minWorks: 1,
	excludeMinor: true,
	excludeNarration: false,
	excludeCameo: false,
	excludeNonJpDub: false,
	seiyuOnly: true,
	genderMode: 'split',
	yearFrom: null,
	yearTo: null,
	search: '',
	topN: 0,
	positionIds: [2, 4],
	studioPositionIds: [67],
	sortKey: 'avg',
	sortDir: 'desc',
	...overrides,
});

describe('ranking engine', () => {
	it('computes CV coverage excluding minor roles (roleType=4) with lead/non-lead scores', () => {
		const res = computeRanking(core, staff, {}, collections, baseFilters());
		expect(res.kind).toBe('cv');
		if (res.kind !== 'cv') return;

		expect(res.female).toHaveLength(1);
		expect(res.male).toHaveLength(1);

		const kana = res.female[0];
		expect(kana.sw).toBe(2);
		expect(kana.aw).toBe(2);
		expect(kana.sc).toBe(2);
		expect(kana.ac).toBe(2);
		expect(kana.sr).toBe(2);
		expect(kana.ar).toBe(2);
		expect(kana.sl).toBe(1);
		expect(kana.al).toBe(1);
		expect(kana.avg).toBe(100);
		expect(kana.avgRate).toBe(7.5); // (9 + 6) / 2
		expect(kana.avgRateLead).toBe(9);
		expect(kana.avgRateNon).toBe(6);
		// diff: ((9 - 8.2) + (6 - 6.6)) / 2 = (0.8 - 0.6) / 2 = 0.1
		expect(kana.scoreDiff).toBe(0.1);
	});

	it('includes minor roles when excludeMinor is false', () => {
		const res = computeRanking(core, staff, {}, collections, baseFilters({ excludeMinor: false }));
		if (res.kind !== 'cv') return;
		const kana = res.female[0];
		expect(kana.sr).toBe(3); // includes roleType 4 row
		expect(kana.sc).toBe(3);
		expect(kana.ac).toBe(3);
		expect(kana.aw).toBe(3);
	});

	it('deduplicates Staff denominators across multiple positions', () => {
		const res = computeRanking(core, staff, {}, collections, baseFilters({ tab: 'staff', positionIds: [2, 4] }));
		expect(res.kind).toBe('staff');
		if (res.kind !== 'staff') return;
		expect(res.rows).toHaveLength(1);
		const taniguchi = res.rows[0];
		// Subject 8 has both pos 2 (Director) and pos 4 (Storyboard), unique works must be 1
		expect(taniguchi.sw).toBe(1);
		expect(taniguchi.aw).toBe(1);
		expect(taniguchi.roles).toBe(2);
		expect(taniguchi.positions).toEqual([2, 4]);
	});

	it('filters studios by person.type === 2 and studioPositionIds', () => {
		const res = computeRanking(core, staff, {}, collections, baseFilters({ tab: 'studio', studioPositionIds: [67] }));
		expect(res.kind).toBe('studio');
		if (res.kind !== 'studio') return;
		expect(res.rows).toHaveLength(1);
		expect(res.rows[0].id).toBe(2001);
		expect(res.rows[0].sw).toBe(2);
		expect(res.rows[0].aw).toBe(2);
		expect(res.rows[0].r1).toBe(100);
	});

	it('filters by collection status and air year range', () => {
		const res = computeRanking(
			core,
			staff,
			{},
			collections,
			baseFilters({ tab: 'studio', collectionTypes: [2, 3], yearFrom: 2020 }),
		);
		if (res.kind !== 'studio') return;
		expect(res.rows.map((r) => r.id)).toEqual([2002]);
	});

	it('merges runtime subject patches for newly released anime', () => {
		const patch: Record<string, RuntimeSubjectPatch> = {
			'999': {
				sid: 999,
				fetchedAt: Date.now(),
				subject: ['新番', 'New Anime', 2026, 8.0, 0],
				persons: { '4232': ['神谷浩史', '神谷浩史', 1, 'm', 1] },
				characters: { '888': '新角色' },
				cvEdges: [4232, 888, 1],
			},
		};
		const extended: UserCollectionItem[] = [
			...collections,
			{ subjectId: 999, type: 2, rate: 8, name: 'New Anime', nameCn: '新番', year: 2026, siteScore: 8.0 },
		];
		const res = computeRanking(core, staff, patch, extended, baseFilters());
		if (res.kind !== 'cv') return;
		const kamiya = res.male.find((r) => r.id === 4232)!;
		expect(kamiya.sw).toBe(3);
		expect(kamiya.aw).toBe(3);
		expect(res.summary.patchedCount).toBe(1);

		const dd = getDrilldown(core, staff, chars, patch, extended, baseFilters(), 4232)!;
		expect(dd.works.some((w) => w.subjectId === 999 && w.roles[0].characterName === '新角色')).toBe(true);
	});

	it('prefers live patch edges over core edges when preferPatch is true', () => {
		const patch: Record<string, RuntimeSubjectPatch> = {
			'253': {
				sid: 253,
				fetchedAt: Date.now(),
				subject: ['星际牛仔', 'Cowboy Bebop', 1998, 9.1, 0],
				persons: { '4765': ['花澤香菜', '花泽香菜', 1, 'f', 1] },
				characters: { '777': '新配音角色' },
				cvEdges: [4765, 777, 1],
			},
		};
		const withoutPrefer = computeRanking(core, staff, patch, collections, baseFilters({ preferPatch: false }));
		if (withoutPrefer.kind === 'cv') {
			expect(withoutPrefer.female.find((r) => r.id === 4765)?.sw).toBe(2);
		}
		const withPrefer = computeRanking(core, staff, patch, collections, baseFilters({ preferPatch: true }));
		if (withPrefer.kind === 'cv') {
			expect(withPrefer.female.find((r) => r.id === 4765)?.sw).toBe(3);
		}
	});

	it('always sorts null values last regardless of sort direction', () => {
		const items = [
			{ name: 'A', score: null as number | null },
			{ name: 'B', score: 7.5 },
			{ name: 'C', score: 9.0 },
		];
		expect(sortRows(items, 'score', 'desc').map((x) => x.name)).toEqual(['C', 'B', 'A']);
		expect(sortRows(items, 'score', 'asc').map((x) => x.name)).toEqual(['B', 'C', 'A']);
	});

	it('excludes narration roles (roleType=5) from both numerator, denominator, and drilldown', () => {
		const narrationCore: CoreGraph = {
			...core,
			cvDen: {
				...core.cvDen,
				// Includes roleType=5 row on subject 18635 for 4232
				'4232': [3, 3, 3, 2, 3, 3, 3],
			},
			cvEdges: {
				...core.cvEdges,
				'18635': [4765, 5, 2, 4232, 6, 5],
			},
		};
		const withNarr = computeRanking(narrationCore, staff, {}, collections, baseFilters({ excludeNarration: false }));
		expect(withNarr.kind).toBe('cv');
		if (withNarr.kind !== 'cv') return;
		expect(withNarr.male.find((r) => r.id === 4232)?.sw).toBe(3);
		expect(withNarr.male.find((r) => r.id === 4232)?.aw).toBe(3);

		const noNarr = computeRanking(narrationCore, staff, {}, collections, baseFilters({ excludeNarration: true }));
		expect(noNarr.kind).toBe('cv');
		if (noNarr.kind !== 'cv') return;
		const kamiya = noNarr.male.find((r) => r.id === 4232)!;
		expect(kamiya.sw).toBe(2);
		expect(kamiya.aw).toBe(2);
		expect(kamiya.sc).toBe(2);
		expect(kamiya.ac).toBe(2);
		expect(kamiya.sr).toBe(2);
		expect(kamiya.ar).toBe(2);

		const dd = getDrilldown(
			narrationCore,
			staff,
			chars,
			{},
			collections,
			baseFilters({ excludeNarration: true }),
			4232,
		)!;
		expect(dd.works.some((w) => w.subjectId === 18635)).toBe(false);
	});

	it('excludes cameo roles (roleType=3) from numerator, denominator, and drilldown', () => {
		const cameoCore: CoreGraph = {
			...core,
			cvDen: {
				...core.cvDen,
				'4232': [3, 3, 3, 2, 3, 3, 3],
			},
			cvEdges: {
				...core.cvEdges,
				'18635': [4765, 5, 2, 4232, 7, 3],
			},
		};
		const withCameo = computeRanking(cameoCore, staff, {}, collections, baseFilters({ excludeCameo: false }));
		expect(withCameo.kind).toBe('cv');
		if (withCameo.kind !== 'cv') return;
		expect(withCameo.male.find((r) => r.id === 4232)?.sw).toBe(3);

		const noCameo = computeRanking(cameoCore, staff, {}, collections, baseFilters({ excludeCameo: true }));
		expect(noCameo.kind).toBe('cv');
		if (noCameo.kind !== 'cv') return;
		const kamiya = noCameo.male.find((r) => r.id === 4232)!;
		expect(kamiya.sw).toBe(2);
		expect(kamiya.aw).toBe(2);
		const dd = getDrilldown(cameoCore, staff, chars, {}, collections, baseFilters({ excludeCameo: true }), 4232)!;
		expect(dd.works.some((w) => w.subjectId === 18635)).toBe(false);
	});

	it('excludes non-JP dub types (1=yue, 3=zh, 5=en, 6=ko) while keeping default(0) and JP dub(4)', () => {
		const dubCore: CoreGraph = {
			...core,
			cvDen: {
				...core.cvDen,
				'4232': [3, 3, 3, 2, 3, 3, 3],
			},
			cvEdges: {
				...core.cvEdges,
				'18635': [4765, 5, 2, 4232, 7, 1],
			},
			cvDub: {
				// 4765 -> 4 (JP dub kept), 4232 -> 3 (CN dub excluded)
				'18635': [4, 3],
			},
		};
		const withDub = computeRanking(dubCore, staff, {}, collections, baseFilters({ excludeNonJpDub: false }));
		expect(withDub.kind).toBe('cv');
		if (withDub.kind !== 'cv') return;
		expect(withDub.male.find((r) => r.id === 4232)?.sw).toBe(3);

		const jpOnly = computeRanking(dubCore, staff, {}, collections, baseFilters({ excludeNonJpDub: true }));
		expect(jpOnly.kind).toBe('cv');
		if (jpOnly.kind !== 'cv') return;
		expect(jpOnly.female.find((r) => r.id === 4765)?.sw).toBe(2); // type 4 kept
		expect(jpOnly.male.find((r) => r.id === 4232)?.sw).toBe(2); // type 3 excluded
		expect(jpOnly.male.find((r) => r.id === 4232)?.aw).toBe(2);
		const dd = getDrilldown(dubCore, staff, chars, {}, collections, baseFilters({ excludeNonJpDub: true }), 4232)!;
		expect(dd.works.some((w) => w.subjectId === 18635)).toBe(false);
	});

	it('applies stackable metric range filters for CV and staff rows', () => {
		const cvRes = computeRanking(
			core,
			staff,
			{},
			collections,
			baseFilters({ metricFilters: { avgRate: { min: 8.5 } } }),
		);
		expect(cvRes.kind).toBe('cv');
		if (cvRes.kind !== 'cv') return;
		expect(cvRes.female).toHaveLength(0); // 7.5 < 8.5
		expect(cvRes.male.map((r) => r.id)).toEqual([4232]); // 9.5 >= 8.5

		const staffRes = computeRanking(
			core,
			staff,
			{},
			collections,
			baseFilters({ tab: 'studio', studioPositionIds: [67], metricFilters: { sw: { max: 1 } } }),
		);
		expect(staffRes.kind).toBe('studio');
		if (staffRes.kind !== 'studio') return;
		expect(staffRes.rows).toHaveLength(0); // 2001 has sw=2 > max 1
	});
});
