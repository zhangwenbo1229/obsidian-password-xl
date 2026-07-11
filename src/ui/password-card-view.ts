import { ItemView, normalizePath, Notice, WorkspaceLeaf } from 'obsidian';
import { PasswordCard } from '../types';
import { PasswordCardComponent, setFavoritesManager, setSecurityManager } from './components/password-card';
import { SearchBarComponent, SearchBarConfig } from './components/search-bar';
import { TagManagerComponent } from './components/tag-manager';
import { FavoritesComponent } from './components/favorites';
import { AddPasswordModal } from './components/add-password-modal';
import { DeletePasswordModal } from './components/delete-password-modal';
import { MovePasswordModal } from './components/move-password-modal';
import { TagManager } from '../utils/tag-manager';
import { FavoritesManager } from '../utils/favorites-manager';
import { SecurityManager } from '../utils/security-manager';
import { SearchResult, SearchStats } from '../utils/search-engine';
import { PerformanceOptimizer, MemoryLeakDetector } from '../utils/performance-optimizer';
import {
	deletePassword,
	loadPasswordCards,
	movePasswordCardAcrossFiles,
	reorderPasswordFile,
} from '../utils/password-storage';
import PasswordCardManager from '../main';
import { localized, t } from '../utils/i18n';
import { PointerDropPosition, setupPointerDrag } from '../utils/pointer-drag';

export const VIEW_TYPE = 'password-card-view';

export class PasswordCardView extends ItemView {
	plugin: PasswordCardManager;
	cards: PasswordCard[] = [];
	cardComponents: Map<string, PasswordCardComponent> = new Map();
	currentLayout: 'grid' | 'list' = 'grid';
	searchBarComponent: SearchBarComponent | null = null;
	tagManager: TagManager;
	tagManagerComponent: TagManagerComponent | null = null;
	favoritesManager: FavoritesManager;
	favoritesComponent: FavoritesComponent | null = null;
	securityManager: SecurityManager;
	filteredCards: PasswordCard[] = [];
	tagFilteredCards: PasswordCard[] = [];
	isSearchActive = false;
	private searchQuery = '';
	resizeHandler: (() => void) | null = null;
	private loadGeneration = 0;
	private refreshTimer: number | null = null;
	private sidebarsCollapsed = true;
	private showPasswordInitially: boolean;
	private rightSidebarWidth = 350;
	private listColumnWidths = [120, 108, 96, 96, 128, 88, 104];
	private activeResizeCleanup: (() => void) | null = null;
	private draggedCardId: string | null = null;
	private cardPointerDragCleanup: (() => void) | null = null;

	constructor(leaf: WorkspaceLeaf, plugin: PasswordCardManager) {
		super(leaf);
		this.plugin = plugin;
		this.rightSidebarWidth = this.loadStoredNumber('password-xl-sidebar-width', 350);
		this.listColumnWidths = this.loadStoredNumberArray(
			'password-xl-list-column-widths',
			this.listColumnWidths,
		);
		
		this.tagManager = plugin.tagManager;
		this.favoritesManager = plugin.favoritesManager;
		
		const securityConfig = {
			onPasswordVisibilityChange: (visible: boolean) => {
				this.handleSecurityVisibilityChange(visible);
			},
			onClipboardCopy: (field: string) => {
				this.handleClipboardCopy(field);
			},
			onAutoLock: () => {
				this.handleAutoLock();
			}
		};
		
		this.currentLayout = plugin.settings.cardLayoutPreference;
		this.showPasswordInitially = plugin.settings.showPasswordPreview ||
			plugin.settings.passwordVisibilityDefault === 'visible';
		this.securityManager = new SecurityManager(
			{
				autoHidePassword: plugin.settings.autoHidePassword,
				autoHideTimeout: plugin.settings.autoHideTimeout,
				clipboardAutoClear: plugin.settings.clipboardClearTimeout > 0,
				clipboardClearDelay: plugin.settings.clipboardClearTimeout,
				autoLockOnInactivity: false,
				autoLockTimeout: 0,
				confirmSensitiveActions: plugin.settings.confirmSensitiveActions,
			},
			securityConfig
		);
		
		setFavoritesManager(this.favoritesManager);
		setSecurityManager(this.securityManager);
		
	}
	
	async initializeView() {
		try {
			if (!(await this.loadCards(true))) {
				return;
			}
			this.render();
		} catch (error) {
			console.error('❌ [Password XL View] Initialization error:', error);
		}
	}

	getViewType() {
		return VIEW_TYPE;
	}

	getDisplayText() {
		return t('mainView.title');
	}

	getIcon() {
		return 'key';
	}

	async onOpen() {
		this.containerEl.addClass('password-card-view');
		this.containerEl.setAttribute('data-password-xl-theme', this.plugin.settings.themeColor);
		PerformanceOptimizer.initialize();
		
		// 监听文件变化事件
		this.registerEvent(this.app.metadataCache.on('changed', (file) => {
			const isPasswordFile = this.plugin.settings.storageFilePaths.some(
				(pathConfig) => pathConfig.isRelative && normalizePath(pathConfig.path) === file.path,
			);
			if (isPasswordFile) {
				this.scheduleRefresh();
			}
		}));
		// 如果还没有初始化，现在初始化
		if (this.cards.length === 0) {
			await this.initializeView();
		}
	}

