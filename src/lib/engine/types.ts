export type SubjectTypeKey = 'anime';

export const SUBJECT_TYPE_ID: Record<SubjectTypeKey, number> = {
	anime: 2,
};

export type TabKey = 'cv' | 'staff' | 'studio';
export type GenderMode = 'split' | 'all' | 'female' | 'male';
export type SortDir = 'asc' | 'desc';

/** Compact subject tuple: [nameCnOrOrig, nameOrig, year, siteScore, nsfwFlag] */
export type SubjectTuple = [string, string, number, number, number];

/** Compact person/company tuple: [name, cnName, type(1=person,2=company,3=group), gender('f'|'m'|''), isSeiyu(0|1)] */
export type PersonTuple = [string, string, number, string, number];

/** Pre-aggregated CV denominator tuple: [worksNo4, charsNo4, rowsNo4, leadNo4, worksAll, charsAll, rowsAll] */
export type CvDenTuple = [number, number, number, number, number, number, number];

export interface PositionMeta {
	id: number;
	cn: string;
	en: string;
	categories: string[];
}

export interface CategoryMeta {
	id: string;
	cn: string;
	order: number;
}

export interface PositionsData {
	subjectType: string;
	subjectTypeId: number;
	categories: CategoryMeta[];
	presets: Record<string, number[]>;
	positions: Record<string, PositionMeta>;
}

export interface GraphManifest {
	schemaVersion: number;
	subjectType: SubjectTypeKey;
	subjectTypeId: number;
	version: string;
	generatedAt: string;
	archiveName: string;
	archiveSha256: string;
	stats: {
		subjects: number;
		persons: number;
		cvEdges: number;
		staffEdges: number;
		characters: number;
	};
	files: {
		core: string;
		staff: string;
		chars: string;
	};
}

export interface CoreGraph {
	manifest: GraphManifest;
	positions: PositionsData;
	subjects: Record<string, SubjectTuple>;
	persons: Record<string, PersonTuple>;
	cvDen: Record<string, CvDenTuple>;
	/** Flat triples per subject_id: [pid, cid, roleType, ...] */
	cvEdges: Record<string, number[]>;
	/** Sparse parallel dub types per subject_id (0=default, 1=yue, 2=live, 3=zh, 4=ja, 5=en, 6=ko) */
	cvDub?: Record<string, number[]>;
}

export interface StaffGraph {
	version: string;
	/** Flat pairs per subject_id: [pid, positionId, ...] */
	staffEdges: Record<string, number[]>;
}

export interface CharsGraph {
	version: string;
	characters: Record<string, string>;
}

export interface RuntimeSubjectPatch {
	sid: number;
	fetchedAt: number;
	subject?: SubjectTuple;
	persons?: Record<string, PersonTuple>;
	characters?: Record<string, string>;
	/** Flat triples [pid, cid, roleType, ...] */
	cvEdges?: number[];
	/** Flat pairs [pid, positionId, ...] */
	staffEdges?: number[];
}

export interface UserProfile {
	id: number;
	username: string;
	nickname: string;
	avatarUrl: string;
}

export interface UserCollectionItem {
	subjectId: number;
	/** 1=wish, 2=done/watched, 3=doing/watching, 4=on_hold, 5=dropped */
	type: number;
	/** 1..10 or 0 if unrated */
	rate: number;
	name: string;
	nameCn: string;
	year: number;
	siteScore: number;
}

export interface MetricRange {
	min?: number | null;
	max?: number | null;
}

export interface QueryFilters {
	tab: TabKey;
	collectionTypes: number[];
	minWorks: number;
	excludeMinor: boolean;
	excludeNarration: boolean;
	excludeCameo: boolean;
	excludeNonJpDub: boolean;
	seiyuOnly: boolean;
	genderMode: GenderMode;
	yearFrom: number | null;
	yearTo: number | null;
	search: string;
	topN: number; // 0 means all
	positionIds: number[];
	studioPositionIds: number[];
	sortKey: string;
	sortDir: SortDir;
	preferPatch?: boolean;
	metricFilters?: Record<string, MetricRange>;
}

export interface CvRow {
	id: number;
	name: string;
	cnName: string;
	gender: string;
	isSeiyu: boolean;
	sw: number;
	aw: number;
	r1: number;
	sc: number;
	ac: number;
	r2: number;
	sr: number;
	ar: number;
	r3: number;
	sl: number;
	al: number;
	r4: number;
	avg: number;
	avgRate: number | null;
	avgRateLead: number | null;
	avgRateNon: number | null;
	siteAvg: number | null;
	scoreDiff: number | null;
	ratedWorks: number;
}

export interface StaffRow {
	id: number;
	name: string;
	cnName: string;
	personType: number;
	sw: number;
	aw: number;
	r1: number;
	roles: number;
	positions: number[];
	avgRate: number | null;
	siteAvg: number | null;
	scoreDiff: number | null;
	ratedWorks: number;
}

export interface UserSummary {
	totalCollected: number;
	matchedAnime: number;
	ratedAnime: number;
	meanScore: number | null;
	patchedCount: number;
	entityCount: number;
}

export interface CvResult {
	kind: 'cv';
	summary: UserSummary;
	all: CvRow[];
	female: CvRow[];
	male: CvRow[];
}

export interface StaffResult {
	kind: 'staff' | 'studio';
	summary: UserSummary;
	rows: StaffRow[];
}

export type RankingResult = CvResult | StaffResult;

export interface DrilldownRole {
	characterId?: number;
	characterName?: string;
	roleType?: number;
	positionId?: number;
}

export interface DrilldownWork {
	subjectId: number;
	title: string;
	origTitle: string;
	year: number;
	collectionType: number;
	userRate: number | null;
	siteScore: number | null;
	roles: DrilldownRole[];
}

export interface DrilldownResult {
	entityId: number;
	name: string;
	cnName: string;
	personType: number;
	gender: string;
	works: DrilldownWork[];
}
