import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { build } from 'esbuild';

function runNode(args) {
	return new Promise((resolve, reject) => {
		const child = spawn(process.execPath, args, { stdio: 'inherit' });
		child.on('error', reject);
		child.on('exit', (code) => {
			if (code === 0) {
				resolve();
			} else {
				reject(new Error(`Test process exited with code ${code ?? 'unknown'}`));
			}
		});
	});
}

const outputDirectory = await mkdtemp(path.join(tmpdir(), 'password-xl-tests-'));

try {
	const parserTest = path.join(outputDirectory, 'password-parser.test.cjs');
	const encryptionTest = path.join(outputDirectory, 'encryption.test.cjs');
	const tagManagerTest = path.join(outputDirectory, 'tag-manager.test.cjs');
	const passwordFileTransferTest = path.join(outputDirectory, 'password-file-transfer.test.cjs');
	const passwordOrderTest = path.join(outputDirectory, 'password-order.test.cjs');
	const searchEngineTest = path.join(outputDirectory, 'search-engine.test.cjs');
	const storagePathOrderTest = path.join(outputDirectory, 'storage-path-order.test.cjs');
	const passwordFormatTest = path.join(outputDirectory, 'password-format.test.cjs');

	await Promise.all([
		build({
			entryPoints: ['src/utils/password-parser.test.ts'],
			bundle: true,
			platform: 'node',
			format: 'cjs',
			outfile: parserTest,
			logLevel: 'silent',
		}),
		build({
			entryPoints: ['src/utils/encryption.test.ts'],
			bundle: true,
			platform: 'node',
			format: 'cjs',
			outfile: encryptionTest,
			logLevel: 'silent',
		}),
		build({
			entryPoints: ['src/utils/tag-manager.test.ts'],
			bundle: true,
			platform: 'node',
			format: 'cjs',
			outfile: tagManagerTest,
			logLevel: 'silent',
		}),
		build({
			entryPoints: ['src/utils/password-file-transfer.test.ts'],
			bundle: true,
			platform: 'node',
			format: 'cjs',
			outfile: passwordFileTransferTest,
			logLevel: 'silent',
			plugins: [{
				name: 'obsidian-test-stub',
				setup(build) {
					build.onResolve({ filter: /^obsidian$/ }, () => ({
						path: 'obsidian',
						namespace: 'obsidian-test-stub',
					}));
					build.onLoad({ filter: /.*/, namespace: 'obsidian-test-stub' }, () => ({
						contents: 'export class TFile {}',
						loader: 'js',
					}));
				},
			}],
		}),
		build({
			entryPoints: ['src/utils/password-order.test.ts'],
			bundle: true,
			platform: 'node',
			format: 'cjs',
			outfile: passwordOrderTest,
			logLevel: 'silent',
		}),
		build({
			entryPoints: ['src/utils/search-engine.test.ts'],
			bundle: true,
			platform: 'node',
			format: 'cjs',
			outfile: searchEngineTest,
			logLevel: 'silent',
		}),
		build({
			entryPoints: ['src/utils/storage-path-order.test.ts'],
			bundle: true,
			platform: 'node',
			format: 'cjs',
			outfile: storagePathOrderTest,
			logLevel: 'silent',
		}),
		build({
			entryPoints: ['src/utils/password-format.test.ts'],
			bundle: true,
			platform: 'node',
			format: 'cjs',
			outfile: passwordFormatTest,
			logLevel: 'silent',
		}),
	]);

	await runNode([parserTest]);
	await runNode(['--test', encryptionTest]);
	await runNode(['--test', tagManagerTest]);
	await runNode(['--test', passwordFileTransferTest]);
	await runNode(['--test', passwordOrderTest]);
	await runNode(['--test', searchEngineTest]);
	await runNode(['--test', storagePathOrderTest]);
	await runNode(['--test', passwordFormatTest]);
} finally {
	await rm(outputDirectory, { recursive: true, force: true });
}
