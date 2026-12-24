const KEY = 'bgmxcast-history';
const MAX_ITEMS = 8;

export interface HistoryItem {
	username: string;
	nickname: string;
	id: number;
	ts: number;
}

function readInitial(): HistoryItem[] {
	if (typeof localStorage === 'undefined') return [];
	try {
		const raw = localStorage.getItem(KEY);
		if (!raw) return [];
		const arr = JSON.parse(raw);
		return Array.isArray(arr) ? arr.slice(0, MAX_ITEMS) : [];
	} catch {
		return [];
	}
}

function createHistoryState() {
	let items = $state<HistoryItem[]>(readInitial());

	return {
		get items() {
			return items;
		},
		push(item: Omit<HistoryItem, 'ts'>) {
			const filtered = items.filter((x) => x.id !== item.id && x.username !== item.username);
			items = [{ ...item, ts: Date.now() }, ...filtered].slice(0, MAX_ITEMS);
			if (typeof localStorage !== 'undefined') {
				localStorage.setItem(KEY, JSON.stringify(items));
			}
		},
		clear() {
			items = [];
			if (typeof localStorage !== 'undefined') {
				localStorage.removeItem(KEY);
			}
		},
	};
}

export const historyState = createHistoryState();
