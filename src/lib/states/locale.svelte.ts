import { getLocale, setLocale } from '$lib/paraglide/runtime';

const KEY = 'bgmxcast-locale';
export type AppLocale = 'zh' | 'en';

function readInitial(): AppLocale {
	if (typeof window === 'undefined') return 'zh';
	const saved = localStorage.getItem(KEY);
	if (saved === 'en' || saved === 'zh') return saved;
	const cur = getLocale();
	return cur === 'en' ? 'en' : 'zh';
}

function createLocaleState() {
	const initial = readInitial();
	let locale = $state<AppLocale>(initial);

	function apply(next: AppLocale) {
		locale = next;
		setLocale(next, { reload: false });
		if (typeof document !== 'undefined') {
			document.documentElement.lang = next;
		}
		if (typeof localStorage !== 'undefined') {
			localStorage.setItem(KEY, next);
		}
	}

	if (typeof window !== 'undefined') {
		setLocale(initial, { reload: false });
		document.documentElement.lang = initial;
	}

	return {
		get current() {
			return locale;
		},
		toggle() {
			apply(locale === 'zh' ? 'en' : 'zh');
		},
		set: apply,
	};
}

export const localeState = createLocaleState();
