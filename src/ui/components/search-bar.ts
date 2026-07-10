import { SearchEngine, DebouncedSearch, SearchOptions, SearchResult, SearchStats } from '../../utils/search-engine';
import { PerformanceOptimizer } from '../../utils/performance-optimizer';
import { t } from '../../utils/i18n';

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
	onFocus?: () => void;
	onBlur?: () => void;
}

export class SearchBarComponent {
	private container: HTMLElement;
	private searchInput!: HTMLInputElement;
	private clearButton: HTMLButtonElement | null = null;
	private resultsIndicator: HTMLElement | null = null;
	private optionsButton: HTMLButtonElement | null = null;
	private optionsPanel: HTMLElement | null = null;
	private debouncedSearch: DebouncedSearch;
	private currentQuery = '';
	private isOptionsVisible = false;
	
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

		this.debouncedSearch = new DebouncedSearch(this.config.debounceTime);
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
		this.clearButton.style.display = 'none';

		this.optionsButton = searchBarWrapper.createEl('button', {
			cls: 'search-options-button'
		});
		this.optionsButton.innerHTML = `
			<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
				<circle cx="12" cy="12" r="1"></circle>
				<circle cx="12" cy="5" r="1"></circle>
				<circle cx="12" cy="19" r="1"></circle>
			</svg>
		`;
		this.optionsButton.setAttribute('aria-label', t('search.advancedSearch'));

		const searchActions = this.container.createDiv('search-actions');
		
		if (this.config.showResultsCount) {
			this.resultsIndicator = searchActions.createDiv('search-results-indicator');
			this.resultsIndicator.textContent = t('search.searchIn');
		}

		if (this.config.showShortcuts && this.config.enableShortcuts) {
			const shortcutsHint = searchActions.createDiv('search-shortcuts');
			shortcutsHint.innerHTML = `
				<span class="shortcut-key">Ctrl</span>
				<span class="shortcut-key">F</span>
				<span class="shortcut-text">to focus</span>
			`;
		}

