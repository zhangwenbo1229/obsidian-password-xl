import { PasswordCard, CustomField } from '../../types';
import { CustomFieldEditor } from './custom-field-editor';
import { FavoritesManager } from '../../utils/favorites-manager';
import { SecurityManager, createDefaultSecuritySettings } from '../../utils/security-manager';
import { MemoryLeakDetector } from '../../utils/performance-optimizer';
import { t } from '../../utils/i18n';

let globalFavoritesManager: FavoritesManager | null = null;
let globalSecurityManager: SecurityManager | null = null;

export function setFavoritesManager(manager: FavoritesManager): void {
	globalFavoritesManager = manager;
}

export function setSecurityManager(manager: SecurityManager): void {
	globalSecurityManager = manager;
}

export class PasswordCardComponent {
	card: PasswordCard;
	layout: 'grid' | 'list';
	animationIndex: number;
	isExpanded: boolean = false;
	isPasswordVisible: boolean = false;
	isFavorite: boolean = false;
	isEditMode: boolean = false;
	element: HTMLElement | null = null;
	customFieldEditor: CustomFieldEditor | null = null;
	securityManager: SecurityManager;
	cardId: string;

	constructor(card: PasswordCard, layout: 'grid' | 'list', animationIndex: number = 0) {
		this.card = card;
		this.layout = layout;
		this.animationIndex = animationIndex;
		this.cardId = `password-card-${card.id}-${Date.now()}`;
		
		this.securityManager = globalSecurityManager || new SecurityManager(
			createDefaultSecuritySettings(),
			{
				onPasswordVisibilityChange: (visible) => {
					this.handleSecurityVisibilityChange(visible);
				}
			}
		);
		
		this.checkFavoriteStatus();
	}

	render(): HTMLElement {
		this.element = document.createElement('div');
		this.element.className = `password-card layout-${this.layout}`;
		this.element.setAttribute('data-card-id', this.card.id);
		
		this.renderCardContent();
		this.setupEventListeners();
		
		return this.element;
	}

	renderCardContent() {
		if (!this.element) return;

		this.element.innerHTML = `
			<div class="card-inner">
				<div class="card-header">
					<div class="card-icon">
						${this.getIconForCard()}
					</div>
					<h3 class="card-title">${this.escapeHtml(this.card.title)}</h3>
					<button class="favorite-btn ${this.isFavorite ? 'active' : ''}" title="Toggle favorite">
						<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
							<path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
						</svg>
					</button>
				</div>
				
				<div class="card-body">
					${this.card.url ? `
						<div class="card-field">
							<span class="field-label">${t('card.url')}</span>
							<a href="${this.escapeHtml(this.card.url)}" target="_blank" class="field-value url">${this.escapeHtml(this.card.url)}</a>
						</div>
					` : ''}
					
					${this.card.username ? `
						<div class="card-field">
							<span class="field-label">${t('card.username')}</span>
							<div class="field-value-with-action">
								<span class="field-value username">${this.escapeHtml(this.card.username)}</span>
								<button class="copy-btn" data-field="username" title="${t('card.copyUsername')}">
									<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
										<rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
										<path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"></path>
									</svg>
								</button>
							</div>
						</div>
					` : ''}
					
					${this.card.password ? `
						<div class="card-field password-field">
							<span class="field-label">${t('card.password')}</span>
							<div class="field-value-with-action">
								<span class="field-value password ${this.isPasswordVisible ? 'visible' : 'hidden'}" data-password-field="${this.cardId}">
									${this.isPasswordVisible ? this.escapeHtml(this.card.password) : '••••••••'}
								</span>
								<div class="password-actions">
									<button class="toggle-password-btn" data-password-toggle="${this.cardId}" title="${this.isPasswordVisible ? t('card.hidePassword') : t('card.showPassword')}">
										<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
											${this.isPasswordVisible ? 
												'<path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line>' :
												'<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle>'
											}
										</svg>
									</button>
									<button class="copy-btn" data-field="password" title="${t('card.copyPassword')}">
										<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
											<rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
											<path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"></path>
										</svg>
									</button>
								</div>
							</div>
							${this.renderPasswordStrengthIndicator()}
						</div>
					` : ''}
					
					${this.card.tags && this.card.tags.length > 0 ? `
						<div class="card-tags">
							${this.card.tags.map((tag: string) => `<span class="tag">${this.escapeHtml(tag)}</span>`).join('')}
						</div>
					` : ''}
				</div>
				
				${this.card.notes || this.hasCustomFields() ? `
					<div class="card-notes ${this.isExpanded ? 'expanded' : ''}">
						${this.card.notes ? `
							<div class="notes-content">
								<div class="notes-label">${t('card.note')}</div>
								<div class="notes-text">${this.escapeHtml(this.card.notes)}</div>
							</div>
						` : ''}
						
						${this.hasCustomFields() && this.isExpanded ? `
							<div class="custom-fields-display">
								<div class="custom-fields-label">${t('card.customField')}</div>
								${this.renderCustomFields()}
							</div>
						` : ''}
					</div>
				` : ''}
				
				${this.card.notes || this.hasCustomFields() ? `
					<div class="card-footer">
						<button class="expand-btn" title="${this.isExpanded ? t('card.collapse') : t('card.expand')} details">
							${this.isExpanded ? t('card.collapse') : t('card.expand')}
							<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
								${this.isExpanded ? 
									'<polyline points="18 15 12 9 6 15"></polyline>' :
									'<polyline points="6 9 12 15 18 9"></polyline>'
								}
							</svg>
						</button>
					</div>
				` : ''}
				
				<div class="card-hover-overlay"></div>
			</div>
		`;
	}

