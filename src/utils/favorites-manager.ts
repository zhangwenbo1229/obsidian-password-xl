import { FavoriteItem, FavoritesData, PasswordCard } from '../types';

export class FavoritesManager {
	private favorites: Map<string, FavoriteItem> = new Map();
	private storageKey = 'password-card-favorites';
	private version = '1.0';
	private maxOrder = 0;

	constructor() {
		this.loadFavorites();
	}

	async loadFavorites(): Promise<void> {
		try {
			const storedData = localStorage.getItem(this.storageKey);
			if (storedData) {
				const data: FavoritesData = JSON.parse(storedData);
				this.favorites.clear();
				this.maxOrder = 0;

				data.items.forEach(item => {
					this.favorites.set(item.cardId, item);
					if (item.order > this.maxOrder) {
						this.maxOrder = item.order;
					}
				});
			}
		} catch (error) {
			console.error('Failed to load favorites:', error);
			this.favorites.clear();
		}
	}

	async saveFavorites(): Promise<void> {
		try {
			const data: FavoritesData = {
				items: Array.from(this.favorites.values()),
				version: this.version,
				lastUpdated: Date.now()
			};
			localStorage.setItem(this.storageKey, JSON.stringify(data));
		} catch (error) {
			console.error('Failed to save favorites:', error);
		}
	}

	isFavorite(cardId: string): boolean {
		return this.favorites.has(cardId);
	}

	async addFavorite(card: PasswordCard): Promise<void> {
		if (this.favorites.has(card.id)) {
			return;
		}

		const favoriteItem: FavoriteItem = {
			cardId: card.id,
			cardTitle: card.title,
			order: ++this.maxOrder,
			addedAt: Date.now(),
			lastAccessed: Date.now()
		};

		this.favorites.set(card.id, favoriteItem);
		await this.saveFavorites();
	}

	async removeFavorite(cardId: string): Promise<void> {
		if (this.favorites.delete(cardId)) {
			await this.saveFavorites();
		}
	}

	async toggleFavorite(card: PasswordCard): Promise<boolean> {
		if (this.isFavorite(card.id)) {
			await this.removeFavorite(card.id);
			return false;
		} else {
			await this.addFavorite(card);
			return true;
		}
	}

	async updateFavoriteAccess(cardId: string): Promise<void> {
		const favorite = this.favorites.get(cardId);
		if (favorite) {
			favorite.lastAccessed = Date.now();
			await this.saveFavorites();
		}
	}

	async reorderFavorites(cardIds: string[]): Promise<void> {
		cardIds.forEach((cardId, index) => {
			const favorite = this.favorites.get(cardId);
			if (favorite) {
				favorite.order = index + 1;
			}
		});
		this.maxOrder = cardIds.length;
		await this.saveFavorites();
	}

	async clearAllFavorites(): Promise<void> {
		this.favorites.clear();
		this.maxOrder = 0;
		await this.saveFavorites();
	}

	getFavorites(): FavoriteItem[] {
		return Array.from(this.favorites.values())
			.sort((a, b) => a.order - b.order);
	}

	getFavoriteCount(): number {
		return this.favorites.size;
	}

	getFavoriteById(cardId: string): FavoriteItem | undefined {
		return this.favorites.get(cardId);
	}

	async removeMultipleFavorites(cardIds: string[]): Promise<void> {
		cardIds.forEach(cardId => this.favorites.delete(cardId));
		await this.saveFavorites();
	}

	updateFavoriteTitle(cardId: string, newTitle: string): void {
		const favorite = this.favorites.get(cardId);
		if (favorite) {
			favorite.cardTitle = newTitle;
			this.saveFavorites();
		}
	}

	exportFavorites(): string {
		const data: FavoritesData = {
			items: this.getFavorites(),
			version: this.version,
			lastUpdated: Date.now()
		};
		return JSON.stringify(data, null, 2);
	}

	async importFavorites(jsonData: string): Promise<boolean> {
		try {
			const data: FavoritesData = JSON.parse(jsonData);
			
			if (!data.items || !Array.isArray(data.items)) {
				return false;
			}

			this.favorites.clear();
			this.maxOrder = 0;

			data.items.forEach(item => {
				this.favorites.set(item.cardId, item);
				if (item.order > this.maxOrder) {
					this.maxOrder = item.order;
				}
			});

			await this.saveFavorites();
			return true;
		} catch (error) {
			console.error('Failed to import favorites:', error);
			return false;
		}
	}

	getStatistics(): { total: number; recentlyAdded: number; recentlyAccessed: number } {
		const now = Date.now();
		const oneDayAgo = now - (24 * 60 * 60 * 1000);

		const favorites = this.getFavorites();
		const recentlyAdded = favorites.filter(f => f.addedAt > oneDayAgo).length;
		const recentlyAccessed = favorites.filter(f => f.lastAccessed > oneDayAgo).length;

		return {
			total: favorites.length,
			recentlyAdded,
			recentlyAccessed
		};
	}
}