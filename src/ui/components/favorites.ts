import { FavoriteItem, FavoritesConfig } from '../../types';
import { FavoritesManager } from '../../utils/favorites-manager';
import { t } from '../../utils/i18n';
import { setupPointerDrag } from '../../utils/pointer-drag';

export interface FavoritesComponentCallbacks {
	onLocateCard: (cardId: string) => void;
	onRemoveFavorite: (cardId: string) => void;
	onReorderFavorites: (cardIds: string[]) => void;
}

export class FavoritesComponent {
	container: HTMLElement;
	favoritesManager: FavoritesManager;
	callbacks: FavoritesComponentCallbacks;
	config: FavoritesConfig;
	favoritesList: HTMLElement | null = null;
	isDragging = false;
	draggedItem: HTMLElement | null = null;
	dragPlaceholder: HTMLElement | null = null;
	private pointerDragCleanup: (() => void) | null = null;

	constructor(
		container: HTMLElement,
		favoritesManager: FavoritesManager,
		callbacks: FavoritesComponentCallbacks,
		config?: Partial<FavoritesConfig>
	) {
		this.container = container;
		this.favoritesManager = favoritesManager;
		this.callbacks = callbacks;
		this.config = {
			enableDragDrop: true,
			maxFavorites: 50,
			showStatistics: true,
			enableGroups: false,
			...config
		};
	}

	render(): HTMLElement {
		this.pointerDragCleanup?.();
		this.pointerDragCleanup = null;
		this.container.empty();
		this.container.addClass('favorites-component');

		const wrapper = this.container.createDiv('favorites-wrapper');

		const header = wrapper.createDiv('favorites-header');
		header.createEl('h3', { text: '收藏' });

		if (this.config.showStatistics) {
			const stats = header.createDiv('favorites-stats');
			this.updateStatistics(stats);
		}

		this.favoritesList = wrapper.createDiv('favorites-list');
		this.setupDragDrop();

		this.refresh();

		return this.container;
	}

	private updateStatistics(statsEl: HTMLElement): void {
		const statistics = this.favoritesManager.getStatistics();
		statsEl.innerHTML = `
			<span class="stat-item">
				<span class="stat-value">${statistics.total}</span>
				<span class="stat-label">${t('favorites.totalFavorites')}</span>
			</span>
			${statistics.recentlyAdded > 0 ? `
				<span class="stat-item recent">
					<span class="stat-value">+${statistics.recentlyAdded}</span>
					<span class="stat-label">${t('favorites.recentAdded')}</span>
				</span>
			` : ''}
		`;
	}

	refresh(): void {
		if (!this.favoritesList) return;

		this.favoritesList.empty();
		const favorites = this.favoritesManager.getFavorites();

		if (favorites.length === 0) {
			this.renderEmptyState();
			return;
		}

		favorites.forEach((favorite, index) => {
			const item = this.renderFavoriteItem(favorite, index);
			this.favoritesList?.appendChild(item);
		});
	}

	private renderEmptyState(): void {
		if (!this.favoritesList) return;

		this.favoritesList.innerHTML = `
			<div class="favorites-empty">
				<div class="empty-icon">⭐</div>
				<p class="empty-text">${t('favorites.noFavorites')}</p>
				<p class="empty-hint">${t('card.addToFavorites')}</p>
			</div>
		`;
	}