	async onClose() {
		this.cardPointerDragCleanup?.();
		this.cardPointerDragCleanup = null;
		this.activeResizeCleanup?.();
		this.activeResizeCleanup = null;
		this.loadGeneration++;
		if (this.refreshTimer !== null) {
			window.clearTimeout(this.refreshTimer);
			this.refreshTimer = null;
		}
		this.cardComponents.forEach((component) => component.cleanup());
		this.cardComponents.clear();
		this.searchBarComponent?.destroy();
		this.tagManagerComponent?.destroy();
		this.favoritesComponent?.destroy();
		this.securityManager.destroy();
		this.resizeHandler = null;
		PerformanceOptimizer.cleanup();
		MemoryLeakDetector.cleanup();
	}

	async loadCards(showLoading = false): Promise<boolean> {
		const generation = ++this.loadGeneration;
		if (showLoading) {
			this.showLoadingState();
		}
		try {
			const storageFilePaths = this.plugin.settings.storageFilePaths;
			if (!storageFilePaths || storageFilePaths.length === 0) {
				if (generation !== this.loadGeneration) {
					return false;
				}
				this.cards = [];
				this.filteredCards = [];
				this.tagFilteredCards = [];
				return true;
			}

			const result = await loadPasswordCards(this.app, storageFilePaths);
			if (generation !== this.loadGeneration) {
				return false;
			}
			const cards = this.withStoragePathNames(result.cards);
			this.cards = cards;
			this.filteredCards = cards;
			this.tagFilteredCards = this.tagManager.filterCards(cards);
			await this.favoritesManager.reconcileCards(cards);
			if (this.plugin.keyManager.hasKey()) {
				this.plugin.refreshEncryptionKeyTimeout();
			}

			for (const error of result.errors) {
				console.error(`Failed to load password file ${error.path}: ${error.message}`);
			}
			return true;
		} catch (error) {
			console.error('Failed to load password cards:', error);
			if (generation === this.loadGeneration && this.cards.length === 0) {
				this.showErrorState(t('errors.loadFailed'));
			}
			return false;
		} finally {
			if (showLoading && generation === this.loadGeneration) {
				this.hideLoadingState();
			}
		}
	}

	async refreshData() {
		if (await this.loadCards()) {
			this.render();
		}
	}

	private scheduleRefresh(): void {
		if (this.refreshTimer !== null) {
			window.clearTimeout(this.refreshTimer);
		}
		this.refreshTimer = window.setTimeout(() => {
			this.refreshTimer = null;
			void this.refreshData();
		}, 150);
	}

	private createCardComponent(card: PasswordCard, index: number): PasswordCardComponent {
		return new PasswordCardComponent(card, this.currentLayout, index, {
			onEdit: (selectedCard) => this.handleEditCard(selectedCard),
			onDelete: (selectedCard) => void this.handleDeleteCard(selectedCard),
			onFavoriteChange: () => this.favoritesComponent?.refresh(),
			getTagColor: (tagName) => this.tagManager.getTagColor(tagName),
			getStoragePathName: (sourcePath) => this.getStoragePathName(sourcePath),
			showPasswordInitially: this.showPasswordInitially,
		});
	}

	private withStoragePathNames(cards: PasswordCard[]): PasswordCard[] {
		const storagePathNames = new Map(
			this.plugin.settings.storageFilePaths.map((pathConfig) => [
				normalizePath(pathConfig.path),
				pathConfig.name.trim() || pathConfig.path,
			]),
		);
		return cards.map((card) => ({
			...card,
			storagePathName: card.sourcePath
				? storagePathNames.get(normalizePath(card.sourcePath)) ?? card.sourcePath
				: undefined,
		}));
	}

	applySettings(): void {
		const nextLayout = this.plugin.settings.cardLayoutPreference;
		const nextShowPasswordInitially = this.plugin.settings.showPasswordPreview ||
			this.plugin.settings.passwordVisibilityDefault === 'visible';
		const needsCardRender = this.currentLayout !== nextLayout ||
			this.showPasswordInitially !== nextShowPasswordInitially;
		this.currentLayout = nextLayout;
		this.showPasswordInitially = nextShowPasswordInitially;
		this.containerEl.setAttribute('data-password-xl-theme', this.plugin.settings.themeColor);
		this.securityManager.updateSettings({
			autoHidePassword: this.plugin.settings.autoHidePassword,
			autoHideTimeout: this.plugin.settings.autoHideTimeout,
			clipboardAutoClear: this.plugin.settings.clipboardClearTimeout > 0,
			clipboardClearDelay: this.plugin.settings.clipboardClearTimeout,
			autoLockOnInactivity: false,
			autoLockTimeout: 0,
			confirmSensitiveActions: this.plugin.settings.confirmSensitiveActions,
		});
		this.cards = this.withStoragePathNames(this.cards);
		this.tagFilteredCards = this.tagManager.filterCards(this.cards);
		this.cardComponents.forEach((component) => component.refreshSecuritySettings());
		if (this.searchQuery.trim()) {
			this.searchBarComponent?.performSearch(this.tagFilteredCards);
		} else if (needsCardRender && this.containerEl.querySelector('.main-layout-wrapper')) {
			this.setupViewToggle();
			this.renderCards();
		}
	}

