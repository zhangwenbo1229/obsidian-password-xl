import assert from 'node:assert/strict';
import test from 'node:test';
import { reorderStoragePaths } from './storage-path-order';

test('moves a storage path before another path', () => {
	assert.deepEqual(reorderStoragePaths(['A', 'B', 'C'], 2, 0, false), ['C', 'A', 'B']);
});

test('moves a storage path after another path', () => {
	assert.deepEqual(reorderStoragePaths(['A', 'B', 'C'], 0, 1, true), ['B', 'A', 'C']);
});

test('keeps path objects intact and rejects invalid indices', () => {
	const first = { path: 'first.md' };
	const second = { path: 'second.md' };
	assert.deepEqual(reorderStoragePaths([first, second], 0, 0, false), [first, second]);
	assert.throws(() => reorderStoragePaths([first], -1, 0, false));
});