	private renderFavoriteItem(favorite: FavoriteItem, index: number): HTMLElement {
		const item = createDiv();
		item.className = 'favorite-item';
		item.setAttribute('data-card-id', favorite.cardId);
		item.setAttribute('data-order', favorite.order.toString());
		item.setAttribute('draggable', this.config.enableDragDrop ? 'true' : 'false');

		const dragHandle = item.createDiv('favorite-drag-handle');
		dragHandle.innerHTML = `
			<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
				<circle cx="9" cy="5" r="1"></circle>
				<circle cx="9" cy="12" r="1"></circle>
				<circle cx="9" cy="19" r="1"></circle>
				<circle cx="15" cy="5" r="1"></circle>
				<circle cx="15" cy="12" r="1"></circle>
				<circle cx="15" cy="19" r="1"></circle>
			</svg>
		`;

		const content = item.createDiv('favorite-content');
		const icon = content.createDiv('favorite-icon');
		icon.innerHTML = '⭐';

		const info = content.createDiv('favorite-info');
		info.createDiv({
			text: favorite.cardTitle,
			cls: 'favorite-title'
		});

		const meta = info.createDiv('favorite-meta');
		this.formatTimestamp(favorite.lastAccessed, meta);

		const actions = item.createDiv('favorite-actions');

		const locateBtn = actions.createEl('button', {
			cls: 'action-btn locate-btn',
			title: t('favorites.goToCard')
		});
		locateBtn.innerHTML = `
			<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
				<circle cx="12" cy="12" r="10"></circle>
				<line x1="12" y1="8" x2="12" y2="16"></line>
				<line x1="8" y1="12" x2="16" y2="12"></line>
			</svg>
		`;
		locateBtn.addEventListener('click', (e) => {
			e.stopPropagation();
			this.callbacks.onLocateCard(favorite.cardId);
			void this.favoritesManager.updateFavoriteAccess(favorite.cardId);
		});

		const removeBtn = actions.createEl('button', {
			cls: 'action-btn remove-btn',
			title: t('favorites.removeFromFavorites')
		});
		removeBtn.innerHTML = `
			<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
				<line x1="18" y1="6" x2="6" y2="18"></line>
				<line x1="6" y1="6" x2="18" y2="18"></line>
			</svg>
		`;
		removeBtn.addEventListener('click', (e) => {
			e.stopPropagation();
			void this.removeItem(favorite.cardId, item);
		});

		item.addEventListener('click', () => {
			this.callbacks.onLocateCard(favorite.cardId);
			void this.favoritesManager.updateFavoriteAccess(favorite.cardId);
		});

		item.addEventListener('contextmenu', (e) => {
			e.preventDefault();
			this.showContextMenu(e, favorite);
		});

		return item;
	}

	private formatTimestamp(timestamp: number, element: HTMLElement): void {
		const now = Date.now();
		const diff = now - timestamp;
		const minutes = Math.floor(diff / 60000);
		const hours = Math.floor(diff / 3600000);
		const days = Math.floor(diff / 86400000);

		let timeText = '';
		if (minutes < 1) {
			timeText = 'Just now';
		} else if (minutes < 60) {
			timeText = `${minutes}m ago`;
		} else if (hours < 24) {
			timeText = `${hours}h ago`;
		} else {
			timeText = `${days}d ago`;
		}

		element.textContent = timeText;
	}

	private setupDragDrop(): void {
		if (!this.favoritesList || !this.config.enableDragDrop) return;

		this.favoritesList.addEventListener('dragstart', this.handleDragStart.bind(this));
		this.favoritesList.addEventListener('dragover', this.handleDragOver.bind(this));
		this.favoritesList.addEventListener('drop', this.handleDrop.bind(this));
		this.favoritesList.addEventListener('dragend', this.handleDragEnd.bind(this));
		this.pointerDragCleanup = setupPointerDrag({
			container: this.favoritesList,
			itemSelector: '.favorite-item[data-card-id]',
			handleSelector: '.favorite-drag-handle',
			getDropPosition: ({ target, clientY }) => {
				const rect = target.getBoundingClientRect();
				return clientY >= rect.top + rect.height / 2 ? 'after' : 'before';
			},
			onDrop: ({ source, target, position }) => {
				if (!target) return;
				if (position === 'after') target.after(source);
				else target.before(source);
				const cardIds = Array.from(
					this.favoritesList?.querySelectorAll<HTMLElement>('.favorite-item[data-card-id]') ?? [],
				).map((item) => item.dataset.cardId).filter((id): id is string => Boolean(id));
				if (cardIds.length > 0) {
					void this.favoritesManager.reorderFavorites(cardIds);
					this.callbacks.onReorderFavorites(cardIds);
					this.refresh();
				}
			},
		});
	}

	private handleDragStart(e: Event): void {
		const event = e as DragEvent;
		const target = event.target as HTMLElement;
		
		if (!target.classList.contains('favorite-item')) return;

		this.isDragging = true;
		this.draggedItem = target;
		target.classList.add('dragging');

		if (event.dataTransfer) {
			event.dataTransfer.effectAllowed = 'move';
			event.dataTransfer.setData('text/html', target.outerHTML);
		}
	}

