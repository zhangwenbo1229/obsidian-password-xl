import { Tag, TagTreeNode, TagFilterConfig, TagStatistics, PasswordCard } from '../types';

export class TagManager {
	private tags: Map<string, Tag> = new Map();
	private tagTree: TagTreeNode[] = [];
	private collapsedTagIds = new Set<string>();
	private filterConfig: TagFilterConfig = {
		selectedTags: [],
		filterMode: 'OR',
		includeUntagged: false
	};
	private onChange?: (tags: Tag[]) => void;

	constructor(initialTags: Tag[] = [], onChange?: (tags: Tag[]) => void) {
		this.onChange = onChange;
		if (initialTags.length > 0) {
			initialTags.forEach((tag) => this.tags.set(tag.id, { ...tag }));
			this.buildTagTree();
		} else {
			this.initializeDefaultTags();
			this.persist();
		}
	}

	private persist(): void {
		this.onChange?.(Array.from(this.tags.values()).map((tag) => ({ ...tag })));
	}

	private initializeDefaultTags(): void {
		const defaultTags: Omit<Tag, 'id' | 'createdAt' | 'updatedAt'>[] = [
			{
				name: '工作',
				usageCount: 0,
				color: '#1976D2',
				icon: '💼'
			},
			{
				name: '个人',
				usageCount: 0,
				color: '#388E3C',
				icon: '👤'
			},
			{
				name: '财务',
				usageCount: 0,
				color: '#D32F2F',
				icon: '💰'
			},
			{
				name: '社交媒体',
				usageCount: 0,
				color: '#7B1FA2',
				icon: '📱'
			}
		];

		defaultTags.forEach(tagData => {
			const tag: Tag = {
				...tagData,
				id: this.generateTagId(),
				createdAt: Date.now(),
				updatedAt: Date.now()
			};
			this.tags.set(tag.id, tag);
		});

		this.buildTagTree();
	}

