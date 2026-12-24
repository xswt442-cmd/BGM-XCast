const KEY = 'bgmxcast-token';

function createTokenState() {
	let token = $state<string>(typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) || '' : '');

	return {
		get token() {
			return token;
		},
		get hasToken() {
			return token.trim().length > 0;
		},
		set(value: string) {
			token = value.trim();
			if (typeof localStorage !== 'undefined') {
				if (token) localStorage.setItem(KEY, token);
				else localStorage.removeItem(KEY);
			}
		},
		clear() {
			token = '';
			if (typeof localStorage !== 'undefined') {
				localStorage.removeItem(KEY);
			}
		},
	};
}

export const tokenState = createTokenState();