	showLoadingState() {
		const cardsArea = this.containerEl.querySelector('.cards-display-area') as HTMLElement;
		if (!cardsArea) return;
		
		cardsArea.empty();
		const loadingContainer = cardsArea.createDiv('loading-container');
		loadingContainer.createDiv('loading-spinner');
		loadingContainer.createDiv({ cls: 'loading-text', text: t('common.loading') });
	}

	hideLoadingState() {
		const loadingContainer = this.containerEl.querySelector('.loading-container');
		if (loadingContainer) {
			loadingContainer.remove();
		}
	}

	showErrorState(message: string) {
		const cardsArea = this.containerEl.querySelector('.cards-display-area') as HTMLElement;
		if (!cardsArea) return;
		
		cardsArea.empty();
		const errorContainer = cardsArea.createDiv('error-container');
		errorContainer.createDiv({ cls: 'error-icon', text: '⚠️' });
		errorContainer.createDiv({ cls: 'error-message', text: message });
		const retryButton = errorContainer.createEl('button', {
			cls: 'retry-button',
			text: t('common.confirm'),
		});
		retryButton.addEventListener('click', () => {
			void this.refreshCards();
		});
	}

	async refreshCards() {
		if (!(await this.loadCards())) {
			return;
		}
		this.tagManager.updateTagUsage(this.cards);
		this.render();
		if (this.searchBarComponent && this.isSearchActive) {
			this.searchBarComponent.performSearch(this.tagFilteredCards);
		}
	}

	render() {
		this.activeResizeCleanup?.();
		this.activeResizeCleanup = null;
		this.cardPointerDragCleanup?.();
		this.cardPointerDragCleanup = null;
		this.searchBarComponent?.destroy();
		this.searchBarComponent = null;
		this.tagManagerComponent?.destroy();
		this.tagManagerComponent = null;
		this.favoritesComponent?.destroy();
		this.favoritesComponent = null;
		if (this.resizeHandler) {
			window.removeEventListener('resize', this.resizeHandler);
			this.resizeHandler = null;
		}
		this.containerEl.empty();
		this.renderLayoutStructure();
		this.renderHeader();
		this.setupSearchBar();
		this.setupViewToggle();
		this.renderCards();
		this.setupTagManager();
		this.setupFavorites();
		this.setupResponsiveBehavior();
	}

	renderLayoutStructure() {
		const layoutWrapper = this.containerEl.createDiv('main-layout-wrapper');
		layoutWrapper.classList.toggle('sidebars-collapsed', this.sidebarsCollapsed);
		layoutWrapper.style.setProperty('--right-sidebar-width', `${this.rightSidebarWidth}px`);
		
		const mainContent = layoutWrapper.createDiv('main-content-area');
		
		const centerContent = mainContent.createDiv('center-content');
		
		centerContent.createDiv('top-toolbar');
		centerContent.createDiv('view-controls');
		centerContent.createDiv('cards-display-area');
		
		mainContent.createDiv('left-sidebar');
		
		const rightSidebar = mainContent.createDiv('right-sidebar');
		rightSidebar.classList.toggle('collapsed', this.sidebarsCollapsed);
		const resizeHandle = rightSidebar.createDiv('right-sidebar-resize-handle');
		this.setupRightSidebarResize(resizeHandle, rightSidebar, layoutWrapper);
		
		if (rightSidebar) {
			rightSidebar.createDiv('tags-section');
			rightSidebar.createDiv('favorites-section');
		}
		
		layoutWrapper.createDiv('mobile-overlay');
	}

