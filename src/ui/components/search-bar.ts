import { SearchEngine, SearchOptions, SearchResult, SearchStats } from '../../utils/search-engine';
import { PerformanceOptimizer } from '../../utils/performance-optimizer';
import { t } from '../../utils/i18n';
import { PasswordCard } from '../../types';

export interface SearchBarConfig {
	placeholder?: string;
	debounceTime?: number;
	showResultsCount?: boolean;
	showShortcuts?: boolean;
	enableShortcuts?: boolean;
	caseSensitive?: boolean;
	wholeWord?: boolean;
	regexMode?: boolean;
	searchMode?: 'contains' | 'exact' | 'fuzzy';
}

export interface SearchBarEvents {
	onSearch: (results: SearchResult[], stats: SearchStats) => void;
	onClear: () => void;
	onQueryChange?: (query: string) => void;
	onFocus?: () => void;
	onBlur?: () => void;
}

export class SearchBarComponent {
	private container: HTMLElement;
	private searchInput!: HTMLInputElement;
	private clearButton: HTMLButtonElement | null = null;
	private resultsIndicator: HTMLElement | null = null;
	private currentQuery = '';
	private documentKeydownHandler: ((event: KeyboardEvent) => void) | null = null;
	
	private config: Required<SearchBarConfig>;
	private events: SearchBarEvents;
	private options: SearchOptions = {};

	constructor(
		container: HTMLElement,
		events: SearchBarEvents,
		config: SearchBarConfig = {}
	) {
		this.container = container;
		this.events = events;
		this.config = {
			placeholder: t('search.placeholder'),
			debounceTime: 300,
			showResultsCount: true,
			showShortcuts: true,
			enableShortcuts: true,
			caseSensitive: false,
			wholeWord: false,
			regexMode: false,
			searchMode: 'contains',
			...config
		};

		this.options = {
			caseSensitive: this.config.caseSensitive,
			wholeWord: this.config.wholeWord,
			regex: false,
			regexMode: this.config.regexMode,
			searchMode: this.config.searchMode
		};

		this.render();
		this.setupEventListeners();
		this.setupShortcuts();
	}

	private render() {
		this.container.className = 'search-bar-container';
		
		const searchBarWrapper = this.container.createDiv('search-bar-wrapper');
		
		const searchIcon = searchBarWrapper.createDiv('search-icon');
		searchIcon.innerHTML = `
			<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
				<circle cx="11" cy="11" r="8"></circle>
				<path d="m21 21-4.35-4.35"></path>
			</svg>
		`;

		this.searchInput = searchBarWrapper.createEl('input', {
			type: 'text',
			placeholder: this.config.placeholder,
			cls: 'search-bar-input'
		});
		this.searchInput.setAttribute('aria-label', t('search.placeholder'));

		this.clearButton = searchBarWrapper.createEl('button', {
			cls: 'search-clear-button'
		});
		this.clearButton.innerHTML = `
			<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
				<line x1="18" y1="6" x2="6" y2="18"></line>
				<line x1="6" y1="6" x2="18" y2="18"></line>
			</svg>
		`;
		this.clearButton.setAttribute('aria-label', t('search.clearSearch'));
		this.clearButton.addClass('password-xl-hidden');

		if (this.config.showResultsCount) {
			const searchActions = this.container.createDiv('search-actions');
			this.resultsIndicator = searchActions.createDiv('search-results-indicator');
			this.resultsIndicator.textContent = t('search.searchIn');
		}

	}

	private setupEventListeners() {
		this.searchInput.addEventListener('input', (e) => {
			const query = (e.target as HTMLInputElement).value;
			this.handleSearchInput(query);
		});

		this.searchInput.addEventListener('keydown', (e) => {
			if (e.key === 'Escape') {
				this.clearSearch();
			}
		});

		this.searchInput.addEventListener('focus', () => {
			this.events.onFocus?.();
		});

		this.searchInput.addEventListener('blur', () => {
			this.events.onBlur?.();
		});

		this.clearButton?.addEventListener('click', () => {
			this.clearSearch();
		});

	}

	private setupShortcuts() {
		if (!this.config.enableShortcuts) return;

		this.documentKeydownHandler = (e) => {
			if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
				e.preventDefault();
				this.focus();
			}
		};
		document.addEventListener('keydown', this.documentKeydownHandler);
	}

	private handleSearchInput(query: string) {
		this.currentQuery = query;
		
		if (this.clearButton) {
			this.clearButton.toggleClass('password-xl-hidden', query.length === 0);
		}

		if (query.trim().length === 0) {
			this.updateResultsIndicator(0, 0);
			this.events.onClear();
			return;
		}

		if (this.resultsIndicator) {
			this.resultsIndicator.textContent = 'Searching...';
		}

		this.events.onQueryChange?.(query);
	}

	public performSearch(cards: PasswordCard[]) {
		if (this.currentQuery.trim().length === 0) {
			this.events.onClear();
			return;
		}

		const { results, stats } = PerformanceOptimizer.measureSearchTime(() => {
			return SearchEngine.searchWithStats(cards, this.currentQuery, this.options);
		});
		
		this.updateResultsIndicator(stats.matchedCards, stats.totalCards);
		this.events.onSearch(results, stats);
	}

	private updateResultsIndicator(matched: number, total: number) {
		if (!this.resultsIndicator) return;

		if (this.currentQuery.trim().length === 0) {
			this.resultsIndicator.textContent = t('search.searchIn');
			this.resultsIndicator.className = 'search-results-indicator';
		} else if (matched === 0) {
			this.resultsIndicator.textContent = t('search.noResults');
			this.resultsIndicator.className = 'search-results-indicator no-results';
		} else {
			this.resultsIndicator.textContent = `${t('search.matches')} ${matched} ${t('search.searchIn')} ${total}`;
			this.resultsIndicator.className = 'search-results-indicator has-results';
		}
	}

	public focus() {
		this.searchInput.focus();
		this.searchInput.select();
	}

	public clear() {
		this.searchInput.value = '';
		this.currentQuery = '';
		if (this.clearButton) {
			this.clearButton.addClass('password-xl-hidden');
		}
		this.updateResultsIndicator(0, 0);
		this.events.onClear();
	}

	private clearSearch() {
		this.clear();
	}

	public getQuery(): string {
		return this.currentQuery;
	}

	public setQuery(query: string) {
		this.searchInput.value = query;
		this.handleSearchInput(query);
	}

	public destroy() {
		if (this.documentKeydownHandler) {
			document.removeEventListener('keydown', this.documentKeydownHandler);
			this.documentKeydownHandler = null;
		}
		
		if (this.container.parentNode) {
			this.container.parentNode.removeChild(this.container);
		}
	}

	public getElement(): HTMLElement {
		return this.container;
	}

	public getInput(): HTMLInputElement {
		return this.searchInput;
	}

	public isLoading(): boolean {
		return this.resultsIndicator?.textContent === 'Searching...';
	}

	public updateConfig(config: Partial<SearchBarConfig>) {
		Object.assign(this.config, config);
		
		if (config.placeholder) {
			this.searchInput.placeholder = config.placeholder;
		}
	}
}
