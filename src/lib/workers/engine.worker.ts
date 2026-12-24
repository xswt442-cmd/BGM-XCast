import { computeRanking, getDrilldown } from '$lib/engine/ranker';
import type {
	CharsGraph,
	CoreGraph,
	DrilldownResult,
	QueryFilters,
	RankingResult,
	RuntimeSubjectPatch,
	StaffGraph,
	UserCollectionItem,
} from '$lib/engine/types';

export type WorkerRequest =
	| { id: number; type: 'setCore'; core: CoreGraph }
	| { id: number; type: 'setStaff'; staff: StaffGraph }
	| { id: number; type: 'setChars'; chars: CharsGraph }
	| { id: number; type: 'setPatches'; patches: Record<string, RuntimeSubjectPatch> }
	| { id: number; type: 'setCollections'; collections: UserCollectionItem[] }
	| { id: number; type: 'compute'; filters: QueryFilters }
	| { id: number; type: 'drilldown'; filters: QueryFilters; entityId: number };

export type WorkerResponse =
	| { id: number; ok: true; result?: RankingResult | DrilldownResult | null }
	| { id: number; ok: false; error: string };

let core: CoreGraph | null = null;
let staff: StaffGraph | null = null;
let chars: CharsGraph | null = null;
let patches: Record<string, RuntimeSubjectPatch> = {};
let collections: UserCollectionItem[] = [];

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
	const msg = event.data;
	try {
		switch (msg.type) {
			case 'setCore':
				core = msg.core;
				postMessage({ id: msg.id, ok: true });
				break;
			case 'setStaff':
				staff = msg.staff;
				postMessage({ id: msg.id, ok: true });
				break;
			case 'setChars':
				chars = msg.chars;
				postMessage({ id: msg.id, ok: true });
				break;
			case 'setPatches':
				patches = msg.patches;
				postMessage({ id: msg.id, ok: true });
				break;
			case 'setCollections':
				collections = msg.collections;
				postMessage({ id: msg.id, ok: true });
				break;
			case 'compute': {
				if (!core) {
					postMessage({ id: msg.id, ok: false, error: 'Core graph not loaded' });
					return;
				}
				const result = computeRanking(core, staff, patches, collections, msg.filters);
				postMessage({ id: msg.id, ok: true, result });
				break;
			}
			case 'drilldown': {
				if (!core) {
					postMessage({ id: msg.id, ok: false, error: 'Core graph not loaded' });
					return;
				}
				const result = getDrilldown(core, staff, chars, patches, collections, msg.filters, msg.entityId);
				postMessage({ id: msg.id, ok: true, result });
				break;
			}
		}
	} catch (err) {
		postMessage({ id: msg.id, ok: false, error: err instanceof Error ? err.message : String(err) });
	}
};
