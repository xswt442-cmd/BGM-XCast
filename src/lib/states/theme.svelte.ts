const KEY = 'bgmxcast-theme';

export type ThemeMode = 'sun' | 'dark' | 'sky';

function readInitial(): ThemeMode {
	if (typeof window === 'undefined') return 'sun';
	const saved = localStorage.getItem(KEY);
	if (saved === 'light') return 'sun';
	if (saved === 'sun' || saved === 'dark' || saved === 'sky') return saved;
	return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'sun';
}

function createThemeState() {
	let mode = $state<ThemeMode>(readInitial());

	function apply(next: ThemeMode) {
		mode = next;
		if (typeof document !== 'undefined') {
			document.documentElement.classList.remove('theme-sun', 'theme-dark', 'theme-sky', 'light', 'dark');
			document.documentElement.classList.add(`theme-${next}`);
		}
		if (typeof localStorage !== 'undefined') {
			localStorage.setItem(KEY, next);
		}
	}

	return {
		get mode() {
			return mode;
		},
		set: apply,
		cycle() {
			const order: ThemeMode[] = ['sun', 'dark', 'sky'];
			const next = order[(order.indexOf(mode) + 1) % order.length];
			apply(next);
		},
	};
}

export const themeState = createThemeState();
