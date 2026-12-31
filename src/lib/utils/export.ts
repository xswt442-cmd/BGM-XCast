import type { CvResult, CvRow, GenderMode, RankingResult, StaffRow, TabKey } from '$lib/engine/types';

function escapeCsvCell(value: unknown): string {
	if (value === null || value === undefined) return '';
	const str = String(value);
	if (/[",\r\n]/.test(str)) {
		return `"${str.replace(/"/g, '""')}"`;
	}
	return str;
}

export function getVisibleCvRows(result: CvResult, genderMode: GenderMode): CvRow[] {
	if (genderMode === 'female') return result.female;
	if (genderMode === 'male') return result.male;
	if (genderMode === 'split') return [...result.female, ...result.male];
	return result.all;
}

export function buildCsv(result: RankingResult, genderMode: GenderMode = 'all'): string {
	const lines: string[] = [];
	if (result.kind === 'cv') {
		const header = [
			'id',
			'name',
			'cn_name',
			'gender',
			'composite_rate',
			'work_rate',
			'char_rate',
			'row_rate',
			'lead_rate',
			'seen_works',
			'total_works',
			'seen_chars',
			'total_chars',
			'seen_rows',
			'total_rows',
			'seen_lead',
			'total_lead',
			'avg_score',
			'avg_score_lead',
			'avg_score_non_lead',
			'site_avg_score',
			'score_diff',
		];
		lines.push(header.join(','));
		const rows: CvRow[] = getVisibleCvRows(result, genderMode);
		for (const r of rows) {
			lines.push(
				[
					r.id,
					r.name,
					r.cnName,
					r.gender,
					r.avg,
					r.r1,
					r.r2,
					r.r3,
					r.r4,
					r.sw,
					r.aw,
					r.sc,
					r.ac,
					r.sr,
					r.ar,
					r.sl,
					r.al,
					r.avgRate,
					r.avgRateLead,
					r.avgRateNon,
					r.siteAvg,
					r.scoreDiff,
				]
					.map(escapeCsvCell)
					.join(','),
			);
		}
	} else {
		const header = [
			'id',
			'name',
			'cn_name',
			'person_type',
			'work_rate',
			'seen_works',
			'total_works',
			'roles',
			'avg_score',
			'site_avg_score',
			'score_diff',
			'position_ids',
		];
		lines.push(header.join(','));
		const rows: StaffRow[] = result.rows;
		for (const r of rows) {
			lines.push(
				[
					r.id,
					r.name,
					r.cnName,
					r.personType,
					r.r1,
					r.sw,
					r.aw,
					r.roles,
					r.avgRate,
					r.siteAvg,
					r.scoreDiff,
					r.positions.join(';'),
				]
					.map(escapeCsvCell)
					.join(','),
			);
		}
	}
	return '\uFEFF' + lines.join('\r\n');
}

export function buildJson(result: RankingResult, username: string): string {
	return JSON.stringify(
		{
			user: username,
			exportedAt: new Date().toISOString(),
			kind: result.kind,
			summary: result.summary,
			data:
				result.kind === 'cv' ? { all: result.all, female: result.female, male: result.male } : { rows: result.rows },
		},
		null,
		2,
	);
}

export function triggerDownload(filename: string, content: string, mime: string): void {
	const blob = new Blob([content], { type: mime });
	const url = URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = url;
	a.download = filename;
	document.body.appendChild(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface UrlState {
	user: string;
	tab: TabKey;
	minWorks?: number;
	excludeMinor?: boolean;
	excludeNarration?: boolean;
	excludeCameo?: boolean;
	excludeNonJpDub?: boolean;
	genderMode?: 'split' | 'all' | 'female' | 'male';
	topN?: number;
	sortKey?: string;
	sortDir?: 'asc' | 'desc';
	view?: 'table' | 'cards';
}

export function parseUrlState(search: string): UrlState {
	const params = new URLSearchParams(search);
	const user = (params.get('user') || '').trim();
	const rawTab = params.get('tab');
	const tab: TabKey = rawTab === 'staff' || rawTab === 'studio' ? rawTab : 'cv';
	const minRaw = params.get('min');
	const minWorks = minRaw && /^\d+$/.test(minRaw) ? Number(minRaw) : undefined;
	const minorRaw = params.get('minor');
	const excludeMinor = minorRaw === '0' ? false : minorRaw === '1' ? true : undefined;
	const narrationRaw = params.get('narration');
	const excludeNarration = narrationRaw === '1' ? true : narrationRaw === '0' ? false : undefined;
	const cameoRaw = params.get('cameo');
	const excludeCameo = cameoRaw === '1' ? true : cameoRaw === '0' ? false : undefined;
	const nonJpRaw = params.get('nonjp');
	const excludeNonJpDub = nonJpRaw === '1' ? true : nonJpRaw === '0' ? false : undefined;
	const gRaw = params.get('gender');
	const genderMode = gRaw === 'split' || gRaw === 'all' || gRaw === 'female' || gRaw === 'male' ? gRaw : undefined;
	const topRaw = params.get('top');
	const topN = topRaw && /^\d+$/.test(topRaw) ? Number(topRaw) : undefined;
	const sortKey = params.get('sort') || undefined;
	const dirRaw = params.get('dir');
	const sortDir = dirRaw === 'asc' || dirRaw === 'desc' ? dirRaw : undefined;
	const viewRaw = params.get('view');
	const view = viewRaw === 'table' || viewRaw === 'cards' ? viewRaw : undefined;
	return {
		user,
		tab,
		minWorks,
		excludeMinor,
		excludeNarration,
		excludeCameo,
		excludeNonJpDub,
		genderMode,
		topN,
		sortKey,
		sortDir,
		view,
	};
}

export function serializeUrlState(state: UrlState): string {
	const params = new URLSearchParams();
	if (state.user) params.set('user', state.user);
	if (state.tab !== 'cv') params.set('tab', state.tab);
	if (state.minWorks !== undefined) params.set('min', String(state.minWorks));
	if (state.excludeMinor === false) params.set('minor', '0');
	if (state.excludeNarration === true) params.set('narration', '1');
	if (state.excludeCameo === true) params.set('cameo', '1');
	if (state.excludeNonJpDub === true) params.set('nonjp', '1');
	if (state.genderMode && state.genderMode !== 'split') params.set('gender', state.genderMode);
	if (state.topN !== undefined && state.topN !== 100) params.set('top', String(state.topN));
	if (state.sortKey) params.set('sort', state.sortKey);
	if (state.sortDir) params.set('dir', state.sortDir);
	if (state.view && state.view !== 'table') params.set('view', state.view);
	const qs = params.toString();
	return qs ? `?${qs}` : '';
}
