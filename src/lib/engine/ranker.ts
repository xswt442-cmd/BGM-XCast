import type {
	CharsGraph,
	CoreGraph,
	CvRow,
	DrilldownResult,
	DrilldownRole,
	DrilldownWork,
	MetricRange,
	QueryFilters,
	RankingResult,
	RuntimeSubjectPatch,
	StaffGraph,
	StaffRow,
	SubjectTuple,
	PersonTuple,
	UserCollectionItem,
	UserSummary,
} from './types';

export const CAMEO_ROLE_TYPE = 3; // 客串
export const MINOR_ROLE_TYPE = 4; // 闲角
export const NARRATION_ROLE_TYPE = 5; // 旁白
export const LEAD_ROLE_TYPE = 1; // 主角
/** Non-Japanese dub types from bangumi/Archive person-characters.type: 1=yue, 3=zh, 5=en, 6=ko */
export const NON_JP_DUB_TYPES = new Set([1, 3, 5, 6]);

function isExcludedCvEdge(
	rt: number,
	dubType: number,
	filters: Pick<QueryFilters, 'excludeMinor' | 'excludeNarration' | 'excludeCameo' | 'excludeNonJpDub'>,
): boolean {
	if (filters.excludeMinor && rt === MINOR_ROLE_TYPE) return true;
	if (filters.excludeNarration && rt === NARRATION_ROLE_TYPE) return true;
	if (filters.excludeCameo && rt === CAMEO_ROLE_TYPE) return true;
	if (filters.excludeNonJpDub && NON_JP_DUB_TYPES.has(dubType)) return true;
	return false;
}

const dynamicCvDenCache = new WeakMap<CoreGraph, Map<string, Map<number, [number, number, number, number]>>>();

function getDynamicCvDenMap(
	core: CoreGraph,
	filters: Pick<QueryFilters, 'excludeMinor' | 'excludeNarration' | 'excludeCameo' | 'excludeNonJpDub'>,
): Map<number, [number, number, number, number]> {
	const key = `${filters.excludeMinor ? 1 : 0}-${filters.excludeNarration ? 1 : 0}-${filters.excludeCameo ? 1 : 0}-${filters.excludeNonJpDub ? 1 : 0}`;
	let byKey = dynamicCvDenCache.get(core);
	if (!byKey) {
		byKey = new Map();
		dynamicCvDenCache.set(core, byKey);
	}
	const cached = byKey.get(key);
	if (cached) return cached;

	const acc = new Map<number, { works: Set<number>; chars: Set<number>; rows: number; lead: number }>();
	for (const [sidKey, edges] of Object.entries(core.cvEdges)) {
		const sid = Number(sidKey);
		const dubs = core.cvDub?.[sidKey];
		for (let i = 0; i < edges.length; i += 3) {
			const pid = edges[i];
			const cid = edges[i + 1];
			const rt = edges[i + 2];
			const dubType = dubs ? (dubs[i / 3] ?? 0) : 0;
			if (isExcludedCvEdge(rt, dubType, filters)) continue;
			let entry = acc.get(pid);
			if (!entry) {
				entry = { works: new Set(), chars: new Set(), rows: 0, lead: 0 };
				acc.set(pid, entry);
			}
			entry.works.add(sid);
			entry.chars.add(cid);
			entry.rows += 1;
			if (rt === LEAD_ROLE_TYPE) entry.lead += 1;
		}
	}

	const map = new Map<number, [number, number, number, number]>();
	for (const [pid, entry] of acc.entries()) {
		map.set(pid, [entry.works.size, entry.chars.size, entry.rows, entry.lead]);
	}
	byKey.set(key, map);
	return map;
}

function matchesMetricFilters(row: object, metricFilters?: Record<string, MetricRange>): boolean {
	if (!metricFilters) return true;
	const rec = row as Record<string, unknown>;
	for (const [key, range] of Object.entries(metricFilters)) {
		if (!range) continue;
		const hasMin = typeof range.min === 'number' && Number.isFinite(range.min);
		const hasMax = typeof range.max === 'number' && Number.isFinite(range.max);
		if (!hasMin && !hasMax) continue;
		const raw = rec[key];
		if (raw === null || raw === undefined || typeof raw !== 'number' || !Number.isFinite(raw)) {
			return false;
		}
		if (hasMin && raw < range.min!) return false;
		if (hasMax && raw > range.max!) return false;
	}
	return true;
}

