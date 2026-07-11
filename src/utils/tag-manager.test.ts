import assert from 'node:assert/strict';
import test from 'node:test';
import { TagTreeNode } from '../types';
import { TagManager } from './tag-manager';

function findNode(nodes: TagTreeNode[], tagId: string): TagTreeNode | undefined {
	for (const node of nodes) {
		if (node.tag.id === tagId) return node;
		const child = findNode(node.children, tagId);
		if (child) return child;
	}
	return undefined;
}

test('tag expansion state survives tree rebuilds', () => {
	const manager = new TagManager();
	const parent = manager.createTag({ name: 'Parent', color: '#112233' });
	manager.createTag({ name: 'Child', color: '#445566', parentId: parent.id });

	manager.setTagExpanded(parent.id, false);
	assert.equal(manager.isTagExpanded(parent.id), false);
	assert.equal(findNode(manager.getTagTree(), parent.id)?.expanded, false);

	manager.updateTag(parent.id, { color: '#778899' });
	assert.equal(manager.isTagExpanded(parent.id), false);
	assert.equal(findNode(manager.getTagTree(), parent.id)?.expanded, false);

	manager.setTagExpanded(parent.id, true);
	assert.equal(findNode(manager.getTagTree(), parent.id)?.expanded, true);
});

test('adding a child expands its collapsed parent', () => {
	const manager = new TagManager();
	const parent = manager.createTag({ name: 'Parent', color: '#112233' });
	manager.setTagExpanded(parent.id, false);

	manager.createTag({ name: 'Child', color: '#445566', parentId: parent.id });

	const parentNode = findNode(manager.getTagTree(), parent.id);
	assert.equal(parentNode?.expanded, true);
	assert.equal(parentNode?.children.length, 1);
});

test('tag mutations are persisted and can be restored', () => {
	let persisted = [] as ReturnType<TagManager['getAllTags']>;
	const manager = new TagManager([], (tags) => { persisted = tags; });
	const parent = manager.createTag({ name: 'Persisted parent', color: '#123456' });
	manager.createTag({ name: 'Persisted child', color: '#654321', parentId: parent.id });

	const restored = new TagManager(persisted);
	assert.equal(restored.getTagByName('Persisted parent')?.color, '#123456');
	assert.equal(restored.getTagByName('Persisted child')?.parentId, parent.id);
});
