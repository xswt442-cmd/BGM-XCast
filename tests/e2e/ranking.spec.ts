import { expect, test } from '@playwright/test';

const mockUser = {
	id: 844595,
	username: 'megalovania',
	nickname: 'TestViewer',
	avatar: { medium: '' },
};

const mockCollections = {
	total: 4,
	limit: 100,
	offset: 0,
	data: [
		{
			subject_id: 8,
			type: 2,
			rate: 9,
			subject: { name: 'Code Geass R2', name_cn: 'Code Geass 反叛的鲁路修 R2', date: '2008-04-06', score: 8.2 },
		},
		{
			subject_id: 253,
			type: 2,
			rate: 10,
			subject: { name: 'Cowboy Bebop', name_cn: '星际牛仔', date: '1998-04-03', score: 9.1 },
		},
		{
			subject_id: 18635,
			type: 2,
			rate: 6,
			subject: { name: 'Guilty Crown', name_cn: '罪恶王冠', date: '2011-10-13', score: 6.6 },
		},
		{
			subject_id: 328609,
			type: 2,
			rate: 8,
			subject: { name: 'Bocchi the Rock!', name_cn: '孤独摇滚！', date: '2022-10-08', score: 8.4 },
		},
	],
};

test.beforeEach(async ({ page }) => {
	await page.route('https://api.bgm.tv/v0/users/**', async (route) => {
		const url = route.request().url();
		if (url.includes('/collections')) {
			await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mockCollections) });
		} else {
			await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mockUser) });
		}
	});
});

test('queries user, switches dimensions, toggles minor filter, opens drilldown, and exports', async ({ page }) => {
	await page.goto('/?top=0');

	await page.getByTestId('user-input').fill('megalovania');
	await page.getByTestId('search-submit').click();

	await expect(page.getByTestId('profile-nickname')).toHaveText('TestViewer');
	await expect(page.getByTestId('summary-matched')).toHaveText('4');
	await expect(page.getByTestId('row-3818')).toBeVisible();
	await expect(page.getByTestId('row-4765')).toBeVisible();
	await expect(page.getByTestId('row-30858')).toBeVisible();

	// Toggle exclude minor roles & narration roles
	await page.getByTestId('toggle-exclude-minor').click();
	await expect(page.getByTestId('row-4765')).toBeVisible();
	await page.getByTestId('toggle-exclude-narration').click();
	await expect(page).toHaveURL(/narration=1/);
	await expect(page.getByTestId('row-4765')).toBeVisible();
	await page.getByTestId('toggle-exclude-cameo').click();
	await expect(page).toHaveURL(/cameo=1/);
	await expect(page.getByTestId('row-4765')).toBeVisible();
	await page.getByTestId('toggle-exclude-non-jp').click();
	await expect(page).toHaveURL(/nonjp=1/);
	await expect(page.getByTestId('row-4765')).toBeVisible();

	// Collection status multi-select popover
	await page.getByTestId('collection-trigger').click();
	await page.getByTestId('coll-opt-3').click();
	await expect(page.getByTestId('collection-trigger')).toContainText('2');
	await page.getByTestId('coll-opt-3').click();
	await page.keyboard.press('Escape');

	// Metric range filter popover (stackable filter + reset)
	await page.getByTestId('metrics-trigger').click();
	await page.getByTestId('metric-min-avgRate').fill('10');
	await page.getByTestId('metric-min-avgRate').blur();
	await expect(page.getByTestId('metrics-trigger')).toContainText('·');
	await page.getByTestId('metrics-reset').click();
	await page.keyboard.press('Escape');
	await expect(page.getByTestId('row-4765')).toBeVisible();

	// Sort by avgRate (female section header in split mode)
	await page.getByTestId('section-female').getByTestId('sort-avgRate').click();
	await expect(page.getByTestId('section-female').getByTestId('sort-avgRate')).toContainText('▼');

	// Open CV drilldown drawer (lazy loads anime-chars.json)
	await page.getByTestId('row-3818').click();
	await expect(page.getByTestId('detail-drawer')).toBeVisible();
	await expect(page.getByTestId('detail-drawer')).toContainText('ルルーシュ');
	await page.getByTestId('drawer-close').click();
	await expect(page.getByTestId('detail-drawer')).toBeHidden();

	// Switch to Staff tab (lazy loads anime-staff.json)
	await page.getByTestId('tab-staff').click();
	await expect(page.getByTestId('section-staff')).toBeVisible();

	// Switch to Studio tab
	await page.getByTestId('tab-studio').click();
	await expect(page.getByTestId('section-studio')).toBeVisible();
	await expect(page.getByTestId('row-189')).toBeVisible();

	// Switch to Cards view and back
	await page.getByTestId('view-cards').click();
	await expect(page.getByTestId('card-grid')).toBeVisible();
	await page.getByTestId('view-table').click();
	await expect(page.getByTestId('section-studio')).toBeVisible();

	// Trigger CSV download via unified Export dropdown
	const downloadPromise = page.waitForEvent('download');
	await page.getByTestId('export-trigger').click();
	await page.getByTestId('export-csv').click();
	const download = await downloadPromise;
	expect(download.suggestedFilename()).toContain('bgm-xcast-megalovania-studio.csv');
});