	renderHeader() {
		const toolbar = this.containerEl.querySelector('.top-toolbar') as HTMLElement;
		if (!toolbar) return;
		
		toolbar.empty();
		toolbar.addClass('password-view-header');
		
		const titleSection = toolbar.createDiv('title-section');
		titleSection.createEl('h2', { text: t('mainView.title') });
		toolbar.createDiv('search-area');
		
		const actionsSection = toolbar.createDiv('actions-section');
		
		const addButton = actionsSection.createEl('button', {
			text: t('common.add'),
			cls: 'add-password-btn'
		});
		addButton.addEventListener('click', () => this.handleAddCard());

		const refreshBtn = actionsSection.createEl('button', {
			text: t('mainView.recent'),
			cls: 'refresh-btn'
		});
		refreshBtn.addEventListener('click', () => void this.refreshCards());
		
		const sidebarToggle = actionsSection.createEl('button', {
			cls: 'sidebar-toggle-btn'
		});
		sidebarToggle.innerHTML = `
			<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
				<rect x="3" y="3" width="18" height="18" rx="2"></rect>
				<line x1="9" y1="3" x2="9" y2="21"></line>
				<line x1="15" y1="3" x2="15" y2="21"></line>
			</svg>
		`;
		sidebarToggle.addEventListener('click', () => this.toggleSidebars());
		
		const mobileSidebarBtn = actionsSection.createEl('button', {
			cls: 'mobile-sidebar-toggle'
		});
		mobileSidebarBtn.innerHTML = `
			<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
				<line x1="3" y1="12" x2="21" y2="12"></line>
				<line x1="3" y1="6" x2="21" y2="6"></line>
				<line x1="3" y1="18" x2="21" y2="18"></line>
			</svg>
		`;
		mobileSidebarBtn.addEventListener('click', () => this.openMobileRightSidebar());
	}

	renderCards() {
		const cardsArea = this.containerEl.querySelector('.cards-display-area') as HTMLElement;
		
		if (!cardsArea) {
			console.error('❌ [Password XL Render] cards-display-area not found!');
			return;
		}
		
		this.cardPointerDragCleanup?.();
		this.cardPointerDragCleanup = null;
		this.cardComponents.forEach((component) => component.cleanup());
		this.cardComponents.clear();
		cardsArea.empty();
		const cardsContainer = cardsArea.createDiv('password-cards-container');
		cardsContainer.addClass(`layout-${this.currentLayout}`);
		if (this.currentLayout === 'list') {
			this.renderListHeader(cardsContainer);
		}

		const cardsToRender = this.isSearchActive ? this.filteredCards : this.tagFilteredCards;

		if (cardsToRender.length === 0) {
			if (this.isSearchActive) {
				this.renderNoSearchResults(cardsContainer);
			} else {
				this.renderEmptyState(cardsContainer);
			}
			return;
		}

		this.renderCardsDirectly(cardsContainer, cardsToRender);
		this.setupCardDragAndDrop(cardsContainer, cardsToRender);
	}

	private setupCardDragAndDrop(container: HTMLElement, cardsToRender: PasswordCard[]): void {
		container.addEventListener('dragstart', (event) => {
			const target = event.target as HTMLElement;
			if (target.closest('button, a, input, textarea, .password-list-column-resizer')) {
				event.preventDefault();
				return;
			}
			if (!this.canReorderCards(cardsToRender)) {
				event.preventDefault();
				new Notice(localized('请清除搜索和标签筛选后再排序账密', 'Clear search and tag filters before sorting credentials'));
				return;
			}
			const cardElement = target.closest<HTMLElement>('.password-card[data-card-id]');
			const cardId = cardElement?.dataset.cardId;
			if (!cardElement || !cardId) return;
			this.draggedCardId = cardId;
			cardElement.addClass('is-dragging');
			if (event.dataTransfer) {
				event.dataTransfer.effectAllowed = 'move';
				event.dataTransfer.setData('text/plain', cardId);
			}
		});

		container.addEventListener('dragover', (event) => {
			if (!this.draggedCardId) return;
			const target = (event.target as HTMLElement).closest<HTMLElement>('.password-card[data-card-id]');
			if (!target || target.dataset.cardId === this.draggedCardId) return;
			event.preventDefault();
			container.querySelectorAll('.password-card.is-drag-over')
				.forEach((element) => element.removeClass('is-drag-over'));
			target.addClass('is-drag-over');
		});

		container.addEventListener('drop', (event) => {
			const draggedCardId = this.draggedCardId;
			const target = (event.target as HTMLElement).closest<HTMLElement>('.password-card[data-card-id]');
			const targetCardId = target?.dataset.cardId;
			if (!draggedCardId || !target || !targetCardId || draggedCardId === targetCardId) return;
			event.preventDefault();
			const rect = target.getBoundingClientRect();
			const insertAfter = this.currentLayout === 'list'
				? event.clientY > rect.top + rect.height / 2
				: event.clientY > rect.top + rect.height * 0.7 || (
					Math.abs(event.clientY - (rect.top + rect.height / 2)) <= rect.height * 0.2 &&
					event.clientX > rect.left + rect.width / 2
				);
			void this.persistCardOrder(draggedCardId, targetCardId, insertAfter);
		});

		container.addEventListener('dragend', () => {
			this.draggedCardId = null;
			container.querySelectorAll('.password-card.is-dragging, .password-card.is-drag-over')
				.forEach((element) => element.removeClasses(['is-dragging', 'is-drag-over']));
		});

		this.cardPointerDragCleanup = setupPointerDrag({
			container,
			itemSelector: '.password-card[data-card-id]',
			handleSelector: '.card-touch-drag-handle',
			canStart: () => {
				if (this.canReorderCards(cardsToRender)) return true;
				new Notice(localized('请清除搜索和标签筛选后再排序账密', 'Clear search and tag filters before sorting credentials'));
				return false;
			},
			getDropPosition: ({ target, clientX, clientY }) =>
				this.getCardPointerDropPosition(target, clientX, clientY),
			onDrop: ({ source, target, position }) => {
				const sourceId = source.dataset.cardId;
				const targetId = target?.dataset.cardId;
				if (sourceId && targetId) {
					void this.persistCardOrder(sourceId, targetId, position === 'after');
				}
			},
		});
	}

