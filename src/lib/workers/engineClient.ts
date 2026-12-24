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
import type { WorkerRequest, WorkerResponse } from './engine.worker';

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
type RequestPayload = DistributiveOmit<WorkerRequest, 'id'>;

export class EngineClient {
	private worker: Worker | null = null;
	private nextId = 1;
	private pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();

	private ensureWorker(): Worker {
		if (!this.worker) {
			this.worker = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' });
			this.worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
				const res = event.data;
				const entry = this.pending.get(res.id);
				if (!entry) return;
				this.pending.delete(res.id);
				if (res.ok) entry.resolve(res.result);
				else entry.reject(new Error(res.error));
			};
			this.worker.onerror = (event) => {
				const err = new Error(event.message || 'Engine worker crashed');
				for (const entry of this.pending.values()) entry.reject(err);
				this.pending.clear();
			};
		}
		return this.worker;
	}

	private call<T = void>(req: RequestPayload): Promise<T> {
		const worker = this.ensureWorker();
		const id = this.nextId++;
		return new Promise<T>((resolve, reject) => {
			this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
			worker.postMessage({ ...req, id });
		});
	}

	setCore(core: CoreGraph): Promise<void> {
		return this.call({ type: 'setCore', core });
	}
	setStaff(staff: StaffGraph): Promise<void> {
		return this.call({ type: 'setStaff', staff });
	}
	setChars(chars: CharsGraph): Promise<void> {
		return this.call({ type: 'setChars', chars });
	}
	setPatches(patches: Record<string, RuntimeSubjectPatch>): Promise<void> {
		return this.call({ type: 'setPatches', patches });
	}
	setCollections(collections: UserCollectionItem[]): Promise<void> {
		return this.call({ type: 'setCollections', collections });
	}
	compute(filters: QueryFilters): Promise<RankingResult> {
		return this.call<RankingResult>({ type: 'compute', filters });
	}
	drilldown(filters: QueryFilters, entityId: number): Promise<DrilldownResult | null> {
		return this.call<DrilldownResult | null>({ type: 'drilldown', filters, entityId });
	}
	dispose(): void {
		this.worker?.terminate();
		this.worker = null;
		this.pending.clear();
	}
}
