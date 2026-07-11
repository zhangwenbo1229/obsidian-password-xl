import { PasswordCard } from '../types';

export interface SearchOptions {
	caseSensitive?: boolean;
	wholeWord?: boolean;
	regex?: boolean;
	regexMode?: boolean;
	searchMode?: 'contains' | 'exact' | 'fuzzy';
}

export interface SearchResult {
	card: PasswordCard;
	matches: SearchMatch[];
	score: number;
}

export interface SearchMatch {
	field: string;
	value: string;
	indices: number[][];
	highlightedValue: string;
}

export interface SearchStats {
	totalCards: number;
	matchedCards: number;
	searchTime: number;
	averageScore: number;
}

export class SearchEngine {
	private static readonly SEARCH_FIELDS = [
		'title',
		'username',
		'url', 
		'email',
		'notes',
		'tags',
		'customFields',
		'storagePathName',
		'sourcePath'
	];

	private static readonly FIELD_WEIGHTS = {
		title: 3.0,
		username: 2.0,
		url: 1.5,
		email: 1.5,
		notes: 1.0,
		tags: 1.2,
		customFields: 1.0,
		storagePathName: 1.4,
		sourcePath: 0.8
	};

	static search(cards: PasswordCard[], query: string, options: SearchOptions = {}): SearchResult[] {
		if (!query.trim()) {
			return cards.map(card => ({
				card,
				matches: [],
				score: 0
			}));
		}

		const searchOptions: Required<SearchOptions> = {
			caseSensitive: false,
			wholeWord: false,
			regex: false,
			regexMode: false,
			searchMode: 'contains',
			...options
		};

		const results: SearchResult[] = [];

		for (const card of cards) {
			const matches = this.searchCard(card, query, searchOptions);
			if (matches.length > 0) {
				const score = this.calculateScore(matches, card);
				results.push({
					card,
					matches,
					score
				});
			}
		}

		const sortedResults = results.sort((a, b) => b.score - a.score);
		
		return sortedResults;
	}

	static searchWithStats(cards: PasswordCard[], query: string, options: SearchOptions = {}): {
		results: SearchResult[];
		stats: SearchStats;
	} {
		const startTime = performance.now();
		const results = this.search(cards, query, options);
		const searchTime = performance.now() - startTime;

		const stats: SearchStats = {
			totalCards: cards.length,
			matchedCards: results.length,
			searchTime,
			averageScore: results.length > 0 
				? results.reduce((sum, r) => sum + r.score, 0) / results.length 
				: 0
		};

		return { results, stats };
	}

	private static searchCard(card: PasswordCard, query: string, options: Required<SearchOptions>): SearchMatch[] {
		const matches: SearchMatch[] = [];

		for (const field of this.SEARCH_FIELDS) {
			const value = this.getFieldValue(card, field);
			if (!value) continue;

			const fieldMatches = this.searchInField(field, value, query, options);
			matches.push(...fieldMatches);
		}

		return matches;
	}

	private static getFieldValue(card: PasswordCard, field: string): string {
		switch (field) {
			case 'title':
				return card.title ?? '';
			case 'username':
				return card.username ?? '';
			case 'url':
				return card.url ?? '';
			case 'email':
				return card.email ?? '';
			case 'notes':
				return card.notes ?? '';
			case 'tags':
				return card.tags?.join(' ') ?? '';
			case 'customFields':
				return Object.entries(card.customFields ?? {})
					.map(([name, content]) => `${name}: ${content ?? ''}`)
					.join(' ');
			case 'storagePathName':
				return card.storagePathName ?? '';
			case 'sourcePath':
				return card.sourcePath ?? '';
			default:
				return '';
		}
	}