export function getSubjectMeta(
	core: CoreGraph,
	patches: Record<string, RuntimeSubjectPatch>,
	item: UserCollectionItem,
): SubjectTuple {
	const key = String(item.subjectId);
	const fromCore = core.subjects[key];
	if (fromCore) return fromCore;
	const fromPatch = patches[key]?.subject;
	if (fromPatch) return fromPatch;
	return [item.nameCn || item.name || key, item.name || key, item.year || 0, item.siteScore || 0, 0];
}

export function getPersonMeta(
	core: CoreGraph,
	patches: Record<string, RuntimeSubjectPatch>,
	pid: number,
): PersonTuple | null {
	const key = String(pid);
	const fromCore = core.persons[key];
	if (fromCore) return fromCore;
	for (const patch of Object.values(patches)) {
		const p = patch.persons?.[key];
		if (p) return p;
	}
	return null;
}

export function filterCollections(
	core: CoreGraph,
	patches: Record<string, RuntimeSubjectPatch>,
	collections: UserCollectionItem[],
	filters: Pick<QueryFilters, 'collectionTypes' | 'yearFrom' | 'yearTo'>,
): UserCollectionItem[] {
	const allowedTypes = new Set(filters.collectionTypes);
	return collections.filter((item) => {
		if (!allowedTypes.has(item.type)) return false;
		if (filters.yearFrom !== null || filters.yearTo !== null) {
			const meta = getSubjectMeta(core, patches, item);
			const year = meta[2];
			if (!year) return false;
			if (filters.yearFrom !== null && year < filters.yearFrom) return false;
			if (filters.yearTo !== null && year > filters.yearTo) return false;
		}
		return true;
	});
}

function buildBaseSummary(
	totalCollected: number,
	matched: UserCollectionItem[],
	core: CoreGraph,
	patches: Record<string, RuntimeSubjectPatch>,
	entityCount: number,
): UserSummary {
	let rateSum = 0;
	let ratedAnime = 0;
	let patchedCount = 0;
	for (const item of matched) {
		if (item.rate > 0) {
			rateSum += item.rate;
			ratedAnime += 1;
		}
		const key = String(item.subjectId);
		if (!core.subjects[key] && patches[key]) {
			patchedCount += 1;
		}
	}
	return {
		totalCollected,
		matchedAnime: matched.length,
		ratedAnime,
		meanScore: ratedAnime > 0 ? round2(rateSum / ratedAnime) : null,
		patchedCount,
		entityCount,
	};
}

function round2(n: number): number {
	return Math.round(n * 100) / 100;
}

function matchesSearch(name: string, cnName: string, search: string): boolean {
	if (!search) return true;
	const q = search.trim().toLowerCase();
	if (!q) return true;
	return name.toLowerCase().includes(q) || cnName.toLowerCase().includes(q);
}

export function sortRows<T extends object>(rows: T[], sortKey: string, sortDir: 'asc' | 'desc'): T[] {
	const copy = rows.slice();
	copy.sort((a, b) => {
		const recA = a as Record<string, unknown>;
		const recB = b as Record<string, unknown>;
		const x = recA[sortKey];
		const y = recB[sortKey];
		const xNull = x === null || x === undefined;
		const yNull = y === null || y === undefined;
		if (xNull && yNull) return 0;
		if (xNull) return 1;
		if (yNull) return -1;
		let cmp: number;
		if (typeof x === 'string' && typeof y === 'string') {
			cmp = x.localeCompare(y, 'ja');
		} else {
			cmp = Number(x) - Number(y);
		}
		if (cmp === 0) {
			// Deterministic tie-breaker: seen works desc, then name
			const swA = Number(recA.sw ?? 0);
			const swB = Number(recB.sw ?? 0);
			if (swA !== swB) return swB - swA;
			return String(recA.name ?? '').localeCompare(String(recB.name ?? ''), 'ja');
		}
		return sortDir === 'desc' ? -cmp : cmp;
	});
	return copy;
}