		this.renderOptionsPanel();
	}

	private renderOptionsPanel() {
		this.optionsPanel = this.container.createDiv('search-options-panel');
		this.optionsPanel.style.display = 'none';

		const searchModes = this.optionsPanel.createDiv('search-option-group');
		searchModes.innerHTML = `<div class="search-option-label">${t('search.advancedSearch')}</div>`;
		
		const modes = [
			{ value: 'contains', label: t('search.searchIn') },
			{ value: 'exact', label: t('common.search') },
			{ value: 'fuzzy', label: t('search.searchIn') }
		];

		modes.forEach(mode => {
			const modeButton = searchModes.createEl('button', {
				cls: `search-mode-btn ${this.options.searchMode === mode.value ? 'active' : ''}`,
				text: mode.label
			});
			modeButton.addEventListener('click', () => this.setSearchMode(mode.value as any));
		});

		const searchOptions = this.optionsPanel.createDiv('search-option-group');
		searchOptions.innerHTML = `<div class="search-option-label">${t('search.advancedSearch')}</div>`;

		const caseSensitiveOption = this.createSearchOption(searchOptions, t('search.caseSensitive'), this.options.caseSensitive ?? false);
		caseSensitiveOption.addEventListener('change', (e) => {
			this.setCaseSensitive((e.target as HTMLInputElement).checked);
		});

		const wholeWordOption = this.createSearchOption(searchOptions, t('common.search'), this.options.wholeWord ?? false);
		wholeWordOption.addEventListener('change', (e) => {
			this.setWholeWord((e.target as HTMLInputElement).checked);
		});

		const regexOption = this.createSearchOption(searchOptions, t('search.regex'), this.options.regexMode ?? false);
		regexOption.addEventListener('change', (e) => {
			this.setRegexMode((e.target as HTMLInputElement).checked);
		});
	}

	private createSearchOption(container: HTMLElement, label: string, checked: boolean): HTMLInputElement {
		const option = container.createDiv('search-option');
		
		const checkbox = option.createEl('input', {
			type: 'checkbox',
			cls: 'search-option-checkbox'
		});
		checkbox.checked = checked;
		
		const labelElement = option.createEl('label', {
			cls: 'search-option-label-text',
			text: label
		});
		
		return checkbox;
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

		this.optionsButton?.addEventListener('click', (e) => {
			e.stopPropagation();
			this.toggleOptions();
		});

		document.addEventListener('click', (e) => {
			if (this.isOptionsVisible && !this.optionsPanel?.contains(e.target as Node)) {
				this.hideOptions();
			}
		});

		this.optionsPanel?.addEventListener('click', (e) => {
			e.stopPropagation();
		});
	}

	private setupShortcuts() {
		if (!this.config.enableShortcuts) return;

		document.addEventListener('keydown', (e) => {
			if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
				e.preventDefault();
				this.focus();
			}
		});
	}

	private handleSearchInput(query: string) {
		this.currentQuery = query;
		
		if (this.clearButton) {
			this.clearButton.style.display = query.length > 0 ? 'flex' : 'none';
		}

		if (query.trim().length === 0) {
			this.updateResultsIndicator(0, 0);
			this.events.onClear();
			return;
		}

		if (this.resultsIndicator) {
			this.resultsIndicator.textContent = 'Searching...';
		}

		const debouncedSearch = PerformanceOptimizer.searchDebounce((searchQuery: string) => {
			this.debouncedSearch.searchImmediate([], searchQuery, this.options);
		}, this.config.debounceTime);
		
		debouncedSearch(query);
	}

	public performSearch(cards: any[]) {
		if (this.currentQuery.trim().length === 0) {
			this.events.onClear();
			return;
		}

		const { results, stats } = PerformanceOptimizer.measureSearchTime(() => {
			return SearchEngine.searchWithStats(cards, this.currentQuery, this.options);
		}, (searchTime) => {
			console.log(`Search completed in ${searchTime.toFixed(2)}ms`);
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

	private toggleOptions() {
		if (this.isOptionsVisible) {
			this.hideOptions();
		} else {
			this.showOptions();
		}
	}

	private showOptions() {
		this.isOptionsVisible = true;
		if (this.optionsPanel) {
			this.optionsPanel.classList.add('visible');
			this.optionsPanel.style.display = 'block';
		}
		if (this.optionsButton) {
			this.optionsButton.classList.add('active');
		}
	}

	private hideOptions() {
		this.isOptionsVisible = false;
		if (this.optionsPanel) {
			this.optionsPanel.classList.remove('visible');
			this.optionsPanel.style.display = 'none';
		}
		if (this.optionsButton) {
			this.optionsButton.classList.remove('active');
		}
	}

	public setSearchMode(mode: 'contains' | 'exact' | 'fuzzy') {
		this.options.searchMode = mode;
		
		const modeButtons = this.optionsPanel?.querySelectorAll('.search-mode-btn');
		modeButtons?.forEach(btn => {
			btn.classList.remove('active');
			if (btn.textContent?.toLowerCase().includes(mode.toLowerCase())) {
				btn.classList.add('active');
			}
		});

		this.refreshSearch();
	}

	public setCaseSensitive(enabled: boolean) {
		this.options.caseSensitive = enabled;
		this.refreshSearch();
	}

	public setWholeWord(enabled: boolean) {
		this.options.wholeWord = enabled;
		this.refreshSearch();
	}

	public setRegexMode(enabled: boolean) {
		this.options.regexMode = enabled;
		this.refreshSearch();
	}

	private refreshSearch() {
		if (this.currentQuery) {
			this.events.onClear();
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
			this.clearButton.style.display = 'none';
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

	public getSearchOptions(): SearchOptions {
		return { ...this.options };
	}

	public setQuery(query: string) {
		this.searchInput.value = query;
		this.handleSearchInput(query);
	}

	public destroy() {
		this.debouncedSearch.destroy();
		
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

		if (config.debounceTime) {
			this.debouncedSearch.setDebounceTime(config.debounceTime);
		}
	}
}