	private getCardPointerDropPosition(
		target: HTMLElement,
		clientX: number,
		clientY: number,
	): PointerDropPosition {
		const rect = target.getBoundingClientRect();
		if (this.currentLayout === 'list') {
			return clientY > rect.top + rect.height / 2 ? 'after' : 'before';
		}
		return clientY > rect.top + rect.height * 0.7 || (
			Math.abs(clientY - (rect.top + rect.height / 2)) <= rect.height * 0.2 &&
			clientX > rect.left + rect.width / 2
		) ? 'after' : 'before';
	}

	private canReorderCards(cardsToRender: PasswordCard[]): boolean {
		const filter = this.tagManager.getFilterConfig();
		return !this.isSearchActive &&
			filter.selectedTags.length === 0 &&
			!filter.includeUntagged &&
			cardsToRender.length === this.cards.length;
	}

	private async persistCardOrder(
		draggedCardId: string,
		targetCardId: string,
		insertAfter: boolean,
	): Promise<void> {
		const sourceIndex = this.cards.findIndex((card) => card.id === draggedCardId);
		const targetIndex = this.cards.findIndex((card) => card.id === targetCardId);
		const draggedCard = this.cards[sourceIndex];
		const targetCard = this.cards[targetIndex];
		if (!draggedCard || !targetCard || sourceIndex < 0 || targetIndex < 0) return;
		if (!draggedCard.sourcePath || draggedCard.sourcePath !== targetCard.sourcePath) {
			if (!draggedCard.sourcePath || !targetCard.sourcePath) return;
			new MovePasswordModal(
				this.app,
				draggedCard,
				this.getStoragePathName(draggedCard.sourcePath),
				this.getStoragePathName(targetCard.sourcePath),
				() => this.persistCrossFileMove(draggedCard, targetCard, insertAfter),
			).open();
			return;
		}

		const nextCards = [...this.cards];
		const [movedCard] = nextCards.splice(sourceIndex, 1);
		if (!movedCard) return;
		let insertionIndex = targetIndex + (insertAfter ? 1 : 0);
		if (sourceIndex < insertionIndex) insertionIndex--;
		nextCards.splice(insertionIndex, 0, movedCard);

		try {
			const orderedCardIds = nextCards
				.filter((card) => card.sourcePath === draggedCard.sourcePath)
				.map((card) => card.id);
			await reorderPasswordFile(this.app, draggedCard.sourcePath, orderedCardIds);
			this.cards = nextCards;
			await this.refreshData();
			new Notice(localized('账密顺序已保存', 'Credential order saved'));
		} catch (error) {
			console.error('Failed to reorder password cards:', error);
			new Notice(`排序保存失败：${error instanceof Error ? error.message : String(error)}`);
			await this.refreshData();
		}
	}

	private async persistCrossFileMove(
		draggedCard: PasswordCard,
		targetCard: PasswordCard,
		insertAfter: boolean,
	): Promise<boolean> {
		try {
			await movePasswordCardAcrossFiles(this.app, draggedCard, targetCard, insertAfter);
			await this.refreshData();
			new Notice(localized('账密已移动并保存到目标文件', 'Credential moved and saved to the target file'));
			return true;
		} catch (error) {
			console.error('Failed to move password card across files:', error);
			new Notice(`跨文件移动失败：${error instanceof Error ? error.message : String(error)}`);
			await this.refreshData();
			return false;
		}
	}

	private getStoragePathName(sourcePath: string): string {
		return this.plugin.settings.storageFilePaths.find(
			(pathConfig) => normalizePath(pathConfig.path) === normalizePath(sourcePath),
		)?.name || sourcePath;
	}

	private renderListHeader(container: HTMLElement): void {
		this.applyListColumnWidths(container);
		const header = container.createDiv('password-list-header');
		['名称', '网站', '用户名', '密码', '标签/字段', '创建时间', '操作'].forEach((label, index) => {
			const heading = header.createDiv({ cls: 'password-list-heading', text: label });
			if (index < this.listColumnWidths.length - 1) {
				const resizer = heading.createSpan({ cls: 'password-list-column-resizer' });
				resizer.addEventListener('mousedown', (event) => {
					this.startListColumnResize(event, container, index);
				});
			}
		});
	}

	private applyListColumnWidths(container: HTMLElement): void {
		this.listColumnWidths.forEach((width, index) => {
			container.style.setProperty(`--list-column-${index + 1}`, `${width}px`);
		});
	}

