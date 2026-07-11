import assert from 'node:assert/strict';
import test from 'node:test';
import { ensurePasswordEntryIds, parsePasswordFile } from './password-parser';
import { serializePassword } from './password-serializer';

test('v2 format preserves multiline and colon-containing values', () => {
	const source = {
		id: '22222222-2222-4222-8222-222222222222',
		name: 'Title\nwith ## marker',
		url: 'github.com:test',
		username: 'user:name',
		password: ' pass:word ',
		tags: ['工作 标签', 'a:b'],
		notes: 'first line\ntime: 12:30\n## not a new card',
		customFields: { 'field:name': 'line 1\nline: 2' },
	};
	assert.deepEqual(parsePasswordFile(serializePassword(source)), [source]);
});

test('legacy ID migration only inserts hidden identifiers', () => {
	const legacy = '## Account\n用户名: user\n密码: pass\n';
	const migrated = ensurePasswordEntryIds(legacy);
	assert.equal(migrated.changed, true);
	assert.match(migrated.content, /^## Account\n<!-- password-xl-entry-id: [0-9a-f-]+ -->\n用户名: user/m);
	const entry = parsePasswordFile(migrated.content)[0];
	assert.ok(entry?.id);
	assert.equal(entry?.username, 'user');
	assert.equal(ensurePasswordEntryIds(migrated.content).changed, false);
});
