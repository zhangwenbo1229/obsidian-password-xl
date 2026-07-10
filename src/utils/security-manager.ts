import { Notice } from 'obsidian';

export interface SecuritySettings {
	autoHidePassword: boolean;
	autoHideTimeout: number;
	clipboardAutoClear: boolean;
	clipboardClearDelay: number;
	passwordStrengthIndicator: boolean;
	autoLockOnInactivity: boolean;
	autoLockTimeout: number;
	confirmSensitiveActions: boolean;
	antiScreenshotProtection: boolean;
}

export interface SecurityConfig {
	onPasswordVisibilityChange?: (visible: boolean) => void;
	onClipboardCopy?: (field: string) => void;
	onAutoLock?: () => void;
}

export class SecurityManager {
	private settings: SecuritySettings;
	private activityTimer: number | null = null;
	private clipboardTimer: number | null = null;
	private config: SecurityConfig;
	private lastActivityTime: number = Date.now();
	private isPasswordVisible: boolean = false;
	private currentPasswordField: string | null = null;

	constructor(settings: SecuritySettings, config: SecurityConfig = {}) {
		this.settings = settings;
		this.config = config;
		this.setupActivityDetection();
	}

	updateSettings(newSettings: Partial<SecuritySettings>): void {
		this.settings = { ...this.settings, ...newSettings };
		this.restartActivityDetection();
	}

	copyToClipboard(text: string, fieldType: 'password' | 'username' | 'other'): void {
		navigator.clipboard.writeText(text);

		if (this.config.onClipboardCopy) {
			this.config.onClipboardCopy(fieldType);
		}

		if (this.settings.clipboardAutoClear && fieldType === 'password') {
			this.scheduleClipboardClear();
		}

		new Notice('Copied to clipboard' + (this.settings.clipboardAutoClear ? ` (will clear in ${this.settings.clipboardClearDelay}s)` : ''));
	}

	private scheduleClipboardClear(): void {
		if (this.clipboardTimer) {
			clearTimeout(this.clipboardTimer);
		}

		const delayMs = this.settings.clipboardClearDelay * 1000;

		this.clipboardTimer = window.setTimeout(() => {
			this.clearClipboard();
		}, delayMs);
	}

	private clearClipboard(): void {
		navigator.clipboard.writeText('');
		new Notice('Clipboard cleared');
	}

	togglePasswordVisibility(fieldId: string, forceState?: boolean): boolean {
		const newState = forceState !== undefined ? forceState : !this.isPasswordVisible;
		
		if (this.isPasswordVisible && !newState) {
			this.isPasswordVisible = false;
		} else if (!this.isPasswordVisible && newState) {
			this.isPasswordVisible = true;
			this.currentPasswordField = fieldId;
			
			if (this.settings.autoHidePassword) {
				this.schedulePasswordHide();
			}
		}

		if (this.config.onPasswordVisibilityChange) {
			this.config.onPasswordVisibilityChange(this.isPasswordVisible);
		}

		return this.isPasswordVisible;
	}

	private schedulePasswordHide(): void {
		if (this.activityTimer) {
			clearTimeout(this.activityTimer);
		}

		const timeoutMs = this.settings.autoHideTimeout * 1000;

		this.activityTimer = window.setTimeout(() => {
			if (this.isPasswordVisible && this.currentPasswordField) {
				this.isPasswordVisible = false;
				
				if (this.config.onPasswordVisibilityChange) {
					this.config.onPasswordVisibilityChange(false);
				}
				
				new Notice('Password hidden due to inactivity');
			}
		}, timeoutMs);
	}

	recordActivity(): void {
		this.lastActivityTime = Date.now();

		if (this.settings.autoHidePassword && this.isPasswordVisible) {
			this.resetPasswordHideTimer();
		}

		if (this.settings.autoLockOnInactivity) {
			this.checkAutoLock();
		}
	}

	private resetPasswordHideTimer(): void {
		if (this.activityTimer) {
			clearTimeout(this.activityTimer);
		}
		this.schedulePasswordHide();
	}