	private startListColumnResize(
		event: MouseEvent,
		container: HTMLElement,
		index: number,
	): void {
		event.preventDefault();
		event.stopPropagation();
		this.activeResizeCleanup?.();

		const startX = event.clientX;
		const startWidth = this.listColumnWidths[index] ?? 96;
		container.addClass('resizing-columns');

		const handleMove = (moveEvent: MouseEvent) => {
			this.listColumnWidths[index] = Math.max(64, startWidth + moveEvent.clientX - startX);
			this.applyListColumnWidths(container);
		};
		const handleUp = () => {
			this.saveStoredValue('password-xl-list-column-widths', this.listColumnWidths);
			cleanup();
		};
		const cleanup = () => {
			document.removeEventListener('mousemove', handleMove);
			document.removeEventListener('mouseup', handleUp);
			container.removeClass('resizing-columns');
			if (this.activeResizeCleanup === cleanup) {
				this.activeResizeCleanup = null;
			}
		};

		document.addEventListener('mousemove', handleMove);
		document.addEventListener('mouseup', handleUp);
		this.activeResizeCleanup = cleanup;
	}

	private setupRightSidebarResize(
		handle: HTMLElement,
		sidebar: HTMLElement,
		layoutWrapper: HTMLElement,
	): void {
		handle.addEventListener('mousedown', (event) => {
			if (window.innerWidth <= 768 || this.sidebarsCollapsed) return;
			event.preventDefault();
			this.activeResizeCleanup?.();

			const startX = event.clientX;
			const startWidth = sidebar.getBoundingClientRect().width;
			layoutWrapper.addClass('resizing-sidebar');

			const handleMove = (moveEvent: MouseEvent) => {
				const maxWidth = Math.max(280, window.innerWidth * 0.6);
				this.rightSidebarWidth = Math.min(
					maxWidth,
					Math.max(240, startWidth + startX - moveEvent.clientX),
				);
				layoutWrapper.style.setProperty('--right-sidebar-width', `${this.rightSidebarWidth}px`);
			};
			const handleUp = () => {
				this.saveStoredValue('password-xl-sidebar-width', this.rightSidebarWidth);
				cleanup();
			};
			const cleanup = () => {
				document.removeEventListener('mousemove', handleMove);
				document.removeEventListener('mouseup', handleUp);
				layoutWrapper.removeClass('resizing-sidebar');
				if (this.activeResizeCleanup === cleanup) {
					this.activeResizeCleanup = null;
				}
			};

			document.addEventListener('mousemove', handleMove);
			document.addEventListener('mouseup', handleUp);
			this.activeResizeCleanup = cleanup;
		});
	}

	private loadStoredNumber(key: string, fallback: number): number {
		try {
			const value = Number(this.app.loadLocalStorage(key));
			return Number.isFinite(value) && value > 0 ? value : fallback;
		} catch {
			return fallback;
		}
	}

	private loadStoredNumberArray(key: string, fallback: number[]): number[] {
		try {
			const value: unknown = this.app.loadLocalStorage(key);
			if (
				Array.isArray(value) &&
				value.length === fallback.length &&
				value.every((item) => typeof item === 'number' && Number.isFinite(item) && item >= 64)
			) {
				return value.map((item) => Number(item));
			}
		} catch {
			// Use defaults when local storage is unavailable or malformed.
		}
		return [...fallback];
	}

	private saveStoredValue(key: string, value: number | number[]): void {
		try {
			this.app.saveLocalStorage(key, value);
		} catch {
			// Resizing remains available for the current view even if persistence fails.
		}
	}

	renderCardsDirectly(container: HTMLElement, cards: PasswordCard[]) {
		PerformanceOptimizer.measureRenderTime(() => {
			cards.forEach((card, index) => {
				const component = this.createCardComponent(card, index);
				this.cardComponents.set(card.id, component);
				container.appendChild(component.render());
			});
		});
	}

	renderEmptyState(container: HTMLElement) {
		const emptyState = container.createDiv('empty-state');
		emptyState.createDiv({ cls: 'empty-state-icon', text: '🔐' });
		emptyState.createEl('h3', { text: t('mainView.noPasswords') });
		emptyState.createEl('p', { text: t('mainView.noPasswordsHint') });
		const addButton = emptyState.createEl('button', { cls: 'add-password-btn', text: t('common.add') });
		addButton.addEventListener('click', () => this.handleAddCard());
	}

	renderNoSearchResults(container: HTMLElement) {
		const noResults = container.createDiv('empty-state');
		noResults.createDiv({ cls: 'empty-state-icon', text: '🔍' });
		noResults.createEl('h3', { text: t('search.noResults') });
		noResults.createEl('p', { text: t('search.placeholder') });
		const clearButton = noResults.createEl('button', { cls: 'clear-search-btn', text: t('search.clearSearch') });
		clearButton.addEventListener('click', () => {
			this.searchBarComponent?.clear();
		});
	}