	getIconForCard(): string {
		if (this.card.url) {
			const domain = new URL(this.card.url).hostname;
			return `<div class="domain-icon">${domain.charAt(0).toUpperCase()}</div>`;
		}
		return `
			<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
				<path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm0 10.99h7c-.53 4.12-3.28 7.79-7 8.94V12H5V6.3l7-3.11v8.8z"/>
			</svg>
		`;
	}

	setupEventListeners() {
		if (!this.element) return;

		const cardInner = this.element.querySelector('.card-inner');
		if (!cardInner) return;

		const handleCardClick = (e: Event) => {
			if ((e.target as HTMLElement).closest('.card-field')) {
				this.toggleExpand();
			}
		};

		cardInner.addEventListener('click', handleCardClick);
		MemoryLeakDetector.registerEventListener(cardInner, 'click', handleCardClick);

		const favoriteBtn = this.element.querySelector('.favorite-btn');
		if (favoriteBtn) {
			const handleFavoriteClick = (e: Event) => {
				e.stopPropagation();
				this.toggleFavorite();
			};
			favoriteBtn.addEventListener('click', handleFavoriteClick);
			MemoryLeakDetector.registerEventListener(favoriteBtn, 'click', handleFavoriteClick);
		}

		const copyButtons = this.element.querySelectorAll('.copy-btn');
		copyButtons.forEach(btn => {
			const handleCopyClick = (e: Event) => {
				e.stopPropagation();
				const field = (btn as HTMLElement).dataset.field;
				if (field) {
					this.copyField(field);
				}
			};
			btn.addEventListener('click', handleCopyClick);
			MemoryLeakDetector.registerEventListener(btn, 'click', handleCopyClick);
		});

		const togglePasswordBtn = this.element.querySelector('.toggle-password-btn');
		if (togglePasswordBtn) {
			const handlePasswordToggle = (e: Event) => {
				e.stopPropagation();
				this.togglePasswordVisibility();
			};
			togglePasswordBtn.addEventListener('click', handlePasswordToggle);
			MemoryLeakDetector.registerEventListener(togglePasswordBtn, 'click', handlePasswordToggle);
		}

		const expandBtn = this.element.querySelector('.expand-btn');
		if (expandBtn) {
			const handleExpandClick = (e: Event) => {
				e.stopPropagation();
				this.toggleExpand();
			};
			expandBtn.addEventListener('click', handleExpandClick);
			MemoryLeakDetector.registerEventListener(expandBtn, 'click', handleExpandClick);
		}

		const handleMouseEnter = () => {
			this.element?.classList.add('hover');
		};

		const handleMouseLeave = () => {
			this.element?.classList.remove('hover');
		};

		this.element.addEventListener('mouseenter', handleMouseEnter);
		this.element.addEventListener('mouseleave', handleMouseLeave);
		
		MemoryLeakDetector.registerEventListener(this.element, 'mouseenter', handleMouseEnter);
		MemoryLeakDetector.registerEventListener(this.element, 'mouseleave', handleMouseLeave);
	}

	toggleExpand() {
		this.isExpanded = !this.isExpanded;
		this.updateCardState();
	}

	toggleFavorite() {
		this.isFavorite = !this.isFavorite;
		this.updateCardState();
		this.saveFavoriteStatus();
	}

