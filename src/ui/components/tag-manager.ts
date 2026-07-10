import { TagManager as TagManagerUtil } from '../../utils/tag-manager';
import { Tag, TagTreeNode, PasswordCard, TagEditData, TagFilterConfig } from '../../types';
import { t } from '../../utils/i18n';

export class TagManagerComponent {
	private containerEl: HTMLElement;
	private tagManager: TagManagerUtil;
	private onFilterChange?: (filteredCards: PasswordCard[]) => void;
	private draggedElement: HTMLElement | null = null;
	private dragSourceTagId: string | null = null;

	constructor(
		containerEl: HTMLElement,
		tagManager: TagManagerUtil,
		options: {
			onFilterChange?: (filteredCards: PasswordCard[]) => void;
		} = {}
	) {
		this.containerEl = containerEl;
		this.tagManager = tagManager;
		this.onFilterChange = options.onFilterChange;
		this.render();
		this.setupDragAndDrop();
	}

	render(): void {
		this.containerEl.empty();
		this.containerEl.addClass('tag-manager-container');

		const header = this.containerEl.createDiv('tag-manager-header');
		header.createEl('h3', { text: t('tags.title') });

		const toolbar = header.createDiv('tag-manager-toolbar');
		
		const addButton = toolbar.createEl('button', {
			text: t('tags.createTag'),
			cls: 'tag-add-button'
		});
		addButton.addEventListener('click', () => this.showAddTagDialog());

		const filterModeToggle = toolbar.createEl('button', {
			text: `${t('tags.filterMode')}: ${this.tagManager.getFilterConfig().filterMode}`,
			cls: 'filter-mode-toggle'
		});
		filterModeToggle.addEventListener('click', () => this.toggleFilterMode(filterModeToggle));

		const clearButton = toolbar.createEl('button', {
			text: t('common.filter'),
			cls: 'tag-clear-button'
		});
		clearButton.addEventListener('click', () => this.clearFilters());

		const untaggedToggle = toolbar.createEl('label', {
			cls: 'untagged-toggle'
		});
		const checkbox = untaggedToggle.createEl('input', { type: 'checkbox' });
		checkbox.checked = this.tagManager.getFilterConfig().includeUntagged;
		checkbox.addEventListener('change', (e) => {
			const target = e.target as HTMLInputElement;
			this.tagManager.setFilterConfig({ includeUntagged: target.checked });
			this.notifyFilterChange();
		});
		untaggedToggle.append(` ${t('tags.includeNoTag')}`);

		const searchContainer = header.createDiv('tag-search-container');
		const searchInput = searchContainer.createEl('input', {
			type: 'text',
			placeholder: t('common.search'),
			cls: 'tag-search-input'
		});
		searchInput.addEventListener('input', (e) => {
			const target = e.target as HTMLInputElement;
			this.searchTags(target.value);
		});

		const treeContainer = this.containerEl.createDiv('tag-tree-container');
		this.renderTagTree(treeContainer);
	}

	private renderTagTree(container: HTMLElement): void {
		container.empty();
		const tagTree = this.tagManager.getTagTree();

		if (tagTree.length === 0) {
			const emptyState = container.createDiv('tag-tree-empty');
			emptyState.innerHTML = `<p>${t('tags.noTags')}</p>`;
			return;
		}

		const treeRoot = container.createDiv('tag-tree-root');
		tagTree.forEach(node => {
			treeRoot.appendChild(this.renderTagNode(node, 0));
		});
	}