	private generateTagId(): string {
		return `tag-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
	}

	getAllTags(): Tag[] {
		return Array.from(this.tags.values()).sort((a, b) => a.name.localeCompare(b.name));
	}

	getTagById(tagId: string): Tag | undefined {
		return this.tags.get(tagId);
	}

	getTagByName(tagName: string): Tag | undefined {
		return Array.from(this.tags.values()).find(tag => tag.name === tagName);
	}

	createTag(tagData: Omit<Tag, 'id' | 'createdAt' | 'updatedAt' | 'usageCount'>): Tag {
		const newTag: Tag = {
			name: tagData.name,
			parentId: tagData.parentId,
			color: tagData.color,
			icon: tagData.icon,
			description: tagData.description,
			id: this.generateTagId(),
			usageCount: 0,
			createdAt: Date.now(),
			updatedAt: Date.now()
		};

		this.tags.set(newTag.id, newTag);
		if (newTag.parentId) {
			this.collapsedTagIds.delete(newTag.parentId);
		}
		this.buildTagTree();
		this.persist();
		return newTag;
	}

	updateTag(tagId: string, updates: Partial<Omit<Tag, 'id' | 'createdAt' | 'usageCount'>>): Tag | null {
		const tag = this.tags.get(tagId);
		if (!tag) return null;

		const updatedTag: Tag = {
			name: tag.name,
			parentId: tag.parentId,
			color: tag.color,
			icon: tag.icon,
			description: tag.description,
			usageCount: tag.usageCount,
			createdAt: tag.createdAt,
			...updates,
			id: tagId,
			updatedAt: Date.now()
		};

		this.tags.set(tagId, updatedTag);
		this.buildTagTree();
		this.persist();
		return updatedTag;
	}

	deleteTag(tagId: string): boolean {
		if (!this.tags.has(tagId)) return false;

		this.tags.delete(tagId);
		this.collapsedTagIds.delete(tagId);

		this.tags.forEach(tag => {
			if (tag.parentId === tagId) {
				tag.parentId = undefined;
			}
		});

		this.filterConfig.selectedTags = this.filterConfig.selectedTags.filter(id => id !== tagId);
		this.buildTagTree();
		this.persist();
		return true;
	}

	moveTag(tagId: string, newParentId: string | undefined): boolean {
		const tag = this.tags.get(tagId);
		if (!tag) return false;

		if (newParentId === tagId) return false;

		if (newParentId && !this.tags.has(newParentId)) return false;

		if (this.wouldCreateCycle(tagId, newParentId)) return false;

		tag.parentId = newParentId;
		tag.updatedAt = Date.now();
		this.buildTagTree();
		this.persist();
		return true;
	}

	private wouldCreateCycle(tagId: string, newParentId: string | undefined): boolean {
		if (!newParentId) return false;

		let currentId: string | undefined = newParentId;
		const visited = new Set<string>();

		while (currentId) {
			if (currentId === tagId) return true;
			if (visited.has(currentId)) return true;
			
			visited.add(currentId);
			const parentTag = this.tags.get(currentId);
			currentId = parentTag?.parentId || undefined;
		}

		return false;
	}

	buildTagTree(): TagTreeNode[] {
		const treeNodes: Map<string, TagTreeNode> = new Map();
		const rootNodes: TagTreeNode[] = [];

		this.tags.forEach(tag => {
			treeNodes.set(tag.id, {
				tag,
				children: [],
				expanded: !this.collapsedTagIds.has(tag.id),
				checked: this.filterConfig.selectedTags.includes(tag.id),
				visible: true
			});
		});

		this.tags.forEach(tag => {
			const node = treeNodes.get(tag.id);
			if (!node) return;

			if (tag.parentId && this.tags.has(tag.parentId)) {
				const parentNode = treeNodes.get(tag.parentId);
				if (parentNode) {
					parentNode.children.push(node);
				} else {
					rootNodes.push(node);
				}
			} else {
				rootNodes.push(node);
			}
		});

		this.sortTreeNodes(rootNodes);
		this.tagTree = rootNodes;
		return rootNodes;
	}

	private sortTreeNodes(nodes: TagTreeNode[]): void {
		nodes.sort((a, b) => a.tag.name.localeCompare(b.tag.name));
		nodes.forEach(node => this.sortTreeNodes(node.children));
	}

	getTagTree(): TagTreeNode[] {
		return this.tagTree;
	}

	setTagChecked(tagId: string, checked: boolean): void {
		if (checked) {
			if (!this.filterConfig.selectedTags.includes(tagId)) {
				this.filterConfig.selectedTags.push(tagId);
			}
		} else {
			this.filterConfig.selectedTags = this.filterConfig.selectedTags.filter(id => id !== tagId);
		}

		this.updateTreeCheckedState(this.tagTree, tagId, checked);
	}

	private updateTreeCheckedState(nodes: TagTreeNode[], tagId: string, checked: boolean): void {
		nodes.forEach(node => {
			if (node.tag.id === tagId) {
				node.checked = checked;
			}
			this.updateTreeCheckedState(node.children, tagId, checked);
		});
	}

	setTagExpanded(tagId: string, expanded: boolean): void {
		if (expanded) {
			this.collapsedTagIds.delete(tagId);
		} else {
			this.collapsedTagIds.add(tagId);
		}
		this.updateTreeExpandedState(this.tagTree, tagId, expanded);
	}

	isTagExpanded(tagId: string): boolean {
		return !this.collapsedTagIds.has(tagId);
	}

	private updateTreeExpandedState(nodes: TagTreeNode[], tagId: string, expanded: boolean): void {
		nodes.forEach(node => {
			if (node.tag.id === tagId) {
				node.expanded = expanded;
			}
			this.updateTreeExpandedState(node.children, tagId, expanded);
		});
	}

	getFilterConfig(): TagFilterConfig {
		return { ...this.filterConfig };
	}

	setFilterConfig(config: Partial<TagFilterConfig>): void {
		this.filterConfig = { ...this.filterConfig, ...config };
		this.tagTree.forEach(node => {
			node.checked = this.filterConfig.selectedTags.includes(node.tag.id);
			this.updateChildrenCheckedState(node);
		});
	}

	private updateChildrenCheckedState(node: TagTreeNode): void {
		node.children.forEach(child => {
			child.checked = this.filterConfig.selectedTags.includes(child.tag.id);
			this.updateChildrenCheckedState(child);
		});
	}

	clearFilters(): void {
		this.filterConfig = {
			selectedTags: [],
			filterMode: 'OR',
			includeUntagged: false
		};
		this.tagTree.forEach(node => {
			node.checked = false;
			this.updateChildrenCheckedState(node);
		});
	}

	filterCards(cards: PasswordCard[]): PasswordCard[] {
		if (this.filterConfig.selectedTags.length === 0 && !this.filterConfig.includeUntagged) {
			return cards;
		}

		return cards.filter(card => {
			const cardTags = card.tags || [];
			const hasSelectedTag = this.filterConfig.selectedTags.some(tagId => {
				const tag = this.tags.get(tagId);
				return tag && cardTags.includes(tag.name);
			});

			const hasNoTags = cardTags.length === 0;

			if (this.filterConfig.filterMode === 'OR') {
				if (this.filterConfig.includeUntagged && hasNoTags) return true;
				return hasSelectedTag;
			} else {
				if (this.filterConfig.includeUntagged && hasNoTags) {
					return this.filterConfig.selectedTags.length === 0;
				}
				return this.filterConfig.selectedTags.length > 0 && 
					this.filterConfig.selectedTags.every(tagId => {
						const tag = this.tags.get(tagId);
						return tag && cardTags.includes(tag.name);
					});
			}
		});
	}

	updateTagUsage(cards: PasswordCard[]): void {
		const tagUsage = new Map<string, number>();

		cards.forEach(card => {
			const cardTags = card.tags || [];
			cardTags.forEach(tagName => {
				const tag = this.getTagByName(tagName);
				if (tag) {
					tagUsage.set(tag.id, (tagUsage.get(tag.id) || 0) + 1);
				}
			});
		});

		this.tags.forEach(tag => {
			tag.usageCount = tagUsage.get(tag.id) || 0;
		});
	}

	getTagStatistics(): TagStatistics[] {
		const stats: TagStatistics[] = [];
		this.tags.forEach((tag, tagId) => {
			stats.push({
				tagId,
				usageCount: tag.usageCount,
				lastUsed: tag.updatedAt,
				relatedTags: []
			});
		});

		return stats.sort((a, b) => b.usageCount - a.usageCount);
	}

	searchTags(query: string): Tag[] {
		const lowerQuery = query.toLowerCase();
		return Array.from(this.tags.values()).filter(tag =>
			tag.name.toLowerCase().includes(lowerQuery) ||
			tag.description?.toLowerCase().includes(lowerQuery)
		);
	}

	exportTags(): string {
		const exportData = {
			version: '1.0',
			exportDate: new Date().toISOString(),
			tags: Array.from(this.tags.values()),
			filterConfig: this.filterConfig
		};
		return JSON.stringify(exportData, null, 2);
	}

	importTags(jsonData: string): boolean {
		try {
			const parsed: unknown = JSON.parse(jsonData);
			if (typeof parsed !== 'object' || parsed === null) return false;
			const data = parsed as { tags?: unknown; filterConfig?: Partial<TagFilterConfig> };
			if (!Array.isArray(data.tags)) {
				return false;
			}

			this.tags.clear();
			for (const tagData of data.tags) {
				if (
					typeof tagData !== 'object' || tagData === null ||
					typeof (tagData as { id?: unknown }).id !== 'string' ||
					typeof (tagData as { name?: unknown }).name !== 'string'
				) return false;
				const tag = tagData as Tag;
				this.tags.set(tag.id, { ...tag });
			}

			if (data.filterConfig) {
				this.filterConfig = { ...this.filterConfig, ...data.filterConfig };
			}

			this.buildTagTree();
			this.persist();
			return true;
		} catch (error) {
			console.error('Failed to import tags:', error);
			return false;
		}
	}

	getTagColor(tagName: string): string {
		const tag = this.getTagByName(tagName);
		return tag?.color || this.getDefaultColor(tagName);
	}

	private getDefaultColor(tagName: string): string {
		const colors = ['#1976D2', '#388E3C', '#D32F2F', '#7B1FA2', '#F57C00', '#0097A7', '#C2185B'];
		const hash = tagName.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
		const index = hash % colors.length;
		return colors[index] || '#1976D2';
	}

	getTagIcon(tagName: string): string {
		const tag = this.getTagByName(tagName);
		return tag?.icon || '🏷️';
	}

	getAllTagNames(): string[] {
		return Array.from(this.tags.values()).map(tag => tag.name).sort();
	}

	suggestTags(prefix: string): string[] {
		const lowerPrefix = prefix.toLowerCase();
		return Array.from(this.tags.values())
			.filter(tag => tag.name.toLowerCase().startsWith(lowerPrefix))
			.map(tag => tag.name)
			.sort();
	}

	cleanupUnusedTags(cards: PasswordCard[]): string[] {
		const usedTagNames = new Set<string>();
		cards.forEach(card => {
			(card.tags || []).forEach(tagName => usedTagNames.add(tagName));
		});

		const deletedTagIds: string[] = [];
		this.tags.forEach((tag, tagId) => {
			if (!usedTagNames.has(tag.name) && tag.usageCount === 0) {
				this.tags.delete(tagId);
				deletedTagIds.push(tagId);
			}
		});

		if (deletedTagIds.length > 0) {
			this.buildTagTree();
			this.persist();
		}

		return deletedTagIds;
	}

	mergeTags(sourceTagId: string, targetTagId: string): boolean {
		const sourceTag = this.tags.get(sourceTagId);
		const targetTag = this.tags.get(targetTagId);

		if (!sourceTag || !targetTag) return false;
		if (sourceTagId === targetTagId) return false;

		targetTag.usageCount += sourceTag.usageCount;
		this.tags.delete(sourceTagId);

		this.filterConfig.selectedTags = this.filterConfig.selectedTags.filter(id => id !== sourceTagId);
		this.buildTagTree();
		this.persist();
		return true;
	}

	cloneTag(tagId: string, newName?: string): Tag | null {
		const originalTag = this.tags.get(tagId);
		if (!originalTag) return null;

		const clonedTag: Tag = {
			...originalTag,
			id: this.generateTagId(),
			name: newName || `${originalTag.name} (副本)`,
			usageCount: 0,
			createdAt: Date.now(),
			updatedAt: Date.now()
		};

		this.tags.set(clonedTag.id, clonedTag);
		this.buildTagTree();
		this.persist();
		return clonedTag;
	}

	getTagPath(tagId: string): string[] {
		const path: string[] = [];
		let currentTag = this.tags.get(tagId);

		while (currentTag) {
			path.unshift(currentTag.name);
			if (currentTag.parentId) {
				currentTag = this.tags.get(currentTag.parentId);
			} else {
				currentTag = undefined;
			}
		}

		return path;
	}

	getTagChildren(tagId: string): Tag[] {
		const children: Tag[] = [];
		
		this.tags.forEach(tag => {
			if (tag.parentId === tagId) {
				children.push(tag);
			}
		});

		return children.sort((a, b) => a.name.localeCompare(b.name));
	}

	getTagSiblings(tagId: string): Tag[] {
		const tag = this.tags.get(tagId);
		if (!tag || !tag.parentId) return [];

		return this.getTagChildren(tag.parentId).filter(sibling => sibling.id !== tagId);
	}

	getTagLevel(tagId: string): number {
		let level = 0;
		let currentTag = this.tags.get(tagId);

		while (currentTag?.parentId) {
			level++;
			currentTag = this.tags.get(currentTag.parentId);
		}

		return level;
	}

	validateTagHierarchy(): { valid: boolean; errors: string[] } {
		const errors: string[] = [];
		const visited = new Set<string>();

		this.tags.forEach((tag, tagId) => {
			if (visited.has(tagId)) return;
			visited.add(tagId);

			if (tag.parentId) {
				if (!this.tags.has(tag.parentId)) {
					errors.push(`Tag "${tag.name}" has invalid parent ID: ${tag.parentId}`);
				} else if (this.wouldCreateCycle(tagId, tag.parentId)) {
					errors.push(`Tag "${tag.name}" creates a circular dependency`);
				}
			}
		});

		return {
			valid: errors.length === 0,
			errors
		};
	}

	getAllParentTags(tagId: string): Tag[] {
		const parents: Tag[] = [];
		let currentTag = this.tags.get(tagId);

		while (currentTag?.parentId) {
			const parentTag = this.tags.get(currentTag.parentId);
			if (parentTag) {
				parents.unshift(parentTag);
				currentTag = parentTag;
			} else {
				break;
			}
		}

		return parents;
	}

	getAllDescendantTags(tagId: string): Tag[] {
		const descendants: Tag[] = [];
		const children = this.getTagChildren(tagId);

		children.forEach(child => {
			descendants.push(child);
			descendants.push(...this.getAllDescendantTags(child.id));
		});

		return descendants;
	}

	flattenTagTree(): Tag[] {
		const flatTags: Tag[] = [];

		const flatten = (nodes: TagTreeNode[]) => {
			nodes.forEach(node => {
				flatTags.push(node.tag);
				if (node.children.length > 0) {
					flatten(node.children);
				}
			});
		};

		flatten(this.tagTree);
		return flatTags;
	}

	getTagsByColor(color: string): Tag[] {
		return Array.from(this.tags.values()).filter(tag => tag.color === color);
	}

	getTagsByIcon(icon: string): Tag[] {
		return Array.from(this.tags.values()).filter(tag => tag.icon === icon);
	}

	updateFilterMode(mode: 'OR' | 'AND'): void {
		this.filterConfig.filterMode = mode;
	}

	getSelectedTagNames(): string[] {
		return this.filterConfig.selectedTags
			.map(tagId => this.tags.get(tagId)?.name)
			.filter(Boolean) as string[];
	}
}
