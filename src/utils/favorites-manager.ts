import { FavoriteItem, FavoritesData, PasswordCard } from '../types';

export class FavoritesManager {
	private favorites: Map<string, FavoriteItem> = new Map();
	private version = '1.0';
	private maxOrder = 0;
	private onChange?: (data: FavoritesData) => void;

	constructor(initialData?: FavoritesData, onChange?: (data: FavoritesData) => void) {
		this.onChange = onChange;
		this.loadFavorites(initialData);
	}

	loadFavorites(initialData?: FavoritesData): void {
		try {
			let data = initialData;
			if (data && Array.isArray(data.items)) {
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
			this.onChange?.(data);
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

	async reconcileCards(cards: PasswordCard[]): Promise<void> {
		const cardsById = new Map(cards.map((card) => [card.id, card]));
		const usedCardIds = new Set<string>();
		let changed = false;

		for (const favorite of this.getFavorites()) {
			const currentCard = cardsById.get(favorite.cardId);
			if (currentCard?.title === favorite.cardTitle && !usedCardIds.has(currentCard.id)) {
				usedCardIds.add(currentCard.id);
				continue;
			}

			const matchingCard = cards.find(
				(card) => card.title === favorite.cardTitle && !usedCardIds.has(card.id),
			);
			this.favorites.delete(favorite.cardId);
			changed = true;

			if (matchingCard) {
				favorite.cardId = matchingCard.id;
				this.favorites.set(matchingCard.id, favorite);
				usedCardIds.add(matchingCard.id);
			}
		}

		if (changed) {
			await this.saveFavorites();
		}
	}

	async removeMultipleFavorites(cardIds: string[]): Promise<void> {
		cardIds.forEach(cardId => this.favorites.delete(cardId));
		await this.saveFavorites();
	}

	updateFavoriteTitle(cardId: string, newTitle: string): void {
		const favorite = this.favorites.get(cardId);
		if (favorite) {
			favorite.cardTitle = newTitle;
			void this.saveFavorites();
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
			const parsed: unknown = JSON.parse(jsonData);
			if (typeof parsed !== 'object' || parsed === null) return false;
			const data = parsed as Partial<FavoritesData>;
			if (!Array.isArray(data.items)) {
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