	private renderTagNode(node: TagTreeNode, level: number): HTMLElement {
		const nodeEl = document.createElement('div');
		nodeEl.addClass('tag-tree-node');
		nodeEl.dataset.tagId = node.tag.id;
		nodeEl.dataset.level = level.toString();

		if (!node.visible) {
			nodeEl.addClass('hidden');
		}

		const contentEl = nodeEl.createDiv('tag-node-content');
		contentEl.style.paddingLeft = `${level * 16 + 8}px`;

		const expandButton = contentEl.createEl('button', {
			cls: 'tag-expand-button'
		});
		
		if (node.children.length > 0) {
			expandButton.innerHTML = node.expanded ? '▼' : '▶';
			expandButton.addEventListener('click', (e) => {
				e.stopPropagation();
				this.toggleNodeExpansion(node);
			});
		} else {
			expandButton.addClass('empty');
		}

		const checkbox = contentEl.createEl('input', {
			type: 'checkbox',
			cls: 'tag-checkbox'
		});
		checkbox.checked = node.checked;
		checkbox.addEventListener('change', (e) => {
			const target = e.target as HTMLInputElement;
			this.handleTagCheck(node, target.checked);
		});

		const tagLabel = contentEl.createDiv('tag-label');
		tagLabel.draggable = true;
		
		const iconSpan = tagLabel.createEl('span', {
			text: node.tag.icon || '🏷️',
			cls: 'tag-icon'
		});

		const nameSpan = tagLabel.createEl('span', {
			text: node.tag.name,
			cls: 'tag-name'
		});

		const countSpan = tagLabel.createEl('span', {
			text: `(${node.tag.usageCount})`,
			cls: 'tag-count'
		});

		if (node.tag.color) {
			tagLabel.style.borderColor = node.tag.color;
		}

		tagLabel.addEventListener('click', (e) => {
			e.stopPropagation();
			checkbox.checked = !checkbox.checked;
			this.handleTagCheck(node, checkbox.checked);
		});

		tagLabel.addEventListener('contextmenu', (e) => {
			e.preventDefault();
			this.showTagContextMenu(node, e);
		});

		this.setupDragEvents(tagLabel, node);

		const childrenContainer = nodeEl.createDiv('tag-children-container');
		if (node.expanded && node.children.length > 0) {
			node.children.forEach(child => {
				childrenContainer.appendChild(this.renderTagNode(child, level + 1));
			});
		}

		return nodeEl;
	}

	private setupDragEvents(element: HTMLElement, node: TagTreeNode): void {
		element.addEventListener('dragstart', (e) => {
			this.draggedElement = element;
			this.dragSourceTagId = node.tag.id;
			element.addClass('dragging');
			if (e.dataTransfer) {
				e.dataTransfer.effectAllowed = 'move';
			}
		});

		element.addEventListener('dragend', () => {
			element.removeClass('dragging');
			this.draggedElement = null;
			this.dragSourceTagId = null;
		});

		element.addEventListener('dragover', (e) => {
			e.preventDefault();
			if (e.dataTransfer) {
				e.dataTransfer.dropEffect = 'move';
			}
			if (this.draggedElement && this.draggedElement !== element) {
				element.addClass('drag-over');
			}
		});

		element.addEventListener('dragleave', () => {
			element.removeClass('drag-over');
		});

		element.addEventListener('drop', (e) => {
			e.preventDefault();
			element.removeClass('drag-over');
			
			if (this.dragSourceTagId && this.dragSourceTagId !== node.tag.id && e.dataTransfer) {
				this.handleTagDrop(this.dragSourceTagId, node.tag.id);
			}
		});
	}

	private handleTagDrop(sourceTagId: string, targetTagId: string): void {
		const success = this.tagManager.moveTag(sourceTagId, targetTagId);
		if (success) {
			this.refresh();
		} else {
			console.warn('Failed to move tag');
		}
	}

	private toggleNodeExpansion(node: TagTreeNode): void {
		node.expanded = !node.expanded;
		this.tagManager.setTagExpanded(node.tag.id, node.expanded);
		this.refresh();
	}

	private handleTagCheck(node: TagTreeNode, checked: boolean): void {
		this.tagManager.setTagChecked(node.tag.id, checked);
		this.notifyFilterChange();
	}

	private toggleFilterMode(button: HTMLElement): void {
		const currentMode = this.tagManager.getFilterConfig().filterMode;
		const newMode = currentMode === 'OR' ? 'AND' : 'OR';
		this.tagManager.setFilterConfig({ filterMode: newMode });
		button.textContent = `${t('tags.filterMode')}: ${newMode}`;
		this.notifyFilterChange();
	}

	private clearFilters(): void {
		this.tagManager.clearFilters();
		this.refresh();
		this.notifyFilterChange();
	}