	togglePasswordVisibility() {
		this.isPasswordVisible = this.securityManager.togglePasswordVisibility(this.cardId, !this.isPasswordVisible);
		this.updateCardState();
	}

	handleSecurityVisibilityChange(visible: boolean): void {
		if (visible !== this.isPasswordVisible) {
			this.isPasswordVisible = visible;
			this.updateCardState();
		}
	}

	async copyField(field: string) {
		let textToCopy = '';
		
		switch (field) {
			case 'username':
				textToCopy = this.card.username || '';
				this.securityManager.copyToClipboard(textToCopy, 'username');
				break;
			case 'password':
				textToCopy = this.card.password || '';
				this.securityManager.copyToClipboard(textToCopy, 'password');
				break;
			case 'url':
				textToCopy = this.card.url || '';
				this.securityManager.copyToClipboard(textToCopy, 'other');
				break;
		}

		if (textToCopy) {
			this.showCopyFeedback(field);
		}
	}

	showCopyFeedback(field: string) {
		if (!this.element) return;

		const feedback = this.element.querySelector(`[data-field="${field}"]`)?.closest('.field-value-with-action');
		if (feedback) {
			feedback.classList.add('copied');
			setTimeout(() => feedback.classList.remove('copied'), 2000);
		}
	}

	updateCardState() {
		if (!this.element) return;
		
		this.renderCardContent();
		this.setupEventListeners();
		
		this.element.classList.toggle('expanded', this.isExpanded);
	}

	checkFavoriteStatus() {
		if (globalFavoritesManager) {
			this.isFavorite = globalFavoritesManager.isFavorite(this.card.id);
		} else {
			const favorites = JSON.parse(localStorage.getItem('password-card-favorites') || '[]');
			this.isFavorite = favorites.includes(this.card.id);
		}
	}

	saveFavoriteStatus() {
		if (globalFavoritesManager) {
			if (this.isFavorite) {
				globalFavoritesManager.addFavorite(this.card);
			} else {
				globalFavoritesManager.removeFavorite(this.card.id);
			}
		} else {
			let favorites = JSON.parse(localStorage.getItem('password-card-favorites') || '[]');
			
			if (this.isFavorite) {
				if (!favorites.includes(this.card.id)) {
					favorites.push(this.card.id);
				}
			} else {
				favorites = favorites.filter((id: string) => id !== this.card.id);
			}
			
			localStorage.setItem('password-card-favorites', JSON.stringify(favorites));
		}
	}

	cleanup() {
		if (this.element) {
			const clonedElement = this.element.cloneNode(false);
			this.element.parentNode?.replaceChild(clonedElement, this.element);
			this.element = null;
		}
		if (this.customFieldEditor) {
			this.customFieldEditor.cleanup();
			this.customFieldEditor = null;
		}
	}

	private escapeHtml(text: string): string {
		const div = document.createElement('div');
		div.textContent = text;
		return div.innerHTML;
	}

	private hasCustomFields(): boolean {
		const customFields = this.card.customFields;
		return customFields !== undefined && Object.keys(customFields).length > 0;
	}

	private renderCustomFields(): string {
		if (!this.card.customFields) return '';

		return Object.entries(this.card.customFields)
			.filter(([name, content]) => name.trim().length > 0)
			.map(([name, content]) => `
				<div class="custom-field-display-item">
					<span class="custom-field-name">${this.escapeHtml(name)}</span>
					<span class="custom-field-separator">:</span>
					<span class="custom-field-content">${this.escapeHtml(content)}</span>
				</div>
			`).join('');
	}

	private renderPasswordStrengthIndicator(): string {
		if (!this.card.password) return '';
		
		const settings = this.securityManager.getCurrentSettings();
		if (!settings.passwordStrengthIndicator) return '';

		const strength = this.securityManager.analyzePasswordStrength(this.card.password);
		const indicator = this.securityManager.getPasswordStrengthIndicator(strength.level);

		return `
			<div class="password-strength-indicator" title="${t('card.passwordStrength')}: ${strength.level}">
				<span class="strength-icon">${indicator.icon}</span>
				<span class="strength-bar" style="background-color: ${indicator.color}">
					<div class="strength-fill" style="width: ${(strength.score / 6) * 100}%"></div>
				</span>
				<span class="strength-text" style="color: ${indicator.color}">${strength.level}</span>
			</div>
		`;
	}
}