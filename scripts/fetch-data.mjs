import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';

const DEFAULT_RELEASE_BASE = 'https://github.com/xswt442-cmd/BGM-XCast/releases/download/data-latest';
const SUBJECT_TYPE = process.env.DATA_SUBJECT_TYPE || 'anime';
const OUT_DIR = path.resolve(process.cwd(), 'static', 'data', SUBJECT_TYPE);
const args = new Set(process.argv.slice(2));
const useFixture = args.has('--fixture');
const force = args.has('--force');

function resolvePython() {
	if (process.env.PYTHON) return process.env.PYTHON;
	if (process.platform === 'win32') {
		if (fs.existsSync('E:\\Python\\python.exe')) return 'E:\\Python\\python.exe';
		return 'python';
	}
	return 'python3';
}

function buildFixture() {
	const py = resolvePython();
	const script = path.resolve(process.cwd(), 'pipeline', 'build_graph.py');
	console.log(`[data] Generating fixture graph with ${py}...`);
	execFileSync(py, [script, '--subject-type', SUBJECT_TYPE, '--fixture', '--out', OUT_DIR], {
		stdio: 'inherit',
	});
}

async function fetchBuffer(url) {
	const res = await fetch(url, {
		headers: { 'User-Agent': 'bgm-xcast-build/1.0' },
	});
	if (!res.ok) {
		throw new Error(`Failed to fetch ${url}: HTTP ${res.status} ${res.statusText}`);
	}
	return Buffer.from(await res.arrayBuffer());
}

async function main() {
	const manifestPath = path.join(OUT_DIR, 'manifest.json');
	if (!force && fs.existsSync(manifestPath)) {
		const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
		const files = Object.values(manifest.files || {});
		const allExist = files.every((name) => fs.existsSync(path.join(OUT_DIR, name)));
		if (allExist) {
			console.log(`[data] Using existing ${SUBJECT_TYPE} graph (${manifest.version}) in ${OUT_DIR}`);
			return;
		}
	}

	if (useFixture) {
		buildFixture();
		return;
	}

	const baseUrl = (process.env.DATA_RELEASE_URL || DEFAULT_RELEASE_BASE).replace(/\/+$/, '');
	fs.mkdirSync(OUT_DIR, { recursive: true });
	console.log(`[data] Fetching ${SUBJECT_TYPE} manifest from ${baseUrl}...`);
	const manifestBuf = await fetchBuffer(`${baseUrl}/manifest.json`);
	const manifest = JSON.parse(manifestBuf.toString('utf-8'));
	fs.writeFileSync(manifestPath, manifestBuf);

	for (const fileName of Object.values(manifest.files)) {
		const gzUrl = `${baseUrl}/${fileName}.gz`;
		console.log(`[data] Downloading ${gzUrl}...`);
		const gzBuf = await fetchBuffer(gzUrl);
		const jsonBuf = zlib.gunzipSync(gzBuf);
		fs.writeFileSync(path.join(OUT_DIR, fileName), jsonBuf);
		console.log(
			`[data] Wrote ${fileName} (${(gzBuf.length / 1024 / 1024).toFixed(2)} MB gz -> ${(jsonBuf.length / 1024 / 1024).toFixed(2)} MB)`,
		);
	}
	console.log(`[data] Ready: ${manifest.version}`);
}

main().catch((err) => {
	console.error('[data] Error:', err.message);
	process.exit(1);
});
