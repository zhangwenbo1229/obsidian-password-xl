import assert from 'node:assert/strict';
import test from 'node:test';
import { PasswordCard } from '../types';
import { SearchEngine } from './search-engine';

function createCard(overrides: Partial<PasswordCard> = {}): PasswordCard {
	return {
		id: 'card-1',
		title: 'GitHub',
		username: 'octocat',
		tags: ['工作'],
		customFields: { 部门: '研发' },
		sourcePath: 'Passwords/work.md',
		storagePathName: '工作账号',
		createdAt: Date.now(),
		updatedAt: Date.now(),
		...overrides,
	};
}

test('searches cards by configured storage path name', () => {
	const matching = createCard();
	const other = createCard({
		id: 'card-2',
		title: 'Email',
		storagePathName: '个人账号',
		sourcePath: 'Passwords/personal.md',
	});

	assert.deepEqual(
		SearchEngine.search([matching, other], '工作账号').map((result) => result.card.id),
		['card-1'],
	);
});

test('does not match a different storage path name', () => {
	assert.equal(SearchEngine.search([createCard()], '个人账号').length, 0);
});

test('keeps existing title, tag, custom-field and source-path search working', () => {
	const card = createCard();
	for (const query of ['GitHub', '工作', '研发', 'Passwords/work.md']) {
		assert.equal(SearchEngine.search([card], query).length, 1, query);
	}
});