test('supports 3-scheme themes, anchored settings popover, split mode menu, and language toggle', async ({ page }) => {
	await page.goto('/?user=megalovania&tab=cv&view=cards');
	await expect(page.getByTestId('card-grid')).toBeVisible();

	// 3-scheme theme switcher
	await page.getByTestId('theme-trigger').click();
	await page.getByTestId('theme-opt-dark').click();
	await expect(page.locator('html')).toHaveClass(/theme-dark/);

	await page.getByTestId('theme-trigger').click();
	await page.getByTestId('theme-opt-sky').click();
	await expect(page.locator('html')).toHaveClass(/theme-sky/);

	await page.getByTestId('theme-trigger').click();
	await page.getByTestId('theme-opt-sun').click();
	await expect(page.locator('html')).toHaveClass(/theme-sun/);

	// Anchored settings popover (not fullscreen modal)
	await page.getByTestId('settings-btn').click();
	await expect(page.getByTestId('settings-popover')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page.getByTestId('settings-popover')).toBeHidden();

	// Split query button mode dropdown
	await page.getByTestId('mode-trigger').click();
	await page.getByTestId('mode-live').click();
	await page.getByTestId('mode-trigger').click();
	await page.getByTestId('mode-cached').click();

	await page.getByTestId('locale-toggle').click();
	await expect(page.locator('html')).toHaveAttribute('lang', 'en');
	await expect(page.getByTestId('search-submit')).toContainText('Explore');
	await expect(page.getByTestId('tab-cv')).toContainText('Voice Cast');

	await page.getByTestId('locale-toggle').click();
	await expect(page.locator('html')).toHaveAttribute('lang', 'zh');
	await expect(page.getByTestId('search-submit')).toContainText('查询');
	await expect(page.getByTestId('tab-cv')).toContainText('CV 声优');

	// Clearing cache clears stale results so no dead table remains
	await page.getByTestId('settings-btn').click();
	await page.getByTestId('settings-popover').getByRole('button', { name: '清空缓存' }).click();
	await expect(page.getByTestId('card-grid')).toBeHidden();
});

test('stopping live fetch locks controls, shows incomplete banner, and supports retry', async ({ page }) => {
	let slow = true;
	await page.route('https://api.bgm.tv/v0/users/missing_user', async (route) => {
		await new Promise((r) => setTimeout(r, 600));
		await route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ title: 'Not Found' }) });
	});
	await page.route('https://api.bgm.tv/v0/subjects/**', async (route) => {
		if (slow) {
			await new Promise((r) => setTimeout(r, 1500));
		}
		await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
	});

	await page.goto('/?top=0');
	await page.getByTestId('user-input').fill('megalovania');
	await page.getByTestId('search-submit').click();
	await expect(page.getByTestId('summary-matched')).toHaveText('4');

	const femaleSortSw = page.getByTestId('section-female').getByTestId('sort-sw');
	await femaleSortSw.click();
	await expect(femaleSortSw).toContainText('▼');
	await expect(page).toHaveURL(/sort=sw&dir=desc/);
	const initialRowIds = await page
		.getByTestId('section-female')
		.locator('tbody tr[data-testid^="row-"]')
		.evaluateAll((els) => els.map((el) => el.getAttribute('data-testid')));

	// Trigger a 404 query and try clicking sort header and controls while loading
	await page.getByTestId('user-input').fill('missing_user');
	await page.getByTestId('search-submit').click();
	await expect(page.getByTestId('tab-staff')).toBeDisabled();
	await expect(page.getByTestId('filter-search')).toBeDisabled();
	await expect(page.getByTestId('export-trigger')).toBeDisabled();
	await expect(page.getByTestId('topn-trigger')).toBeDisabled();
	await expect(femaleSortSw).toHaveAttribute('aria-disabled', 'true');
	await femaleSortSw.click({ force: true });
	await expect(femaleSortSw).toContainText('▼');

	// Wait for 404 completion: arrow, row order, and URL stay consistent
	await expect(page.getByRole('alert')).toBeVisible();
	await expect(page.getByTestId('tab-staff')).toBeEnabled();
	await expect(femaleSortSw).toContainText('▼');
	await expect(page).toHaveURL(/sort=sw&dir=desc/);
	const after404RowIds = await page
		.getByTestId('section-female')
		.locator('tbody tr[data-testid^="row-"]')
		.evaluateAll((els) => els.map((el) => el.getAttribute('data-testid')));
	expect(after404RowIds).toEqual(initialRowIds);

	// Switch to live fetch mode and re-query megalovania
	await page.getByTestId('mode-trigger').click();
	await page.getByTestId('mode-live').click();
	await page.getByTestId('user-input').fill('megalovania');
	await page.getByTestId('search-submit').click();

	const stopBtn = page.getByRole('button', { name: '停止' });
	await expect(stopBtn).toBeVisible();
	await expect(page.getByTestId('tab-staff')).toBeDisabled();
	await expect(femaleSortSw).toHaveAttribute('aria-disabled', 'true');

	// First stop: banner appears with incomplete count and results remain
	await stopBtn.click();
	await expect(stopBtn).toBeHidden();
	await expect(page.getByTestId('tab-staff')).toBeEnabled();
	const banner = page.getByTestId('patch-failed-banner');
	await expect(banner).toBeVisible();
	await expect(page.getByTestId('summary-matched')).toHaveText('4');

	// Retry while still slow and stop mid-retry: banner must reappear after loading ends
	await banner.getByRole('button', { name: '重试' }).click();
	await expect(stopBtn).toBeVisible();
	await stopBtn.click();
	await expect(stopBtn).toBeHidden();
	await expect(page.getByTestId('tab-staff')).toBeEnabled();
	await expect(banner).toBeVisible();

	// Allow retries to succeed, wait for loading to finish, then verify banner clears
	slow = false;
	await banner.getByRole('button', { name: '重试' }).click();
	await expect(page.getByTestId('tab-staff')).toBeEnabled();
	await expect(stopBtn).toBeHidden();
	await expect(banner).toBeHidden();
	await expect(page.getByTestId('summary-matched')).toHaveText('4');
	await expect(page).toHaveURL(/sort=sw&dir=desc/);
});