	private checkAutoLock(): void {
		const inactivityMs = Date.now() - this.lastActivityTime;
		const timeoutMs = this.settings.autoLockTimeout * 60 * 1000;

		if (inactivityMs >= timeoutMs) {
			if (this.config.onAutoLock) {
				this.config.onAutoLock();
			}
		}
	}

	private setupActivityDetection(): void {
		if (typeof window === 'undefined') return;

		const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
		
		events.forEach(event => {
			window.addEventListener(event, () => this.recordActivity(), { passive: true });
		});
	}

	private restartActivityDetection(): void {
		if (this.activityTimer) {
			clearTimeout(this.activityTimer);
		}
		
		if (this.settings.autoHidePassword || this.settings.autoLockOnInactivity) {
			this.lastActivityTime = Date.now();
		}
	}

	analyzePasswordStrength(password: string): { score: number; level: string; suggestions: string[] } {
		let score = 0;
		const suggestions: string[] = [];

		if (!password) {
			return { score: 0, level: 'weak', suggestions: ['Password is required'] };
		}

		if (password.length >= 8) score += 1;
		else suggestions.push('Use at least 8 characters');

		if (password.length >= 12) score += 1;
		else suggestions.push('Consider using 12+ characters for better security');

		if (/[a-z]/.test(password)) score += 1;
		else suggestions.push('Include lowercase letters');

		if (/[A-Z]/.test(password)) score += 1;
		else suggestions.push('Include uppercase letters');

		if (/[0-9]/.test(password)) score += 1;
		else suggestions.push('Include numbers');

		if (/[^a-zA-Z0-9]/.test(password)) score += 1;
		else suggestions.push('Include special characters');

		let level = 'weak';
		if (score >= 5) level = 'strong';
		else if (score >= 4) level = 'good';
		else if (score >= 3) level = 'fair';

		return { score, level, suggestions };
	}

	getPasswordStrengthIndicator(strength: string): { color: string; icon: string } {
		const indicators = {
			weak: { color: 'var(--text-error)', icon: '🔴' },
			fair: { color: 'var(--text-warning)', icon: '🟠' },
			good: { color: 'var(--text-primary)', icon: '🟡' },
			strong: { color: 'var(--text-success)', icon: '🟢' }
		};

		return indicators[strength as keyof typeof indicators] || indicators.weak;
	}

	confirmSensitiveAction(action: string): boolean {
		if (!this.settings.confirmSensitiveActions) {
			return true;
		}

		const confirmed = confirm(`Are you sure you want to ${action}?`);
		return confirmed;
	}

	enableAntiScreenshotProtection(): void {
		if (!this.settings.antiScreenshotProtection || typeof document === 'undefined') {
			return;
		}

		const style = document.createElement('style');
		style.textContent = `
			.password-card-sensitive {
				user-select: none;
				-webkit-user-select: none;
				-moz-user-select: none;
				-ms-user-select: none;
			}
			
			.password-card::selection {
				background: transparent;
			}
			
			.password-card::-moz-selection {
				background: transparent;
			}
		`;
		document.head.appendChild(style);
	}

	destroy(): void {
		if (this.activityTimer) {
			clearTimeout(this.activityTimer);
		}
		
		if (this.clipboardTimer) {
			clearTimeout(this.clipboardTimer);
		}

		const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
		events.forEach(event => {
			window.removeEventListener(event, () => this.recordActivity());
		});
	}

	getCurrentSettings(): SecuritySettings {
		return { ...this.settings };
	}

	isPasswordFieldVisible(): boolean {
		return this.isPasswordVisible;
	}

	forceHideAllPasswords(): void {
		if (this.isPasswordVisible) {
			this.isPasswordVisible = false;
			this.currentPasswordField = null;
			
			if (this.config.onPasswordVisibilityChange) {
				this.config.onPasswordVisibilityChange(false);
			}
		}
	}
}

export function createDefaultSecuritySettings(): SecuritySettings {
	return {
		autoHidePassword: true,
		autoHideTimeout: 30,
		clipboardAutoClear: true,
		clipboardClearDelay: 30,
		passwordStrengthIndicator: true,
		autoLockOnInactivity: false,
		autoLockTimeout: 5,
		confirmSensitiveActions: true,
		antiScreenshotProtection: false
	};
}