	private handleDragOver(e: Event): void {
		const event = e as DragEvent;
		event.preventDefault();

		if (!this.isDragging || !this.favoritesList) return;

		const target = event.target as HTMLElement;
		const item = target.closest('.favorite-item') as HTMLElement;

		if (!item || item === this.draggedItem) return;

		const rect = item.getBoundingClientRect();
		const next = (event.clientY - rect.top) / (rect.bottom - rect.top) > 0.5;

		if (next) {
			item.parentNode?.insertBefore(this.draggedItem!, item.nextSibling);
		} else {
			item.parentNode?.insertBefore(this.draggedItem!, item);
		}
	}

	private handleDrop(e: Event): void {
		const event = e as DragEvent;
		event.preventDefault();
		event.stopPropagation();

		if (!this.favoritesList) return;

		const newOrder = Array.from(this.favoritesList.querySelectorAll('.favorite-item'))
			.map(item => item.getAttribute('data-card-id'))
			.filter((id): id is string => id !== null);

		if (newOrder.length > 0) {
			void this.favoritesManager.reorderFavorites(newOrder);
			this.callbacks.onReorderFavorites(newOrder);
		}
	}

	private handleDragEnd(e: Event): void {
		this.isDragging = false;
		
		if (this.draggedItem) {
			this.draggedItem.classList.remove('dragging');
			this.draggedItem = null;
		}

		this.refresh();
	}

	private async removeItem(cardId: string, item: HTMLElement): Promise<void> {
		item.classList.add('removing');
		
		await new Promise(resolve => window.setTimeout(resolve, 200));
		
		await this.favoritesManager.removeFavorite(cardId);
		this.callbacks.onRemoveFavorite(cardId);
		
		this.refresh();
	}

	private showContextMenu(event: MouseEvent, favorite: FavoriteItem): void {
		this.hideContextMenu();
		const menu = createDiv();
		menu.className = 'favorites-context-menu';
		menu.setAttribute('role', 'menu');
		menu.style.position = 'absolute';
		menu.style.left = `${event.pageX}px`;
		menu.style.top = `${event.pageY}px`;

		const actions = [
			{
				label: t('favorites.goToCard'),
				icon: '📍',
				action: () => {
					this.callbacks.onLocateCard(favorite.cardId);
					void this.favoritesManager.updateFavoriteAccess(favorite.cardId);
				}
			},
			{
				label: t('favorites.removeFromFavorites'),
				icon: '🗑️',
				action: () => {
					void this.favoritesManager.removeFavorite(favorite.cardId);
					this.callbacks.onRemoveFavorite(favorite.cardId);
					this.refresh();
				}
			}
		];

		actions.forEach(actionConfig => {
			const menuItem = menu.createDiv('context-menu-item');
			menuItem.setAttribute('role', 'menuitem');
			menuItem.tabIndex = 0;
			menuItem.createSpan({ cls: 'menu-icon', text: actionConfig.icon });
			menuItem.appendText(actionConfig.label);
			menuItem.addEventListener('click', () => {
				actionConfig.action();
				this.hideContextMenu();
			});
			menuItem.addEventListener('keydown', (keyboardEvent) => {
				if (keyboardEvent.key === 'Enter' || keyboardEvent.key === ' ') {
					keyboardEvent.preventDefault();
					menuItem.click();
				}
			});
		});

		document.body.appendChild(menu);
		menu.addEventListener('keydown', (keyboardEvent) => {
			if (keyboardEvent.key === 'Escape') {
				keyboardEvent.preventDefault();
				this.hideContextMenu();
			}
		});
		menu.querySelector<HTMLElement>('[role="menuitem"]')?.focus();

		window.setTimeout(() => {
			document.addEventListener('click', this.hideContextMenu, { once: true });
		}, 0);
	}

	private hideContextMenu = (): void => {
		const existingMenu = document.querySelector('.favorites-context-menu');
		if (existingMenu) {
			existingMenu.remove();
		}
	};

	locateCard(cardId: string): void {
		const item = this.favoritesList?.querySelector(`[data-card-id="${cardId}"]`);
		if (item) {
			item.classList.add('highlighted');
			item.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
			
			window.setTimeout(() => {
				item.classList.remove('highlighted');
			}, 2000);
		}
	}

	updateFavoriteCard(cardId: string, newTitle: string): void {
		this.favoritesManager.updateFavoriteTitle(cardId, newTitle);
		this.refresh();
	}

	destroy(): void {
		this.pointerDragCleanup?.();
		this.pointerDragCleanup = null;
		this.container.empty();
		this.favoritesList = null;
		this.draggedItem = null;
		this.dragPlaceholder = null;
	}
}