function buildPatchCvAdditions(
	core: CoreGraph,
	patches: Record<string, RuntimeSubjectPatch>,
	filters: Pick<QueryFilters, 'excludeMinor' | 'excludeNarration' | 'excludeCameo' | 'excludeNonJpDub'>,
): Map<number, { works: Set<number>; chars: Set<number>; rows: number; lead: number }> {
	const add = new Map<number, { works: Set<number>; chars: Set<number>; rows: number; lead: number }>();
	for (const patch of Object.values(patches)) {
		if (core.subjects[String(patch.sid)] || !patch.cvEdges?.length) continue;
		const edges = patch.cvEdges;
		for (let i = 0; i < edges.length; i += 3) {
			const pid = edges[i];
			const cid = edges[i + 1];
			const rt = edges[i + 2];
			if (isExcludedCvEdge(rt, 0, filters)) continue;
			let entry = add.get(pid);
			if (!entry) {
				entry = { works: new Set(), chars: new Set(), rows: 0, lead: 0 };
				add.set(pid, entry);
			}
			entry.works.add(patch.sid);
			entry.chars.add(cid);
			entry.rows += 1;
			if (rt === LEAD_ROLE_TYPE) entry.lead += 1;
		}
	}
	return add;
}

interface CvAgg {
	works: Set<number>;
	chars: Set<number>;
	rows: number;
	lead: number;
	leadWorks: Set<number>;
	nonWorks: Set<number>;
	rates: Map<number, number>;
	siteScores: Map<number, number>;
}

