import { ItemView, WorkspaceLeaf, TFile } from 'obsidian';
import { PasswordCard } from '../types';
import { PasswordCardComponent, setFavoritesManager, setSecurityManager } from './components/password-card';
import { SearchBarComponent, SearchBarConfig } from './components/search-bar';
import { TagManagerComponent } from './components/tag-manager';
import { FavoritesComponent } from './components/favorites';
import { AddPasswordModal } from './components/add-password-modal';
import { TagManager } from '../utils/tag-manager';
import { FavoritesManager } from '../utils/favorites-manager';
import { SecurityManager, createDefaultSecuritySettings } from '../utils/security-manager';
import { SearchResult, SearchStats } from '../utils/search-engine';
import { PerformanceOptimizer, VirtualScrollManager, MemoryLeakDetector } from '../utils/performance-optimizer';
import PasswordCardManager from '../main';
import { t } from '../utils/i18n';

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
	isSearchActive = false;
	virtualScrollManager: VirtualScrollManager<PasswordCard> | null = null;
	resizeHandler: (() => void) | null = null;

	constructor(leaf: WorkspaceLeaf, plugin: PasswordCardManager) {
		super(leaf);
		this.plugin = plugin;
		
		this.tagManager = new TagManager();
		this.favoritesManager = new FavoritesManager();
		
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
		
		this.securityManager = new SecurityManager(
			createDefaultSecuritySettings(),
			securityConfig
		);
		
		setFavoritesManager(this.favoritesManager);
		setSecurityManager(this.securityManager);
		
		this.initializeVirtualScrollManager();
	}
	
	async initializeView() {
		console.log('🔧 [Password XL View] initializeView called!');
		try {
			await this.loadCards();
			console.log('🎨 [Password XL View] About to render...');
			this.render();
			console.log('✅ [Password XL View] Initialization complete!');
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
		PerformanceOptimizer.initialize();
		
		// 监听文件变化事件
		this.registerEvent(this.app.metadataCache.on('changed', () => {
			console.log('🔄 [Password XL View] File changed, refreshing data...');
			this.refreshData();
		}));
		
		// 如果还没有初始化，现在初始化
		if (this.cards.length === 0) {
			console.log('📊 [Password XL View] No cards found, initializing now...');
			await this.initializeView();
		}
	}

	async onClose() {
		this.cardComponents.forEach((component) => component.cleanup());
		this.cardComponents.clear();
		this.searchBarComponent?.destroy();
		this.tagManagerComponent?.destroy();
		this.favoritesComponent?.destroy();
		this.securityManager.destroy();
		this.virtualScrollManager?.cleanup();
		this.resizeHandler = null;
		PerformanceOptimizer.cleanup();
		MemoryLeakDetector.cleanup();
	}

	async loadCards() {
		this.showLoadingState();
		console.log('🔍 [Password XL Load] Starting to load cards...');
		try {
			const storageFilePaths = this.plugin.settings.storageFilePaths;
			console.log('📁 [Password XL Load] Storage paths config:', storageFilePaths);
			
			if (!storageFilePaths || storageFilePaths.length === 0) {
				console.warn('⚠️ [Password XL Load] No storage paths configured!');
				this.hideLoadingState();
				this.cards = [];
				this.filteredCards = [];
				return;
			}

			console.log(`✅ [Password XL Load] Found ${storageFilePaths.length} storage paths`);
			const passwordCards: PasswordCard[] = [];

			for (const pathConfig of storageFilePaths) {
				console.log(`📂 [Password XL Load] Processing path: ${pathConfig.path}`);
				try {
					// 检查文件是否存在
					const exists = await this.app.vault.adapter.exists(pathConfig.path);
					console.log(`🔍 [Password XL Load] File exists check: ${exists}`);
					
					if (!exists) {
						console.warn(`⚠️ [Password XL Load] Password file not found: ${pathConfig.path}`);
						continue;
					}

					// 读取文件内容
					let content: string;
					try {
						const abstractFile = this.app.vault.getAbstractFileByPath(pathConfig.path);
						console.log(`📄 [Password XL Load] Abstract file:`, abstractFile);
						
						if (abstractFile instanceof TFile) {
							content = await this.app.vault.read(abstractFile);
							console.log(`✅ [Password XL Load] File content loaded, length: ${content.length}`);
						} else {
							// 如果是相对路径，尝试获取文件
							const file = this.app.vault.getFiles().find(f => f.path === pathConfig.path);
							console.log(`🔍 [Password XL Load] File search result:`, file);
							
							if (file) {
								content = await this.app.vault.read(file);
								console.log(`✅ [Password XL Load] Content loaded via file search, length: ${content.length}`);
							} else {
								console.warn(`⚠️ [Password XL Load] File not found in vault: ${pathConfig.path}`);
								continue;
							}
						}
					} catch (error) {
						console.error(`❌ [Password XL Load] Error reading file ${pathConfig.path}:`, error);
						continue;
					}
					
					// 解析文件中的所有密码条目
					const entries = this.parsePasswordFileContent(content, pathConfig.path);
					console.log(`📋 [Password XL Load] Parsed ${entries.length} entries from ${pathConfig.path}`);
					passwordCards.push(...entries);

				} catch (error) {
					console.error(`❌ [Password XL Load] Error processing ${pathConfig.path}:`, error);
				}
			}

			console.log(`📊 [Password XL Load] Total cards loaded: ${passwordCards.length}`);
			this.cards = passwordCards;
			this.filteredCards = passwordCards;
			
			if (passwordCards.length === 0) {
				console.warn('⚠️ [Password XL Load] No cards found in any storage files');
			} else {
				console.log('✅ [Password XL Load] Cards loaded successfully:', passwordCards.map(c => c.title));
				this.hideLoadingState();
			}
		} catch (error) {
			console.error('❌ [Password XL Load] Error loading password cards:', error);
			this.cards = [];
			this.filteredCards = [];
			this.showErrorState(t('errors.loadFailed'));
		}
	}

	private parsePasswordFileContent(content: string, filePath: string): PasswordCard[] {
		const cards: PasswordCard[] = [];
		const lines = content.split('\n');
		let currentCard: Partial<PasswordCard> | null = null;
		let cardCounter = 0;

		for (const line of lines) {
			const trimmedLine = line.trim();
			
			// 检测标题行（## 开头）
			if (trimmedLine.startsWith('##')) {
				// 保存前一个卡片
				if (currentCard && currentCard.title) {
					cards.push(currentCard as PasswordCard);
				}
				
				// 开始新卡片
				const title = trimmedLine.substring(2).trim();
				currentCard = {
					id: `${filePath}:${cardCounter++}`,
					title: title,
					createdAt: Date.now(),
					updatedAt: Date.now()
				};
			} else if (currentCard) {
				// 解析字段内容
				if (trimmedLine.includes('用户名:') || trimmedLine.includes('username:')) {
					const parts = trimmedLine.split(/[:：]/);
					currentCard.username = parts[1]?.trim();
				} else if (trimmedLine.includes('密码:') || trimmedLine.includes('password:')) {
					const parts = trimmedLine.split(/[:：]/);
					currentCard.password = parts[1]?.trim();
				} else if (trimmedLine.includes('网址:') || trimmedLine.includes('URL:') || trimmedLine.includes('url:')) {
					const parts = trimmedLine.split(/[:：]/);
					currentCard.url = parts[1]?.trim();
				} else if (trimmedLine.includes('标签:') || trimmedLine.includes('Tags:')) {
					const parts = trimmedLine.split(/[:：]/);
					const tagText = parts[1]?.trim() || '';
					currentCard.tags = tagText.split(/[\s,，]+/).filter(t => t && t.startsWith('#')).map(t => t.substring(1));
				} else if (trimmedLine.includes('备注:') || trimmedLine.includes('Notes:')) {
					const parts = trimmedLine.split(/[:：]/);
					currentCard.notes = parts[1]?.trim();
				}
			}
		}

		// 保存最后一个卡片
		if (currentCard && currentCard.title) {
			cards.push(currentCard as PasswordCard);
		}

		return cards;
	}

	async refreshData() {
		await this.loadCards();
		this.render();
	}

	initializeVirtualScrollManager() {
		this.virtualScrollManager = new VirtualScrollManager<PasswordCard>(
			150,
			600,
			(card: PasswordCard, index: number) => {
				const component = new PasswordCardComponent(card, this.currentLayout, index);
				this.cardComponents.set(card.id, component);
				const element = component.render();
				element.classList.add('virtual-scrolled-item');
				return element;
			}
		);
	}

	showLoadingState() {
		const cardsArea = this.containerEl.querySelector('.cards-display-area') as HTMLElement;
		if (!cardsArea) return;
		
		cardsArea.empty();
		const loadingContainer = cardsArea.createDiv('loading-container');
		loadingContainer.innerHTML = `
			<div class="loading-spinner"></div>
			<div class="loading-text">${t('common.loading')}</div>
		`;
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
		errorContainer.innerHTML = `
			<div class="error-icon">⚠️</div>
			<div class="error-message">${message}</div>
			<button class="retry-button">${t('common.confirm')}</button>
		`;
		
		errorContainer.querySelector('.retry-button')?.addEventListener('click', () => {
			this.refreshCards();
		});
	}

	async refreshCards() {
		await this.loadCards();
		this.tagManager.updateTagUsage(this.cards);
		this.render();
		if (this.searchBarComponent && this.isSearchActive) {
			this.searchBarComponent.performSearch(this.cards);
		}
	}

	render() {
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
		console.log('🏗️ [Password XL Layout] Creating layout structure...');
		const layoutWrapper = this.containerEl.createDiv('main-layout-wrapper');
		
		const mainContent = layoutWrapper.createDiv('main-content-area');
		console.log('🏗️ [Password XL Layout] Created main-content-area:', mainContent);
		
		const centerContent = mainContent.createDiv('center-content');
		console.log('🏗️ [Password XL Layout] Created center-content:', centerContent);
		
		centerContent.createDiv('top-toolbar');
		centerContent.createDiv('search-area');
		centerContent.createDiv('view-controls');
		centerContent.createDiv('cards-display-area');
		console.log('🏗️ [Password XL Layout] Created content areas');
		
		mainContent.createDiv('left-sidebar');
		console.log('🏗️ [Password XL Layout] Created left sidebar');
		
		const rightSidebar = mainContent.createDiv('right-sidebar');
		console.log('🏗️ [Password XL Layout] Created right sidebar:', rightSidebar);
		
		if (rightSidebar) {
			rightSidebar.createDiv('tags-section');
			rightSidebar.createDiv('favorites-section');
			console.log('🏗️ [Password XL Layout] Created sidebar sections');
		}
		
		layoutWrapper.createDiv('mobile-overlay');
		console.log('✅ [Password XL Layout] Layout structure completed');
	}

	renderHeader() {
		const toolbar = this.containerEl.querySelector('.top-toolbar') as HTMLElement;
		if (!toolbar) return;
		
		toolbar.empty();
		toolbar.addClass('password-view-header');
		
		const titleSection = toolbar.createDiv('title-section');
		titleSection.createEl('h2', { text: t('mainView.title') });
		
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
		refreshBtn.addEventListener('click', () => this.refreshCards());
		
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
		console.log('🎨 [Password XL Render] renderCards called, cardsArea:', cardsArea);
		
		if (!cardsArea) {
			console.error('❌ [Password XL Render] cards-display-area not found!');
			return;
		}
		
		cardsArea.empty();
		const cardsContainer = cardsArea.createDiv('password-cards-container');
		cardsContainer.addClass(`layout-${this.currentLayout}`);

		const cardsToRender = this.isSearchActive ? this.filteredCards : this.cards;
		console.log(`🎨 [Password XL Render] Cards to render: ${cardsToRender.length} (search active: ${this.isSearchActive})`);

		if (cardsToRender.length === 0) {
			console.log('⚠️ [Password XL Render] No cards to render, showing empty state');
			if (this.isSearchActive) {
				this.renderNoSearchResults(cardsContainer);
			} else {
				this.renderEmptyState(cardsContainer);
			}
			return;
		}

		console.log(`✅ [Password XL Render] Rendering ${cardsToRender.length} cards...`);
		if (cardsToRender.length > 50) {
			this.renderCardsWithVirtualScroll(cardsContainer, cardsToRender);
		} else {
			this.renderCardsDirectly(cardsContainer, cardsToRender);
		}
		console.log('✅ [Password XL Render] Cards rendering complete');
	}

	renderCardsWithVirtualScroll(container: HTMLElement, cards: PasswordCard[]) {
		if (!this.virtualScrollManager) {
			this.initializeVirtualScrollManager();
		}

		this.virtualScrollManager!.setItems(cards);
		this.virtualScrollManager!.setContainer(container);
		this.virtualScrollManager!.render();

		PerformanceOptimizer.recordCardRenderTime(performance.now());
	}

	renderCardsDirectly(container: HTMLElement, cards: PasswordCard[]) {
		PerformanceOptimizer.measureRenderTime(() => {
			cards.forEach((card, index) => {
				const component = new PasswordCardComponent(card, this.currentLayout, index);
				this.cardComponents.set(card.id, component);
				container.appendChild(component.render());
			});
			this.triggerStaggeredAnimation();
		}, (renderTime) => {
			console.log(`Direct render completed in ${renderTime.toFixed(2)}ms`);
		});
	}

	renderEmptyState(container: HTMLElement) {
		const emptyState = container.createDiv('empty-state');
		emptyState.innerHTML = `
			<div class="empty-state-icon">🔐</div>
			<h3>${t('mainView.noPasswords')}</h3>
			<p>${t('mainView.noPasswordsHint')}</p>
			<button class="add-password-btn">${t('common.add')}</button>
		`;
		emptyState.querySelector('button')?.addEventListener('click', () => this.handleAddCard());
	}

	renderNoSearchResults(container: HTMLElement) {
		const noResults = container.createDiv('empty-state');
		noResults.innerHTML = `
			<div class="empty-state-icon">🔍</div>
			<h3>${t('search.noResults')}</h3>
			<p>${t('search.placeholder')}</p>
			<button class="clear-search-btn">${t('search.clearSearch')}</button>
		`;
		noResults.querySelector('button')?.addEventListener('click', () => {
			this.searchBarComponent?.clear();
		});
	}

	triggerStaggeredAnimation() {
		const cards = this.containerEl.querySelectorAll('.password-card');
		cards.forEach((card, index) => {
			(card as HTMLElement).style.animationDelay = `${index * 0.1}s`;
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
			showResultsCount: true,
			showShortcuts: true,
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
				onFocus: () => {
					// Optional: Handle focus event
				},
				onBlur: () => {
					// Optional: Handle blur event
				}
			},
			searchBarConfig
		);
	}

	setupViewToggle() {
		const viewControls = this.containerEl.querySelector('.view-controls') as HTMLElement;
		if (!viewControls) return;
		
		viewControls.empty();
		const viewToggle = viewControls.createDiv('view-toggle');
		const gridViewBtn = viewToggle.createEl('button', {
			cls: 'view-toggle-btn grid-view active',
			text: 'Grid'
		});
		const listViewBtn = viewToggle.createEl('button', {
			cls: 'view-toggle-btn list-view',
			text: 'List'
		});

		gridViewBtn.addEventListener('click', () => this.switchLayout('grid'));
		listViewBtn.addEventListener('click', () => this.switchLayout('list'));
	}

	switchLayout(layout: 'grid' | 'list') {
		this.currentLayout = layout;
		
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
		console.log('🔍 [Password XL View] handleAddCard called');
		new AddPasswordModal(this.app, this.plugin).open();
	}

	handleSearchResults(results: SearchResult[], stats: SearchStats) {
		this.isSearchActive = true;
		this.filteredCards = results.map(result => result.card);
		this.renderCards();
	}

	handleSearchClear() {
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
			}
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
				showStatistics: true,
				enableGroups: false
			}
		);
	}

	handleLocateCard(cardId: string): void {
		const cardElement = this.containerEl.querySelector(`[data-card-id="${cardId}"]`);
		if (cardElement) {
			cardElement.classList.add('highlighted');
			cardElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
			
			setTimeout(() => {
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
		console.log('Favorites reordered:', cardIds);
	}

	handleTagFilterChange(filteredCards: PasswordCard[]) {
		this.filteredCards = filteredCards;
		this.isSearchActive = true;
		this.renderCards();
	}

	toggleSidebars() {
		const container = this.containerEl.querySelector('.main-layout-wrapper');
		if (!container) return;
		
		container.classList.toggle('sidebars-collapsed');
		
		const leftSidebar = this.containerEl.querySelector('.left-sidebar');
		const rightSidebar = this.containerEl.querySelector('.right-sidebar');
		
		if (leftSidebar) {
			leftSidebar.classList.toggle('collapsed');
		}
		if (rightSidebar) {
			rightSidebar.classList.toggle('collapsed');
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
					container.classList.remove('sidebars-collapsed');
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
		console.log('Security visibility changed:', visible);
	}

	handleClipboardCopy(field: string): void {
		console.log('Clipboard copied for field:', field);
	}

	handleAutoLock(): void {
		console.log('Auto-lock triggered');
		this.securityManager.forceHideAllPasswords();
	}
}
