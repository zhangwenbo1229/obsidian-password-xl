import { Notice } from 'obsidian';
import { PasswordCard } from '../../types';
import { FavoritesManager } from '../../utils/favorites-manager';
import { SecurityManager, createDefaultSecuritySettings } from '../../utils/security-manager';
import { MemoryLeakDetector } from '../../utils/performance-optimizer';
import { localized, t } from '../../utils/i18n';
import { decryptStoredPassword } from '../../utils/encrypted-password-handler';
import { getKeyFromSession } from '../../utils/key-manager';

let globalFavoritesManager: FavoritesManager | null = null;
let globalSecurityManager: SecurityManager | null = null;

export function setFavoritesManager(manager: FavoritesManager): void {
	globalFavoritesManager = manager;
}

export function setSecurityManager(manager: SecurityManager): void {
	globalSecurityManager = manager;
}

export interface PasswordCardComponentCallbacks {
	onEdit?: (card: PasswordCard) => void;
	onDelete?: (card: PasswordCard) => void;
	onFavoriteChange?: (card: PasswordCard, isFavorite: boolean) => void;
	getTagColor?: (tagName: string) => string;
	getStoragePathName?: (sourcePath: string) => string;
	showPasswordInitially?: boolean;
}

export class PasswordCardComponent {
	card: PasswordCard;
	layout: 'grid' | 'list';
	animationIndex: number;
	isPasswordVisible: boolean = false;
	isFavorite: boolean = false;
	isEditMode: boolean = false;
	element: HTMLElement | null = null;
	securityManager: SecurityManager;
	cardId: string;
	private callbacks: PasswordCardComponentCallbacks;
	private passwordHideTimer: number | null = null;

	constructor(
		card: PasswordCard,
		layout: 'grid' | 'list',
		animationIndex: number = 0,
		callbacks: PasswordCardComponentCallbacks = {},
	) {
		this.card = card;
		this.layout = layout;
		this.animationIndex = animationIndex;
		this.callbacks = callbacks;
		this.isPasswordVisible = callbacks.showPasswordInitially === true && !card.isLocked;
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
		this.element = createDiv();
		this.element.className = `password-card layout-${this.layout}`;
		this.element.setAttribute('data-card-id', this.card.id);
		this.element.draggable = true;
		
		this.renderCardContent();
		this.setupEventListeners();
		this.schedulePasswordHide();
		
		return this.element;
	}