export function computeCvRanking(
	core: CoreGraph,
	patches: Record<string, RuntimeSubjectPatch>,
	collections: UserCollectionItem[],
	filters: QueryFilters,
): RankingResult {
	const matched = filterCollections(core, patches, collections, filters);
	const agg = new Map<number, CvAgg>();

	for (const item of matched) {
		const sidKey = String(item.subjectId);
		const usePatchEdges = Boolean(filters.preferPatch && patches[sidKey]?.cvEdges);
		const edges = usePatchEdges ? patches[sidKey]?.cvEdges : (core.cvEdges[sidKey] ?? patches[sidKey]?.cvEdges);
		const dubs = !usePatchEdges && core.cvEdges[sidKey] ? core.cvDub?.[sidKey] : undefined;
		if (!edges || edges.length === 0) continue;
		const meta = getSubjectMeta(core, patches, item);
		const siteScore = meta[3] > 0 ? meta[3] : item.siteScore > 0 ? item.siteScore : 0;

		for (let i = 0; i < edges.length; i += 3) {
			const pid = edges[i];
			const cid = edges[i + 1];
			const rt = edges[i + 2];
			const dubType = dubs ? (dubs[i / 3] ?? 0) : 0;
			if (isExcludedCvEdge(rt, dubType, filters)) continue;

			const person = getPersonMeta(core, patches, pid);
			if (!person) continue;
			if (filters.seiyuOnly && person[4] !== 1) continue;

			let v = agg.get(pid);
			if (!v) {
				v = {
					works: new Set(),
					chars: new Set(),
					rows: 0,
					lead: 0,
					leadWorks: new Set(),
					nonWorks: new Set(),
					rates: new Map(),
					siteScores: new Map(),
				};
				agg.set(pid, v);
			}
			v.works.add(item.subjectId);
			v.chars.add(cid);
			v.rows += 1;
			if (item.rate > 0) v.rates.set(item.subjectId, item.rate);
			if (siteScore > 0) v.siteScores.set(item.subjectId, siteScore);
			if (rt === LEAD_ROLE_TYPE) {
				v.lead += 1;
				v.leadWorks.add(item.subjectId);
			} else {
				v.nonWorks.add(item.subjectId);
			}
		}
	}

	const patchAdd = buildPatchCvAdditions(core, patches, filters);
	const dynamicDen =
		filters.excludeNarration || filters.excludeCameo || filters.excludeNonJpDub
			? getDynamicCvDenMap(core, filters)
			: null;
	const allRows: CvRow[] = [];

	for (const [pid, v] of agg.entries()) {
		const sw = v.works.size;
		if (sw < filters.minWorks) continue;
		const person = getPersonMeta(core, patches, pid);
		if (!person) continue;
		if (!matchesSearch(person[0], person[1], filters.search)) continue;

		const den = core.cvDen[String(pid)];
		const dyn = dynamicDen?.get(pid);
		const pAdd = patchAdd.get(pid);
		let aw = dyn ? dyn[0] : den ? (filters.excludeMinor ? den[0] : den[4]) : 0;
		let ac = dyn ? dyn[1] : den ? (filters.excludeMinor ? den[1] : den[5]) : 0;
		let ar = dyn ? dyn[2] : den ? (filters.excludeMinor ? den[2] : den[6]) : 0;
		let al = dyn ? dyn[3] : den ? den[3] : 0;
		if (pAdd) {
			aw += pAdd.works.size;
			ac += pAdd.chars.size;
			ar += pAdd.rows;
			al += pAdd.lead;
		}
		// Ensure denominator is never smaller than numerator for patched/edge data
		aw = Math.max(aw, sw);
		const sc = v.chars.size;
		ac = Math.max(ac, sc);
		const sr = v.rows;
		ar = Math.max(ar, sr);
		const sl = v.lead;
		al = Math.max(al, sl);

		const r1 = aw > 0 ? (sw / aw) * 100 : 0;
		const r2 = ac > 0 ? (sc / ac) * 100 : 0;
		const r3 = ar > 0 ? (sr / ar) * 100 : 0;
		const r4 = al > 0 ? (sl / al) * 100 : 0;
		const avg = (r1 + r2 + r3 + r4) / 4;

		let rAllSum = 0;
		let rAllCnt = 0;
		let rLeadSum = 0;
		let rLeadCnt = 0;
		let rNonSum = 0;
		let rNonCnt = 0;
		let diffSum = 0;
		let diffSiteSum = 0;
		let diffCnt = 0;

		for (const [sid, rate] of v.rates.entries()) {
			rAllSum += rate;
			rAllCnt += 1;
			if (v.leadWorks.has(sid)) {
				rLeadSum += rate;
				rLeadCnt += 1;
			} else if (v.nonWorks.has(sid)) {
				rNonSum += rate;
				rNonCnt += 1;
			}
			const site = v.siteScores.get(sid);
			if (site && site > 0) {
				diffSum += rate - site;
				diffSiteSum += site;
				diffCnt += 1;
			}
		}

		allRows.push({
			id: pid,
			name: person[0],
			cnName: person[1],
			gender: person[3],
			isSeiyu: person[4] === 1,
			sw,
			aw,
			r1: round2(r1),
			sc,
			ac,
			r2: round2(r2),
			sr,
			ar,
			r3: round2(r3),
			sl,
			al,
			r4: round2(r4),
			avg: round2(avg),
			avgRate: rAllCnt > 0 ? round2(rAllSum / rAllCnt) : null,
			avgRateLead: rLeadCnt > 0 ? round2(rLeadSum / rLeadCnt) : null,
			avgRateNon: rNonCnt > 0 ? round2(rNonSum / rNonCnt) : null,
			siteAvg: diffCnt > 0 ? round2(diffSiteSum / diffCnt) : null,
			scoreDiff: diffCnt > 0 ? round2(diffSum / diffCnt) : null,
			ratedWorks: rAllCnt,
		});
	}

	const filteredRows = allRows.filter((row) => matchesMetricFilters(row, filters.metricFilters));
	const sorted = sortRows(filteredRows, filters.sortKey || 'avg', filters.sortDir);
	const limit = (arr: CvRow[]) => (filters.topN > 0 ? arr.slice(0, filters.topN) : arr);

	const female = limit(sorted.filter((r) => r.gender === 'f'));
	const male = limit(sorted.filter((r) => r.gender === 'm'));
	const all = limit(sorted);

	let visibleCount = all.length;
	if (filters.genderMode === 'female') visibleCount = female.length;
	else if (filters.genderMode === 'male') visibleCount = male.length;
	else if (filters.genderMode === 'split') visibleCount = female.length + male.length;

	return {
		kind: 'cv',
		summary: buildBaseSummary(collections.length, matched, core, patches, visibleCount),
		all,
		female,
		male,
	};
}

interface StaffAgg {
	works: Set<number>;
	roles: number;
	positions: Set<number>;
	rates: Map<number, number>;
	siteScores: Map<number, number>;
}