	private searchTags(query: string): void {
		const treeContainer = this.containerEl.querySelector('.tag-tree-container') as HTMLElement;
		if (!treeContainer) return;

		if (!query.trim()) {
			this.renderTagTree(treeContainer);
			return;
		}

		const matchingTags = this.tagManager.searchTags(query);
		const matchingTagIds = new Set(matchingTags.map(tag => tag.id));

		const treeRoot = treeContainer.querySelector('.tag-tree-root');
		if (!treeRoot) return;

		const allNodes = treeRoot.querySelectorAll('.tag-tree-node');
		allNodes.forEach(node => {
			const htmlNode = node as HTMLElement;
			const tagId = htmlNode.dataset.tagId;
			if (tagId && matchingTagIds.has(tagId)) {
				htmlNode.classList.remove('hidden');
			} else {
				htmlNode.classList.add('hidden');
			}
		});
	}

	private showAddTagDialog(parentTagId?: string): void {
		const dialog = this.createTagEditDialog();
		this.showDialog(dialog, (data) => {
			const newTag = this.tagManager.createTag({
				name: data.name,
				color: data.color,
				icon: data.icon,
				description: data.description,
				parentId: parentTagId
			});
			this.refresh();
			return newTag;
		});
	}

	private showEditTagDialog(tagId: string): void {
		const tag = this.tagManager.getTagById(tagId);
		if (!tag) return;

		const dialog = this.createTagEditDialog(tag);
		this.showDialog(dialog, (data) => {
			const updated = this.tagManager.updateTag(tagId, data);
			this.refresh();
			return updated;
		});
	}

	private createTagEditDialog(existingTag?: Tag): HTMLElement {
		const dialog = document.createElement('div');
		dialog.addClass('tag-edit-dialog');

		dialog.innerHTML = `
			<div class="dialog-content">
				<h3>${existingTag ? t('tags.editTag') : t('tags.createTag')}</h3>
				<form>
					<div class="form-group">
						<label>${t('tags.tagName')}</label>
						<input type="text" name="name" value="${existingTag?.name || ''}" required>
					</div>
					<div class="form-group">
						<label>${t('tags.tagName')}</label>
						<input type="text" name="icon" value="${existingTag?.icon || '🏷️'}" placeholder="🏷️">
					</div>
					<div class="form-group">
						<label>${t('tags.tagName')}</label>
						<input type="color" name="color" value="${existingTag?.color || '#1976D2'}">
					</div>
					<div class="form-group">
						<label>${t('tags.tagName')}</label>
						<textarea name="description" rows="3">${existingTag?.description || ''}</textarea>
					</div>
					<div class="form-actions">
						<button type="submit" class="save-button">${t('common.confirm')}</button>
						<button type="button" class="cancel-button">${t('common.cancel')}</button>
					</div>
				</form>
			</div>
		`;

		return dialog;
	}

	private showDialog(dialog: HTMLElement, onSave: (data: TagEditData) => Tag | null): void {
		const overlay = document.createElement('div');
		overlay.addClass('dialog-overlay');
		overlay.appendChild(dialog);

		document.body.appendChild(overlay);

		const form = dialog.querySelector('form') as HTMLFormElement;
		const cancelBtn = dialog.querySelector('.cancel-button');

		const closeDialog = () => {
			if (document.body.contains(overlay)) {
				document.body.removeChild(overlay);
			}
		};

		cancelBtn?.addEventListener('click', closeDialog);

		form?.addEventListener('submit', (e) => {
			e.preventDefault();
			const formData = new FormData(form);
			const data: TagEditData = {
				name: formData.get('name') as string,
				icon: formData.get('icon') as string,
				color: formData.get('color') as string,
				description: formData.get('description') as string
			};

			if (data.name.trim()) {
				onSave(data);
				closeDialog();
			}
		});
	}

	private showTagContextMenu(node: TagTreeNode, event: MouseEvent): void {
		const menu = document.createElement('div');
		menu.addClass('tag-context-menu');
		menu.style.position = 'absolute';
		menu.style.left = `${event.pageX}px`;
		menu.style.top = `${event.pageY}px`;

		const menuItems = [
			{ label: t('tags.editTag'), action: () => this.showEditTagDialog(node.tag.id) },
			{ label: t('tags.createTag'), action: () => this.showAddTagDialog(node.tag.id) },
			{ label: t('tags.cloneTag'), action: () => this.cloneTag(node.tag.id) },
			{ label: t('tags.deleteTag'), action: () => this.deleteTag(node.tag.id), danger: true }
		];

		menuItems.forEach(item => {
			const menuItem = menu.createEl('button', {
				text: item.label,
				cls: item.danger ? 'danger' : ''
			});
			menuItem.addEventListener('click', () => {
				item.action();
				this.closeContextMenu();
			});
		});

		document.body.appendChild(menu);

		const closeMenu = () => {
			if (document.body.contains(menu)) {
				document.body.removeChild(menu);
			}
			document.removeEventListener('click', closeMenu);
		};

		setTimeout(() => {
			document.addEventListener('click', closeMenu);
		}, 0);
	}

