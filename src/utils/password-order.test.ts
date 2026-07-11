import assert from 'node:assert/strict';
import test from 'node:test';
import { PasswordData } from '../types';
import { movePasswordEntryAcrossFiles, reorderPasswordEntries } from './password-order';

const entries: PasswordData[] = ['A', 'B', 'C'].map((name) => ({
	id: `id-${name}`,
	name,
	url: '',
	username: name,
	password: name,
	tags: [],
	notes: '',
	customFields: {},
}));

test('reorders all entries using card identifiers', () => {
	const reordered = reorderPasswordEntries(entries, 'Passwords/data.md', [
		'id-C',
		'id-A',
		'id-B',
	]);
	assert.deepEqual(reordered.map((entry) => entry.name), ['C', 'A', 'B']);
});

test('rejects partial and cross-file orders', () => {
	assert.throws(
		() => reorderPasswordEntries(entries, 'Passwords/data.md', ['id-A']),
		/全部账密/,
	);
	assert.throws(
		() => reorderPasswordEntries(entries, 'Passwords/data.md', [
			'id-A',
			'other-id',
			'id-C',
		]),
		/标识无效/,
	);
});

test('moves an entry into the requested position in another file', () => {
	const moved = movePasswordEntryAcrossFiles(entries, 1, [entries[0] as PasswordData], 0, true);
	assert.deepEqual(moved.sourceEntries.map((entry) => entry.name), ['A', 'C']);
	assert.deepEqual(moved.targetEntries.map((entry) => entry.name), ['A', 'B']);
});
