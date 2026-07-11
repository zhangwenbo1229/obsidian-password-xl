import { TagManager as TagManagerUtil } from '../../utils/tag-manager';
import { Tag, TagTreeNode, PasswordCard, TagEditData, TagFilterConfig } from '../../types';
import { localized, t } from '../../utils/i18n';
import { setupPointerDrag } from '../../utils/pointer-drag';

export class TagManagerComponent {
	private containerEl: HTMLElement;
	private tagManager: TagManagerUtil;
	private onFilterChange?: (filteredCards: PasswordCard[]) => void;
	private getCards?: () => PasswordCard[];
	private draggedElement: HTMLElement | null = null;
	private dragSourceTagId: string | null = null;
	private pointerDragCleanup: (() => void) | null = null;

	constructor(
		containerEl: HTMLElement,
		tagManager: TagManagerUtil,
		options: {
			onFilterChange?: (filteredCards: PasswordCard[]) => void;
			getCards?: () => PasswordCard[];
		} = {}
	) {
		this.containerEl = containerEl;
		this.tagManager = tagManager;
		this.onFilterChange = options.onFilterChange;
		this.getCards = options.getCards;
		this.render();
		this.setupDragAndDrop();
	}

	render(): void {
		this.pointerDragCleanup?.();
		this.pointerDragCleanup = null;
		this.containerEl.empty();
		this.containerEl.addClass('tag-manager-container');

		const header = this.containerEl.createDiv('tag-manager-header');
		header.createEl('h3', { text: '标签' });

		const treeContainer = this.containerEl.createDiv('tag-tree-container');
		this.renderTagTree(treeContainer);
		this.pointerDragCleanup = setupPointerDrag({
			container: treeContainer,
			itemSelector: '.tag-tree-node[data-tag-id]',
			handleSelector: '.tag-touch-drag-handle',
			getDropPosition: () => 'on',
			onDrop: ({ source, target }) => {
				const sourceTagId = source.dataset.tagId;
				if (sourceTagId) this.handleTagDrop(sourceTagId, target?.dataset.tagId ?? '');
			},
		});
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
		const nodeEl = createDiv();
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
			expandButton.innerHTML = node.expanded
				? '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="6 9 12 15 18 9"></polyline></svg>'
				: '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="9 18 15 12 9 6"></polyline></svg>';
			expandButton.setAttribute('aria-label', node.expanded ? '折叠标签' : '展开标签');
			expandButton.addEventListener('click', (e) => {
				e.stopPropagation();
				this.toggleNodeExpansion(node);
			});
		} else {
			expandButton.addClass('empty');
			expandButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="9 18 15 12 9 6"></polyline></svg>';
			expandButton.setAttribute('aria-label', '无子标签');
			expandButton.disabled = true;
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

		tagLabel.createSpan({
			text: node.tag.name,
			cls: 'tag-name'
		});

		tagLabel.createSpan({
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

		contentEl.createSpan({
			cls: 'touch-drag-handle tag-touch-drag-handle',
			text: '⋮⋮',
			attr: { 'aria-label': `长按拖拽标签 ${node.tag.name}` },
		});
		const mobileMenuButton = contentEl.createEl('button', {
			cls: 'tag-mobile-menu-button',
			text: '…',
			attr: { 'aria-label': `${node.tag.name} 标签操作` },
		});
		mobileMenuButton.addEventListener('click', (event) => {
			event.preventDefault();
			event.stopPropagation();
			const rect = mobileMenuButton.getBoundingClientRect();
			this.showTagContextMenuAt(node, rect.right, rect.bottom);
		});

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
		const expanded = !this.tagManager.isTagExpanded(node.tag.id);
		this.tagManager.setTagExpanded(node.tag.id, expanded);
		this.refresh();
	}

	private handleTagCheck(node: TagTreeNode, checked: boolean): void {
		this.tagManager.setTagChecked(node.tag.id, checked);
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
		const dialog = this.createTagEditDialog(undefined, parentTagId ? '添加子标签' : undefined);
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

	private createTagEditDialog(existingTag?: Tag, title?: string): HTMLElement {
		const dialog = createDiv();
		dialog.addClass('tag-edit-dialog');

		const content = dialog.createDiv('dialog-content');
		content.createEl('h3', { text: title ?? (existingTag ? t('tags.editTag') : t('tags.createTag')) });
		const form = content.createEl('form');
		const row = form.createDiv('tag-basic-fields-row');

		const nameGroup = row.createDiv('form-group tag-name-group');
		nameGroup.createEl('label', { text: t('tags.tagName') });
		const nameInput = nameGroup.createEl('input', { type: 'text' });
		nameInput.name = 'name';
		nameInput.required = true;
		nameInput.value = existingTag?.name ?? '';

		const colorGroup = row.createDiv('form-group tag-color-group');
		colorGroup.createEl('label', { text: '标签颜色' });
		const colorInput = colorGroup.createEl('input', { type: 'color' });
		colorInput.name = 'color';
		colorInput.value = existingTag?.color ?? '#1976D2';

		const iconInput = form.createEl('input', { type: 'hidden' });
		iconInput.name = 'icon';
		iconInput.value = existingTag?.icon ?? '';
		const descriptionInput = form.createEl('input', { type: 'hidden' });
		descriptionInput.name = 'description';
		descriptionInput.value = existingTag?.description ?? '';

		const actions = form.createDiv('form-actions');
		const saveButton = actions.createEl('button', {
			text: t('common.confirm'),
			cls: 'save-button',
		});
		saveButton.type = 'submit';
		const cancelButton = actions.createEl('button', {
			text: t('common.cancel'),
			cls: 'cancel-button',
		});
		cancelButton.type = 'button';

		return dialog;
	}

	private showDialog(dialog: HTMLElement, onSave: (data: TagEditData) => Tag | null): void {
		const previousFocus = document.activeElement as HTMLElement | null;
		const overlay = createDiv();
		overlay.addClass('dialog-overlay');
		dialog.setAttribute('role', 'dialog');
		dialog.setAttribute('aria-modal', 'true');
		overlay.appendChild(dialog);

		document.body.appendChild(overlay);

		const form = dialog.querySelector('form') as HTMLFormElement;
		const cancelBtn = dialog.querySelector('.cancel-button');

		const closeDialog = () => {
			if (document.body.contains(overlay)) {
				document.body.removeChild(overlay);
			}
			previousFocus?.focus();
		};

		cancelBtn?.addEventListener('click', closeDialog);
		overlay.addEventListener('keydown', (event) => {
			if (event.key === 'Escape') closeDialog();
		});
		dialog.querySelector<HTMLInputElement>('input')?.focus();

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
		this.showTagContextMenuAt(node, event.clientX, event.clientY);
	}

	private showTagContextMenuAt(node: TagTreeNode, clientX: number, clientY: number): void {
		this.closeContextMenu();
		const menu = createDiv();
		menu.addClass('tag-context-menu');
		menu.setAttribute('role', 'menu');
		menu.style.position = 'fixed';
		menu.style.visibility = 'hidden';

		const menuItems = [
			{ label: t('tags.editTag'), action: () => this.showEditTagDialog(node.tag.id) },
			{ label: localized('添加子标签', 'Add child tag'), action: () => this.showAddTagDialog(node.tag.id) },
			{ label: t('tags.cloneTag'), action: () => this.cloneTag(node.tag.id) },
			{ label: t('tags.deleteTag'), action: () => this.deleteTag(node.tag.id), danger: true }
		];

		menuItems.forEach(item => {
			const menuItem = menu.createEl('button', {
				text: item.label,
				cls: item.danger ? 'danger' : ''
			});
			menuItem.setAttribute('role', 'menuitem');
			menuItem.addEventListener('click', () => {
				item.action();
				this.closeContextMenu();
			});
		});

		document.body.appendChild(menu);
		const menuRect = menu.getBoundingClientRect();
		menu.style.left = `${Math.max(8, Math.min(clientX, window.innerWidth - menuRect.width - 8))}px`;
		menu.style.top = `${Math.max(8, Math.min(clientY, window.innerHeight - menuRect.height - 8))}px`;
		menu.style.visibility = 'visible';

		const closeMenu = () => {
			if (document.body.contains(menu)) {
				document.body.removeChild(menu);
			}
			document.removeEventListener('click', closeMenu);
		};
		menu.addEventListener('keydown', (keyboardEvent) => {
			if (keyboardEvent.key === 'Escape') {
				keyboardEvent.preventDefault();
				closeMenu();
			}
		});
		menu.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();

		window.setTimeout(() => {
			document.addEventListener('click', closeMenu);
		}, 0);
	}

	private closeContextMenu(): void {
		document.querySelectorAll('.tag-context-menu').forEach((menu) => menu.remove());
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

		const dialog = createDiv();
		dialog.addClass('tag-edit-dialog', 'tag-delete-dialog');
		const content = dialog.createDiv('dialog-content');
		content.createEl('h3', { text: t('tags.deleteTag') });
		content.createEl('p', {
			text: `确定要删除标签“${tag.name}”吗？`,
			cls: 'dialog-message',
		});
		const actions = content.createDiv('form-actions');
		actions.createEl('button', {
			text: t('common.delete'),
			cls: 'save-button danger-button confirm-delete-button',
		});
		actions.createEl('button', {
			text: t('common.cancel'),
			cls: 'cancel-button',
		});

		this.showConfirmationDialog(dialog, () => {
			const success = this.tagManager.deleteTag(tagId);
			if (success) {
				this.refresh();
				this.notifyFilterChange();
			}
		});
	}

	private showConfirmationDialog(dialog: HTMLElement, onConfirm: () => void): void {
		const previousFocus = document.activeElement as HTMLElement | null;
		const overlay = createDiv();
		overlay.addClass('dialog-overlay');
		dialog.setAttribute('role', 'alertdialog');
		dialog.setAttribute('aria-modal', 'true');
		overlay.appendChild(dialog);
		document.body.appendChild(overlay);

		const closeDialog = () => {
			overlay.remove();
			previousFocus?.focus();
		};
		dialog.querySelector('.cancel-button')?.addEventListener('click', closeDialog);
		dialog.querySelector('.confirm-delete-button')?.addEventListener('click', () => {
			onConfirm();
			closeDialog();
		});
		overlay.addEventListener('click', (event) => {
			if (event.target === overlay) {
				closeDialog();
			}
		});
		overlay.addEventListener('keydown', (event) => {
			if (event.key === 'Escape') closeDialog();
		});
		dialog.querySelector<HTMLButtonElement>('button')?.focus();
	}

	private notifyFilterChange(): void {
		if (this.onFilterChange) {
			const allCards = this.getCards?.() ?? [];
			const filteredCards = this.tagManager.filterCards(allCards);
			this.onFilterChange(filteredCards);
		}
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
		const input = createEl('input');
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
		const a = createEl('a');
		a.href = url;
		a.download = filename;
		a.click();
		URL.revokeObjectURL(url);
	}

	destroy(): void {
		this.pointerDragCleanup?.();
		this.pointerDragCleanup = null;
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