	private static searchInField(field: string, value: string, query: string, options: Required<SearchOptions>): SearchMatch[] {
		const matches: SearchMatch[] = [];
		const searchValue = options.caseSensitive ? value : value.toLowerCase();
		const searchQuery = options.caseSensitive ? query : query.toLowerCase();

		try {
			if (options.regex) {
				const regex = new RegExp(searchQuery, options.caseSensitive ? 'g' : 'gi');
				const matchIndices = this.findRegexMatches(searchValue, regex);
				if (matchIndices.length > 0) {
					matches.push({
						field,
						value,
						indices: matchIndices,
						highlightedValue: this.highlightMatches(value, matchIndices)
					});
				}
			} else if (options.searchMode === 'exact') {
				if (searchValue === searchQuery) {
					matches.push({
						field,
						value,
						indices: [[0, searchQuery.length - 1]],
						highlightedValue: this.highlightEntireText(value)
					});
				}
			} else if (options.searchMode === 'fuzzy') {
				const fuzzyMatches = this.fuzzyMatch(searchValue, searchQuery);
				if (fuzzyMatches.length > 0) {
					matches.push({
						field,
						value,
						indices: fuzzyMatches,
						highlightedValue: this.highlightMatches(value, fuzzyMatches)
					});
				}
			} else {
				const containsMatches = this.findContainsMatches(searchValue, searchQuery, options.wholeWord);
				if (containsMatches.length > 0) {
					matches.push({
						field,
						value,
						indices: containsMatches,
						highlightedValue: this.highlightMatches(value, containsMatches)
					});
				}
			}
		} catch (error) {
			console.warn(`Search error in field ${field}:`, error);
		}

		return matches;
	}

	private static findContainsMatches(text: string, query: string, wholeWord: boolean): number[][] {
		const matches: number[][] = [];
		let index = 0;

		while (index < text.length) {
			const foundIndex = text.indexOf(query, index);
			if (foundIndex === -1) break;

			if (wholeWord) {
				const beforeChar = foundIndex > 0 ? text[foundIndex - 1]! : ' ';
				const afterChar = foundIndex + query.length < text.length ? text[foundIndex + query.length]! : ' ';
				
				if (this.isWordBoundary(beforeChar) && this.isWordBoundary(afterChar)) {
					matches.push([foundIndex, foundIndex + query.length - 1]);
				}
			} else {
				matches.push([foundIndex, foundIndex + query.length - 1]);
			}

			index = foundIndex + query.length;
		}

		return matches;
	}

	private static findRegexMatches(text: string, regex: RegExp): number[][] {
		const matches: number[][] = [];
		let match;

		while ((match = regex.exec(text)) !== null) {
			if (match.index !== undefined) {
				matches.push([match.index, match.index + match[0].length - 1]);
			}
		}

		return matches;
	}

	private static fuzzyMatch(text: string, query: string): number[][] {
		const matches: number[][] = [];
		const queryLength = query.length;
		const textLength = text.length;

		if (queryLength > textLength) return matches;

		for (let i = 0; i <= textLength - queryLength; i++) {
			const matchedIndices: number[] = [];
			let queryIndex = 0;

			for (let j = i; j < textLength && queryIndex < queryLength; j++) {
				if (text[j] === query[queryIndex]) {
					matchedIndices.push(j);
					queryIndex++;
				}
			}

			if (queryIndex === queryLength && matchedIndices.length > 0) {
				matches.push([matchedIndices[0]!, matchedIndices[matchedIndices.length - 1]!]);
			}
		}

		return matches;
	}

	private static calculateScore(matches: SearchMatch[], card: PasswordCard): number {
		let totalScore = 0;

		for (const match of matches) {
			const weight = this.FIELD_WEIGHTS[match.field as keyof typeof this.FIELD_WEIGHTS] || 1.0;
			const matchLength = match.indices.reduce((sum, [start, end]) => {
				const safeStart = start ?? 0;
				const safeEnd = end ?? 0;
				return sum + (safeEnd - safeStart + 1);
			}, 0);
			const matchCount = match.indices.length;
			
			totalScore += weight * matchCount * (1 + matchLength * 0.1);
		}

		const boostFactor = this.calculateBoostFactor(card);
		totalScore *= boostFactor;

		return Math.round(totalScore * 100) / 100;
	}

