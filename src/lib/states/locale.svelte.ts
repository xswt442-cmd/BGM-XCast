import { baseLocale, isLocale, overwriteGetLocale } from '$lib/paraglide/runtime';

const KEY = 'bgmxcast-locale';
export type AppLocale = 'zh' | 'en';

function readInitial(): AppLocale {
	if (typeof localStorage === 'undefined') return baseLocale;
	const saved = localStorage.getItem(KEY);
	if (saved && isLocale(saved)) return saved;
	return baseLocale;
}

const initial = readInitial();
let locale = $state<AppLocale>(initial);

// Route all m.*() message calls through Svelte 5 $state so switching updates instantly without reload.
overwriteGetLocale(() => locale);

if (typeof document !== 'undefined') {
	document.documentElement.lang = initial;
}

function apply(next: AppLocale) {
	locale = next;
	if (typeof document !== 'undefined') {
		document.documentElement.lang = next;
	}
	if (typeof localStorage !== 'undefined') {
		localStorage.setItem(KEY, next);
	}
}

export const localeState = {
	get current() {
		return locale;
	},
	toggle() {
		apply(locale === 'zh' ? 'en' : 'zh');
	},
	set: apply,
};