	setupSearchBar() {
		const searchArea = this.containerEl.querySelector('.search-area') as HTMLElement;
		if (!searchArea) return;
		
		searchArea.empty();
		const searchContainer = searchArea.createDiv('search-bar-wrapper');
		
		const searchBarConfig: SearchBarConfig = {
			placeholder: t('mainView.searchPlaceholder'),
			debounceTime: 300,
			showResultsCount: false,
			showShortcuts: false,
			enableShortcuts: true,
			caseSensitive: false,
			wholeWord: false,
			regexMode: false,
			searchMode: 'contains'
		};

		this.searchBarComponent = new SearchBarComponent(
			searchContainer,
			{
				onSearch: (results: SearchResult[], stats: SearchStats) => {
					this.handleSearchResults(results, stats);
				},
				onClear: () => {
					this.handleSearchClear();
				},
				onQueryChange: (query) => {
					this.searchQuery = query;
					this.searchBarComponent?.performSearch(this.tagFilteredCards);
				},
				onFocus: () => {
					// Optional: Handle focus event
				},
				onBlur: () => {
					// Optional: Handle blur event
				}
			},
			searchBarConfig
		);

		if (this.searchQuery) {
			this.searchBarComponent.setQuery(this.searchQuery);
			this.searchBarComponent.performSearch(this.tagFilteredCards);
		}
	}

	setupViewToggle() {
		const viewControls = this.containerEl.querySelector('.view-controls') as HTMLElement;
		if (!viewControls) return;
		
		viewControls.empty();
		const viewToggle = viewControls.createDiv('view-toggle');
		const gridViewBtn = viewToggle.createEl('button', {
			cls: `view-toggle-btn grid-view ${this.currentLayout === 'grid' ? 'active' : ''}`,
			text: localized('网格', 'Grid')
		});
		const listViewBtn = viewToggle.createEl('button', {
			cls: `view-toggle-btn list-view ${this.currentLayout === 'list' ? 'active' : ''}`,
			text: localized('列表', 'List')
		});

		gridViewBtn.addEventListener('click', () => this.switchLayout('grid'));
		listViewBtn.addEventListener('click', () => this.switchLayout('list'));
	}

	switchLayout(layout: 'grid' | 'list') {
		this.currentLayout = layout;
		this.plugin.settings.cardLayoutPreference = layout;
		void this.plugin.saveSettings(false);
		
		const container = this.containerEl.querySelector('.password-cards-container');
		if (container) {
			container.className = `password-cards-container layout-${layout}`;
		}

		const buttons = this.containerEl.querySelectorAll('.view-toggle-btn');
		buttons.forEach(btn => btn.classList.remove('active'));
		this.containerEl.querySelector(`.${layout}-view`)?.classList.add('active');

		this.render();
	}

	handleAddCard() {
		new AddPasswordModal(
			this.app,
			this.plugin,
			undefined,
			undefined,
			this.tagManager.getAllTagNames(),
			this.tagManager.getSelectedTagNames(),
		).open();
	}

	handleSearchResults(results: SearchResult[], stats: SearchStats) {
		this.isSearchActive = true;
		this.filteredCards = results.map(result => result.card);
		this.renderCards();
	}

	handleSearchClear() {
		this.searchQuery = '';
		this.isSearchActive = false;
		this.filteredCards = [];
		this.renderCards();
	}

	setupTagManager() {
		const tagsSection = this.containerEl.querySelector('.tags-section') as HTMLElement;
		if (!tagsSection) return;
		
		tagsSection.empty();
		tagsSection.addClass('tag-manager-section');
		
		this.tagManagerComponent = new TagManagerComponent(tagsSection, this.tagManager, {
			onFilterChange: (filteredCards: PasswordCard[]) => {
				this.handleTagFilterChange(filteredCards);
			},
			getCards: () => this.cards,
		});
		
		this.tagManager.updateTagUsage(this.cards);
		if (this.tagManagerComponent) {
			this.tagManagerComponent.updateCards(this.cards);
		}
	}

	setupFavorites() {
		const favoritesSection = this.containerEl.querySelector('.favorites-section') as HTMLElement;
		if (!favoritesSection) return;
		
		favoritesSection.empty();
		favoritesSection.addClass('favorites-section');
		
		this.favoritesComponent = new FavoritesComponent(
			favoritesSection,
			this.favoritesManager,
			{
				onLocateCard: (cardId: string) => this.handleLocateCard(cardId),
				onRemoveFavorite: (cardId: string) => this.handleRemoveFavorite(cardId),
				onReorderFavorites: (cardIds: string[]) => this.handleReorderFavorites(cardIds)
			},
			{
				enableDragDrop: true,
				maxFavorites: 50,
				showStatistics: false,
				enableGroups: false
			}
		);
		this.favoritesComponent.render();
	}

	handleEditCard(card: PasswordCard): void {
		if (card.isLocked) {
			new Notice(localized('请先解锁加密密码再编辑', 'Unlock the encrypted password before editing'));
			return;
		}

		new AddPasswordModal(
			this.app,
			this.plugin,
			card,
			(updatedData) => {
				this.favoritesManager.updateFavoriteTitle(card.id, updatedData.name);
				this.favoritesComponent?.refresh();
			},
			this.tagManager.getAllTagNames(),
		).open();
	}