export function computeStaffRanking(
	core: CoreGraph,
	staff: StaffGraph,
	patches: Record<string, RuntimeSubjectPatch>,
	collections: UserCollectionItem[],
	filters: QueryFilters,
	mode: 'staff' | 'studio',
): RankingResult {
	const matched = filterCollections(core, patches, collections, filters);
	const activePos = mode === 'studio' ? filters.studioPositionIds : filters.positionIds;
	const posSet = activePos.length > 0 ? new Set(activePos) : null;

	// 1. Aggregate user numerator across matched subjects
	const agg = new Map<number, StaffAgg>();
	for (const item of matched) {
		const sidKey = String(item.subjectId);
		const edges = filters.preferPatch
			? (patches[sidKey]?.staffEdges ?? staff.staffEdges[sidKey])
			: (staff.staffEdges[sidKey] ?? patches[sidKey]?.staffEdges);
		if (!edges || edges.length === 0) continue;
		const meta = getSubjectMeta(core, patches, item);
		const siteScore = meta[3] > 0 ? meta[3] : item.siteScore > 0 ? item.siteScore : 0;

		for (let i = 0; i < edges.length; i += 2) {
			const pid = edges[i];
			const pos = edges[i + 1];
			if (posSet && !posSet.has(pos)) continue;

			const person = getPersonMeta(core, patches, pid);
			if (!person) continue;
			if (mode === 'studio' && person[2] !== 2) continue;
			if (mode === 'staff' && person[2] === 2) continue;

			let v = agg.get(pid);
			if (!v) {
				v = {
					works: new Set(),
					roles: 0,
					positions: new Set(),
					rates: new Map(),
					siteScores: new Map(),
				};
				agg.set(pid, v);
			}
			v.works.add(item.subjectId);
			v.roles += 1;
			v.positions.add(pos);
			if (item.rate > 0) v.rates.set(item.subjectId, item.rate);
			if (siteScore > 0) v.siteScores.set(item.subjectId, siteScore);
		}
	}

	// Keep only candidates passing minWorks + search before scanning full-site denominators
	const candidates = new Set<number>();
	for (const [pid, v] of agg.entries()) {
		if (v.works.size < filters.minWorks) continue;
		const person = getPersonMeta(core, patches, pid);
		if (!person) continue;
		if (!matchesSearch(person[0], person[1], filters.search)) continue;
		candidates.add(pid);
	}

	// 2. Exact deduplicated full-site work counts for candidates under active position set
	const denWorks = new Map<number, Set<number>>();
	if (candidates.size > 0) {
		for (const [sidKey, edges] of Object.entries(staff.staffEdges)) {
			const sid = Number(sidKey);
			for (let i = 0; i < edges.length; i += 2) {
				const pid = edges[i];
				if (!candidates.has(pid)) continue;
				const pos = edges[i + 1];
				if (posSet && !posSet.has(pos)) continue;
				let set = denWorks.get(pid);
				if (!set) {
					set = new Set();
					denWorks.set(pid, set);
				}
				set.add(sid);
			}
		}
		for (const patch of Object.values(patches)) {
			if (core.subjects[String(patch.sid)] || !patch.staffEdges?.length) continue;
			const edges = patch.staffEdges;
			for (let i = 0; i < edges.length; i += 2) {
				const pid = edges[i];
				if (!candidates.has(pid)) continue;
				const pos = edges[i + 1];
				if (posSet && !posSet.has(pos)) continue;
				let set = denWorks.get(pid);
				if (!set) {
					set = new Set();
					denWorks.set(pid, set);
				}
				set.add(patch.sid);
			}
		}
	}

	const rows: StaffRow[] = [];
	for (const pid of candidates) {
		const v = agg.get(pid)!;
		const person = getPersonMeta(core, patches, pid)!;
		const sw = v.works.size;
		const aw = Math.max(denWorks.get(pid)?.size ?? 0, sw);
		const r1 = aw > 0 ? (sw / aw) * 100 : 0;

		let rateSum = 0;
		let rateCnt = 0;
		let diffSum = 0;
		let siteSum = 0;
		let diffCnt = 0;
		for (const [sid, rate] of v.rates.entries()) {
			rateSum += rate;
			rateCnt += 1;
			const site = v.siteScores.get(sid);
			if (site && site > 0) {
				diffSum += rate - site;
				siteSum += site;
				diffCnt += 1;
			}
		}

		rows.push({
			id: pid,
			name: person[0],
			cnName: person[1],
			personType: person[2],
			sw,
			aw,
			r1: round2(r1),
			roles: v.roles,
			positions: Array.from(v.positions).sort((a, b) => a - b),
			avgRate: rateCnt > 0 ? round2(rateSum / rateCnt) : null,
			siteAvg: diffCnt > 0 ? round2(siteSum / diffCnt) : null,
			scoreDiff: diffCnt > 0 ? round2(diffSum / diffCnt) : null,
			ratedWorks: rateCnt,
		});
	}

	const filteredRows = rows.filter((row) => matchesMetricFilters(row, filters.metricFilters));
	const sorted = sortRows(filteredRows, filters.sortKey || 'sw', filters.sortDir);
	const limited = filters.topN > 0 ? sorted.slice(0, filters.topN) : sorted;

	return {
		kind: mode,
		summary: buildBaseSummary(collections.length, matched, core, patches, limited.length),
		rows: limited,
	};
}

