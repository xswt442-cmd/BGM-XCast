const KEY = 'bgmxcast-theme';

export type ThemeMode = 'light' | 'dark';

function readInitial(): ThemeMode {
	if (typeof window === 'undefined') return 'light';
	const saved = localStorage.getItem(KEY);
	if (saved === 'light' || saved === 'dark') return saved;
	return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function createThemeState() {
	let mode = $state<ThemeMode>(readInitial());

	function apply(next: ThemeMode) {
		mode = next;
		if (typeof document !== 'undefined') {
			document.documentElement.classList.remove('light', 'dark');
			document.documentElement.classList.add(next);
		}
		if (typeof localStorage !== 'undefined') {
			localStorage.setItem(KEY, next);
		}
	}

	return {
		get mode() {
			return mode;
		},
		toggle() {
			apply(mode === 'dark' ? 'light' : 'dark');
		},
		set: apply,
	};
}

export const themeState = createThemeState();