	private static calculateBoostFactor(card: PasswordCard): number {
		let boostFactor = 1.0;

		if (card.tags && card.tags.length > 0) {
			boostFactor += 0.1;
		}

		if (card.username) {
			boostFactor += 0.05;
		}

		const daysSinceUpdate = (Date.now() - card.updatedAt) / (1000 * 60 * 60 * 24);
		if (daysSinceUpdate < 30) {
			boostFactor += 0.1;
		}

		return Math.min(boostFactor, 2.0);
	}

	private static highlightMatches(text: string, indices: number[][]): string {
		if (indices.length === 0) return text;

		const sortedIndices = [...indices].sort((a, b) => (a[0] ?? 0) - (b[0] ?? 0));
		let result = '';
		let lastIndex = 0;

		for (const [start, end] of sortedIndices) {
			const safeStart = start ?? 0;
			const safeEnd = end ?? (text.length - 1);
			result += text.substring(lastIndex, safeStart);
			result += `<mark class="search-highlight">${text.substring(safeStart, safeEnd + 1)}</mark>`;
			lastIndex = safeEnd + 1;
		}

		result += text.substring(lastIndex);
		return result;
	}

	private static highlightEntireText(text: string): string {
		return `<mark class="search-highlight">${text}</mark>`;
	}

	private static isWordBoundary(char: string): boolean {
		return /[\s\u2000-\u200F\u2028-\u202F\u205F\u3000]/.test(char);
	}

	static escapeRegex(text: string): string {
		return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	}

	static validateRegex(pattern: string): boolean {
		try {
			new RegExp(pattern);
			return true;
		} catch {
			return false;
		}
	}
}

export class DebouncedSearch {
	private debounceTimer: number | null = null;
	private lastSearchTime = 0;
	private cache: Map<string, SearchResult[]> = new Map();
	private cacheSize = 50;

	constructor(private debounceMs = 300) {}

	search(cards: PasswordCard[], query: string, options?: SearchOptions): SearchResult[] {
		if (this.debounceTimer !== null) {
			window.clearTimeout(this.debounceTimer);
		}

		const cacheKey = this.getCacheKey(query, options);
		if (this.cache.has(cacheKey)) {
			return this.cache.get(cacheKey)!;
		}

		return new Promise((resolve) => {
			this.debounceTimer = window.setTimeout(() => {
				const results = SearchEngine.search(cards, query, options);
				this.updateCache(cacheKey, results);
				resolve(results);
				this.debounceTimer = null;
			}, this.debounceMs);
		}) as unknown as SearchResult[];
	}

	searchImmediate(cards: PasswordCard[], query: string, options?: SearchOptions): SearchResult[] {
		const cacheKey = this.getCacheKey(query, options);
		if (this.cache.has(cacheKey)) {
			return this.cache.get(cacheKey)!;
		}

		const results = SearchEngine.search(cards, query, options);
		this.updateCache(cacheKey, results);
		return results;
	}

	private getCacheKey(query: string, options?: SearchOptions): string {
		const optionsStr = JSON.stringify(options || {});
		return `${query}:${optionsStr}`;
	}

	private updateCache(key: string, results: SearchResult[]) {
		if (this.cache.size >= this.cacheSize) {
			const firstKey = this.cache.keys().next().value;
			if (firstKey) {
				this.cache.delete(firstKey);
			}
		}
		this.cache.set(key, results);
	}

	clearCache() {
		this.cache.clear();
	}

	setDebounceTime(ms: number) {
		this.debounceMs = ms;
	}

	destroy() {
		if (this.debounceTimer !== null) {
			window.clearTimeout(this.debounceTimer);
		}
		this.cache.clear();
	}
}