export function computeRanking(
	core: CoreGraph,
	staff: StaffGraph | null,
	patches: Record<string, RuntimeSubjectPatch>,
	collections: UserCollectionItem[],
	filters: QueryFilters,
): RankingResult {
	if (filters.tab === 'cv') {
		return computeCvRanking(core, patches, collections, filters);
	}
	if (!staff) {
		const matched = filterCollections(core, patches, collections, filters);
		return {
			kind: filters.tab,
			summary: buildBaseSummary(collections.length, matched, core, patches, 0),
			rows: [],
		};
	}
	return computeStaffRanking(core, staff, patches, collections, filters, filters.tab);
}

export function getDrilldown(
	core: CoreGraph,
	staff: StaffGraph | null,
	chars: CharsGraph | null,
	patches: Record<string, RuntimeSubjectPatch>,
	collections: UserCollectionItem[],
	filters: QueryFilters,
	entityId: number,
): DrilldownResult | null {
	const person = getPersonMeta(core, patches, entityId);
	if (!person) return null;

	const matched = filterCollections(core, patches, collections, filters);
	const activePos = filters.tab === 'studio' ? filters.studioPositionIds : filters.positionIds;
	const posSet = activePos.length > 0 ? new Set(activePos) : null;
	const works: DrilldownWork[] = [];

	for (const item of matched) {
		const sidKey = String(item.subjectId);
		const roles: DrilldownRole[] = [];

		if (filters.tab === 'cv') {
			const usePatchEdges = Boolean(filters.preferPatch && patches[sidKey]?.cvEdges);
			const edges = usePatchEdges ? patches[sidKey]?.cvEdges : (core.cvEdges[sidKey] ?? patches[sidKey]?.cvEdges);
			const dubs = !usePatchEdges && core.cvEdges[sidKey] ? core.cvDub?.[sidKey] : undefined;
			if (edges) {
				for (let i = 0; i < edges.length; i += 3) {
					if (edges[i] !== entityId) continue;
					const cid = edges[i + 1];
					const rt = edges[i + 2];
					const dubType = dubs ? (dubs[i / 3] ?? 0) : 0;
					if (isExcludedCvEdge(rt, dubType, filters)) continue;
					const cname = chars?.characters[String(cid)] ?? patches[sidKey]?.characters?.[String(cid)] ?? `#${cid}`;
					roles.push({ characterId: cid, characterName: cname, roleType: rt });
				}
			}
		} else if (staff) {
			const edges = filters.preferPatch
				? (patches[sidKey]?.staffEdges ?? staff.staffEdges[sidKey])
				: (staff.staffEdges[sidKey] ?? patches[sidKey]?.staffEdges);
			if (edges) {
				for (let i = 0; i < edges.length; i += 2) {
					if (edges[i] !== entityId) continue;
					const pos = edges[i + 1];
					if (posSet && !posSet.has(pos)) continue;
					roles.push({ positionId: pos });
				}
			}
		}

		if (roles.length === 0) continue;
		const meta = getSubjectMeta(core, patches, item);
		const siteScore = meta[3] > 0 ? meta[3] : item.siteScore > 0 ? item.siteScore : null;
		works.push({
			subjectId: item.subjectId,
			title: meta[0] || item.nameCn || item.name,
			origTitle: meta[1] || item.name,
			year: meta[2] || item.year || 0,
			collectionType: item.type,
			userRate: item.rate > 0 ? item.rate : null,
			siteScore,
			roles,
		});
	}

	works.sort((a, b) => {
		const ra = a.userRate ?? -1;
		const rb = b.userRate ?? -1;
		if (ra !== rb) return rb - ra;
		return b.year - a.year;
	});

	return {
		entityId,
		name: person[0],
		cnName: person[1],
		personType: person[2],
		gender: person[3],
		works,
	};
}