	renderCardContent() {
		if (!this.element) return;
		if (this.layout === 'list') {
			this.renderListContent();
			return;
		}

		this.element.innerHTML = `
			<div class="card-inner">
				<span class="touch-drag-handle card-touch-drag-handle" aria-label="${localized('长按拖拽账密卡片', 'Hold to drag credential card')}">⋮⋮</span>
				<div class="card-header">
					<div class="card-icon">
						${this.getIconForCard()}
					</div>
					<h3 class="card-title">${this.escapeHtml(this.card.title)}</h3>
					<button class="favorite-btn ${this.isFavorite ? 'active' : ''}" title="${this.isFavorite ? t('card.removeFromFavorites') : t('card.addToFavorites')}">
						<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
							<path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
						</svg>
					</button>
				</div>
				
				<div class="card-body">
					${this.card.url ? `
						<div class="card-field">
							<span class="field-label">${t('card.url')}</span>
							${this.renderUrl('field-value url')}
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
					
					${this.card.password || this.card.isLocked ? `
						<div class="card-field password-field">
							<span class="field-label">${t('card.password')}</span>
							<div class="field-value-with-action">
								<span class="field-value password ${this.isPasswordVisible ? 'visible' : 'hidden'}" data-password-field="${this.cardId}">
									${this.isPasswordVisible ? this.escapeHtml(this.card.password ?? '') : '••••••'}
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
									${this.card.isLocked ? '' : `<button class="copy-btn" data-field="password" title="${t('card.copyPassword')}">
										<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
											<rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
											<path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"></path>
										</svg>
									</button>`}
								</div>
							</div>
						</div>
					` : ''}
					

					${this.hasCustomFields() ? `
						<div class="custom-fields-display">
							${this.renderCustomFields()}
						</div>
					` : ''}

					${this.card.notes ? `
						<div class="notes-content">
							<div class="notes-label">${t('card.note')}</div>
							<div class="notes-text">${this.escapeHtml(this.card.notes)}</div>
						</div>
					` : ''}

					${this.card.tags && this.card.tags.length > 0 ? `
						<div class="card-tags">
							${this.card.tags.map((tag: string) => this.renderTag(tag, 'tag')).join('')}
						</div>
					` : ''}
				</div>
				
				<div class="card-footer">
					<div class="card-created-at">
						<span>${localized('创建于', 'Created')} ${this.formatCreatedAt()}</span>
						${this.renderStoragePathName()}
					</div>
					<div class="card-management-actions">
						<button class="card-edit-btn" title="${t('common.edit')}">${t('common.edit')}</button>
						<button class="card-delete-btn" title="${t('common.delete')}">${t('common.delete')}</button>
					</div>
				</div>
				
				<div class="card-hover-overlay"></div>
			</div>
		`;
	}

	private renderListContent(): void {
		if (!this.element) return;

		const passwordValue = this.isPasswordVisible
				? this.escapeHtml(this.card.password ?? '')
				: '••••••';

		this.element.innerHTML = `
			<div class="password-list-row card-inner">
				<span class="touch-drag-handle card-touch-drag-handle" aria-label="${localized('长按拖拽账密卡片', 'Hold to drag credential card')}">⋮⋮</span>
				<div class="password-list-cell list-title-cell" data-label="${localized('名称', 'Name')}">
					<button class="favorite-btn ${this.isFavorite ? 'active' : ''}" title="${this.isFavorite ? t('card.removeFromFavorites') : t('card.addToFavorites')}">
						<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
							<path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
						</svg>
					</button>
					<span class="list-card-title">${this.escapeHtml(this.card.title)}</span>
				</div>
				<div class="password-list-cell" data-label="${t('card.url')}">
					${this.card.url ? this.renderUrl('list-field-value list-url') : '<span class="list-empty-value">—</span>'}
				</div>
				<div class="password-list-cell list-value-with-actions" data-label="${t('card.username')}">
					<span class="list-field-value">${this.escapeHtml(this.card.username ?? '—')}</span>
					${this.card.username ? `<button class="copy-btn" data-field="username" title="${t('card.copyUsername')}">
						<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"></path></svg>
					</button>` : ''}
				</div>
				<div class="password-list-cell list-value-with-actions" data-label="${t('card.password')}">
					<span class="list-field-value field-value password ${this.isPasswordVisible ? 'visible' : 'hidden'}" data-password-field="${this.cardId}">${passwordValue}</span>
					<div class="password-actions">
						<button class="toggle-password-btn" data-password-toggle="${this.cardId}" title="${this.isPasswordVisible ? t('card.hidePassword') : t('card.showPassword')}">
							<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
						</button>
						${this.card.isLocked ? '' : `<button class="copy-btn" data-field="password" title="${t('card.copyPassword')}">
							<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"></path></svg>
						</button>`}
					</div>
				</div>
				<div class="password-list-cell list-extra-cell" data-label="${localized('标签/字段', 'Tags/fields')}">${this.renderListExtra()}</div>
				<div class="password-list-cell list-created-cell" data-label="${localized('创建时间', 'Created')}">
					<span>${this.formatCreatedAt()}</span>
					${this.renderStoragePathName()}
				</div>
				<div class="password-list-cell list-actions-cell" data-label="${localized('操作', 'Actions')}">
					<button class="card-edit-btn" title="${t('common.edit')}">${t('common.edit')}</button>
					<button class="card-delete-btn" title="${t('common.delete')}">${t('common.delete')}</button>
				</div>
			</div>
		`;
	}

	private renderListExtra(): string {
		const tags = (this.card.tags ?? []).map((tag) => this.renderTag(tag, 'list-extra-item'));
		const fields = Object.entries(this.card.customFields ?? {}).map(
			([name, value]) => `<span class="list-extra-item">${this.escapeHtml(`${name}: ${value}`)}</span>`,
		);
		const values = [...tags, ...fields];
		return values.length > 0
			? values.join('')
			: '<span class="list-empty-value">—</span>';
	}

	private renderTag(tagName: string, className: string): string {
		const requestedColor = this.callbacks.getTagColor?.(tagName) ?? '';
		const color = /^#[0-9a-f]{6}$/i.test(requestedColor) ? requestedColor : '#64748B';
		return `<span class="${className}" style="color:${color};border-color:${color};background:${color}18">${this.escapeHtml(tagName)}</span>`;
	}

	private formatCreatedAt(): string {
		const date = new Date(this.card.createdAt);
		if (Number.isNaN(date.getTime())) return localized('未知', 'Unknown');
		return date.toLocaleDateString(localized('zh-CN', 'en-US'));
	}

	private renderStoragePathName(): string {
		if (!this.card.sourcePath) return '';
		const name = this.callbacks.getStoragePathName?.(this.card.sourcePath) || this.card.sourcePath;
		return `<span class="card-storage-path" title="${this.escapeHtml(this.card.sourcePath)}">${this.escapeHtml(name)}</span>`;
	}

	private renderUrl(className: string): string {
		const value = this.card.url ?? '';
		try {
			const parsed = new URL(value);
			if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
				return `<a href="${this.escapeHtml(parsed.href)}" target="_blank" rel="noopener noreferrer" class="${className}">${this.escapeHtml(value)}</a>`;
			}
		} catch {
			// Invalid and relative values remain visible but are not executable links.
		}
		return `<span class="${className}">${this.escapeHtml(value)}</span>`;
	}

	getIconForCard(): string {
		if (this.card.url) {
			try {
				const domain = new URL(this.card.url).hostname;
				if (domain) {
					return `<div class="domain-icon">${domain.charAt(0).toUpperCase()}</div>`;
				}
			} catch {
				// Keep the user's original URL while falling back to the default icon.
			}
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
				void this.togglePasswordVisibility();
			};
			togglePasswordBtn.addEventListener('click', handlePasswordToggle);
			MemoryLeakDetector.registerEventListener(togglePasswordBtn, 'click', handlePasswordToggle);
		}

		const editBtn = this.element.querySelector('.card-edit-btn');
		editBtn?.addEventListener('click', (e) => {
			e.stopPropagation();
			void this.editCard();
		});

		const deleteBtn = this.element.querySelector('.card-delete-btn');
		deleteBtn?.addEventListener('click', (e) => {
			e.stopPropagation();
			this.callbacks.onDelete?.(this.card);
		});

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

	toggleFavorite() {
		this.isFavorite = !this.isFavorite;
		this.updateCardState();
		this.saveFavoriteStatus();
		this.callbacks.onFavoriteChange?.(this.card, this.isFavorite);
	}

	async togglePasswordVisibility(): Promise<void> {
		if (this.isPasswordVisible) {
			this.hidePassword();
			this.updateCardState();
			return;
		}
		if (!(await this.ensurePasswordDecrypted())) return;
		this.isPasswordVisible = true;
		this.schedulePasswordHide();
		this.updateCardState();
	}

	private async editCard(): Promise<void> {
		if (!(await this.ensurePasswordDecrypted())) return;
		this.callbacks.onEdit?.(this.card);
	}

	private async ensurePasswordDecrypted(): Promise<boolean> {
		if (!this.card.isEncrypted) return true;
		const key = getKeyFromSession();
		if (!key) {
			new Notice('请先在设置中解锁加密密钥');
			return false;
		}
		if (!this.card.encryptedPassword) {
			new Notice('加密密码数据缺失，请重新加载视图');
			return false;
		}
		try {
			this.card.password = await decryptStoredPassword(this.card.encryptedPassword, key);
			this.card.isLocked = false;
			return true;
		} catch (error) {
			new Notice(`密码解密失败：${error instanceof Error ? error.message : String(error)}`);
			return false;
		}
	}

	private hidePassword(): void {
		this.isPasswordVisible = false;
		if (this.card.isEncrypted) {
			this.card.password = undefined;
			this.card.isLocked = true;
		}
		this.schedulePasswordHide();
	}

	handleSecurityVisibilityChange(visible: boolean): void {
		if (!visible) {
			this.hidePassword();
			this.updateCardState();
			return;
		}
		if (visible !== this.isPasswordVisible) {
			this.isPasswordVisible = visible;
			this.schedulePasswordHide();
			this.updateCardState();
		}
	}

	refreshSecuritySettings(): void {
		this.schedulePasswordHide();
	}

	private schedulePasswordHide(): void {
		if (this.passwordHideTimer !== null) {
			window.clearTimeout(this.passwordHideTimer);
			this.passwordHideTimer = null;
		}
		const settings = this.securityManager.getCurrentSettings();
		if (!this.isPasswordVisible || !settings.autoHidePassword || settings.autoHideTimeout <= 0) {
			return;
		}
		this.passwordHideTimer = window.setTimeout(() => {
			this.passwordHideTimer = null;
			this.hidePassword();
			this.updateCardState();
		}, settings.autoHideTimeout * 1000);
	}

	copyField(field: string): void {
		let textToCopy = '';
		
		switch (field) {
			case 'username':
				textToCopy = this.card.username || '';
				this.securityManager.copyToClipboard(textToCopy, 'username');
				break;
			case 'password':
				if (this.card.isLocked) {
					new Notice('Set the encryption key to unlock this password');
					return;
				}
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
			window.setTimeout(() => feedback.classList.remove('copied'), 2000);
		}
	}

	updateCardState() {
		if (!this.element) return;
		MemoryLeakDetector.clearEventListenersWithin(this.element);
		this.renderCardContent();
		this.setupEventListeners();
		
	}

	checkFavoriteStatus() {
		this.isFavorite = globalFavoritesManager?.isFavorite(this.card.id) ?? false;
	}

	saveFavoriteStatus() {
		if (globalFavoritesManager) {
			if (this.isFavorite) {
				void globalFavoritesManager.addFavorite(this.card);
			} else {
				void globalFavoritesManager.removeFavorite(this.card.id);
			}
		}
	}

	cleanup() {
		if (this.passwordHideTimer !== null) {
			window.clearTimeout(this.passwordHideTimer);
			this.passwordHideTimer = null;
		}
		if (this.element) {
			MemoryLeakDetector.clearEventListenersWithin(this.element);
			const clonedElement = this.element.cloneNode(false);
			this.element.parentNode?.replaceChild(clonedElement, this.element);
			this.element = null;
		}
	}

	private escapeHtml(text: string): string {
		const div = createDiv();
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

}