	handleDeleteCard(card: PasswordCard): void {
		if (this.plugin.settings.confirmSensitiveActions) {
			new DeletePasswordModal(this.app, card, () => this.performDeleteCard(card)).open();
			return;
		}
		void this.performDeleteCard(card);
	}

	private async performDeleteCard(card: PasswordCard): Promise<boolean> {
		try {
			await deletePassword(this.app, card);
			await this.favoritesManager.removeFavorite(card.id);
			new Notice(t('success.deleted'));
			await this.plugin.refreshPasswordViews();
			return true;
		} catch (error) {
			console.error('Failed to delete password card:', error);
			new Notice(`${t('errors.saveFailed')}: ${error instanceof Error ? error.message : String(error)}`);
			return false;
		}
	}

	handleLocateCard(cardId: string): void {
		const cardElement = this.containerEl.querySelector(`[data-card-id="${cardId}"]`);
		if (cardElement) {
			cardElement.classList.add('highlighted');
			cardElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
			
			window.setTimeout(() => {
				cardElement.classList.remove('highlighted');
			}, 3000);
		}
	}

	handleRemoveFavorite(cardId: string): void {
		const cardComponent = this.cardComponents.get(cardId);
		if (cardComponent) {
			cardComponent.isFavorite = false;
			cardComponent.updateCardState();
		}
	}

	handleReorderFavorites(cardIds: string[]): void {
		void cardIds;
	}

	handleTagFilterChange(filteredCards: PasswordCard[]) {
		this.tagFilteredCards = filteredCards;
		if (this.searchBarComponent?.getQuery().trim()) {
			this.searchBarComponent.performSearch(filteredCards);
		} else {
			this.renderCards();
		}
	}

	toggleSidebars() {
		const container = this.containerEl.querySelector('.main-layout-wrapper');
		if (!container) return;
		
		this.sidebarsCollapsed = !this.sidebarsCollapsed;
		container.classList.toggle('sidebars-collapsed', this.sidebarsCollapsed);
		
		const leftSidebar = this.containerEl.querySelector('.left-sidebar');
		const rightSidebar = this.containerEl.querySelector('.right-sidebar');
		
		if (leftSidebar) {
			leftSidebar.classList.toggle('collapsed', this.sidebarsCollapsed);
		}
		if (rightSidebar) {
			rightSidebar.classList.toggle('collapsed', this.sidebarsCollapsed);
		}
	}

	setupResponsiveBehavior() {
		const mobileOverlay = this.containerEl.querySelector('.mobile-overlay') as HTMLElement;
		if (!mobileOverlay) return;
		
		mobileOverlay.addEventListener('click', () => {
			this.closeMobileSidebars();
		});
		
		const handleResize = () => {
			const width = window.innerWidth;
			const container = this.containerEl.querySelector('.main-layout-wrapper');
			
			if (container) {
				if (width <= 768) {
					container.classList.add('mobile-view');
				} else {
					container.classList.remove('mobile-view');
					this.closeMobileSidebars();
				}
			}
		};
		
		this.resizeHandler = PerformanceOptimizer.resizeDebounce(handleResize, 250);
		
		this.registerDomEvent(window, 'resize', this.resizeHandler);
		
		handleResize();
	}

	closeMobileSidebars() {
		const container = this.containerEl.querySelector('.main-layout-wrapper');
		const rightSidebar = this.containerEl.querySelector('.right-sidebar');
		const overlay = this.containerEl.querySelector('.mobile-overlay');
		
		if (container) {
			container.classList.remove('mobile-left-sidebar-open', 'mobile-right-sidebar-open');
		}
		if (rightSidebar) {
			rightSidebar.classList.remove('mobile-open');
		}
		if (overlay) {
			overlay.classList.remove('active');
		}
	}

	openMobileLeftSidebar() {
		const container = this.containerEl.querySelector('.main-layout-wrapper');
		if (container) {
			container.classList.add('mobile-left-sidebar-open');
		}
	}

	openMobileRightSidebar() {
		const container = this.containerEl.querySelector('.main-layout-wrapper');
		const rightSidebar = this.containerEl.querySelector('.right-sidebar');
		const overlay = this.containerEl.querySelector('.mobile-overlay');
		
		if (container) {
			container.classList.add('mobile-right-sidebar-open');
		}
		if (rightSidebar) {
			rightSidebar.classList.add('mobile-open');
		}
		if (overlay) {
			overlay.classList.add('active');
		}
	}

	getAllCards(): PasswordCard[] {
		return this.cards;
	}

	handleSecurityVisibilityChange(visible: boolean): void {
		if (!visible) {
			this.cardComponents.forEach((component) => component.handleSecurityVisibilityChange(false));
		}
	}

	handleClipboardCopy(field: string): void {
		void field;
	}

	handleAutoLock(): void {
		this.plugin.lockEncryptionKey();
		this.securityManager.forceHideAllPasswords();
		void this.refreshData();
	}
}