	private closeContextMenu(): void {
		const existingMenu = document.querySelector('.tag-context-menu');
		if (existingMenu && document.body.contains(existingMenu)) {
			document.body.removeChild(existingMenu);
		}
	}

	private cloneTag(tagId: string): void {
		const cloned = this.tagManager.cloneTag(tagId);
		if (cloned) {
			this.refresh();
		}
	}

	private deleteTag(tagId: string): void {
		const tag = this.tagManager.getTagById(tagId);
		if (!tag) return;

		const confirmMessage = `确定要删除标签 "${tag.name}" 吗？`;
		if (confirm(confirmMessage)) {
			const success = this.tagManager.deleteTag(tagId);
			if (success) {
				this.refresh();
				this.notifyFilterChange();
			}
		}
	}

	private notifyFilterChange(): void {
		if (this.onFilterChange) {
			const allCards = this.getAllCards();
			const filteredCards = this.tagManager.filterCards(allCards);
			this.onFilterChange(filteredCards);
		}
	}

	private getAllCards(): PasswordCard[] {
		const event = new CustomEvent('request-all-cards');
		window.dispatchEvent(event);
		
		let cards: PasswordCard[] = [];
		const handleResponse = (e: any) => {
			cards = e.detail.cards;
		};
		
		window.addEventListener('provide-all-cards', handleResponse);
		
		setTimeout(() => {
			window.removeEventListener('provide-all-cards', handleResponse);
		}, 100);
		
		return cards;
	}

	private refresh(): void {
		const treeContainer = this.containerEl.querySelector('.tag-tree-container') as HTMLElement;
		if (treeContainer) {
			this.renderTagTree(treeContainer);
		}
	}

	private setupDragAndDrop(): void {
		this.containerEl.addEventListener('dragover', (e) => {
			e.preventDefault();
		});

		this.containerEl.addEventListener('drop', (e) => {
			e.preventDefault();
			const target = e.target as HTMLElement;
			if (this.dragSourceTagId && !target?.closest('.tag-tree-node')) {
				this.handleTagDrop(this.dragSourceTagId, '');
			}
		});
	}

	updateCards(cards: PasswordCard[]): void {
		this.tagManager.updateTagUsage(cards);
		this.refresh();
	}

	exportTags(): void {
		const tagsJson = this.tagManager.exportTags();
		this.downloadJson(tagsJson, 'tags-export.json');
	}

	importTags(): void {
		const input = document.createElement('input');
		input.type = 'file';
		input.accept = '.json';
		
		input.addEventListener('change', (e) => {
			const file = (e.target as HTMLInputElement).files?.[0];
			if (!file) return;

			const reader = new FileReader();
			reader.onload = (event) => {
				const content = event.target?.result as string;
				if (this.tagManager.importTags(content)) {
					this.refresh();
					console.log('Tags imported successfully');
				} else {
					console.error('Failed to import tags');
				}
			};
			reader.readAsText(file);
		});

		input.click();
	}

	private downloadJson(content: string, filename: string): void {
		const blob = new Blob([content], { type: 'application/json' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = filename;
		a.click();
		URL.revokeObjectURL(url);
	}

	destroy(): void {
		this.containerEl.empty();
		this.onFilterChange = undefined;
	}

	getSelectedTagIds(): string[] {
		return this.tagManager.getFilterConfig().selectedTags;
	}

	getSelectedTagNames(): string[] {
		return this.tagManager.getSelectedTagNames();
	}

	setFilterConfig(config: Partial<TagFilterConfig>): void {
		this.tagManager.setFilterConfig(config);
		this.refresh();
		this.notifyFilterChange();
	}
}