import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function extractPlaceholders(value: string): string[] {
	return Array.from(value.matchAll(/\{(\w+)\}/g), (m) => m[1]).sort();
}

describe('i18n message parity', () => {
	it('keeps zh and en keys and placeholders in sync', () => {
		const zh = JSON.parse(fs.readFileSync(path.resolve('messages/zh.json'), 'utf-8')) as Record<string, string>;
		const en = JSON.parse(fs.readFileSync(path.resolve('messages/en.json'), 'utf-8')) as Record<string, string>;

		const zhKeys = Object.keys(zh)
			.filter((k) => k !== '$schema')
			.sort();
		const enKeys = Object.keys(en)
			.filter((k) => k !== '$schema')
			.sort();

		expect(enKeys).toEqual(zhKeys);
		for (const key of zhKeys) {
			expect(extractPlaceholders(en[key]), `placeholders mismatch for ${key}`).toEqual(extractPlaceholders(zh[key]));
		}
	});
});
