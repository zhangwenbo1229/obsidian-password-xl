import { Notice } from 'obsidian';

export interface SecuritySettings {
	autoHidePassword: boolean;
	autoHideTimeout: number;
	clipboardAutoClear: boolean;
	clipboardClearDelay: number;
	autoLockOnInactivity: boolean;
	autoLockTimeout: number;
	confirmSensitiveActions: boolean;
}

export interface SecurityConfig {
	onPasswordVisibilityChange?: (visible: boolean) => void;
	onClipboardCopy?: (field: string) => void;
	onAutoLock?: () => void;
}

export class SecurityManager {
	private settings: SecuritySettings;
	private activityTimer: number | null = null;
	private autoLockTimer: number | null = null;
	private clipboardTimer: number | null = null;
	private config: SecurityConfig;
	private isPasswordVisible: boolean = false;
	private currentPasswordField: string | null = null;
	private readonly activityHandler = (): void => this.recordActivity();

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
		void navigator.clipboard.writeText(text).catch(() => {
			new Notice('Failed to copy to clipboard');
		});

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
			window.clearTimeout(this.clipboardTimer);
		}

		const delayMs = this.settings.clipboardClearDelay * 1000;

		this.clipboardTimer = window.setTimeout(() => {
			this.clearClipboard();
		}, delayMs);
	}

	private clearClipboard(): void {
		void navigator.clipboard.writeText('').catch(() => undefined);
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
			window.clearTimeout(this.activityTimer);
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
		if (this.settings.autoHidePassword && this.isPasswordVisible) {
			this.resetPasswordHideTimer();
		}

		if (this.settings.autoLockOnInactivity) {
			this.scheduleAutoLock();
		}
	}

	private resetPasswordHideTimer(): void {
		if (this.activityTimer) {
			window.clearTimeout(this.activityTimer);
		}
		this.schedulePasswordHide();
	}

	private scheduleAutoLock(): void {
		if (this.autoLockTimer) {
			window.clearTimeout(this.autoLockTimer);
		}

		const timeoutMs = this.settings.autoLockTimeout * 60 * 1000;
		if (timeoutMs <= 0) {
			return;
		}

		this.autoLockTimer = window.setTimeout(() => {
			this.forceHideAllPasswords();
			this.config.onAutoLock?.();
		}, timeoutMs);
	}

	private setupActivityDetection(): void {
		if (typeof window === 'undefined') return;

		const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
		
		events.forEach(event => {
			window.addEventListener(event, this.activityHandler, { passive: true });
		});

		if (this.settings.autoLockOnInactivity) {
			this.scheduleAutoLock();
		}
	}

	private restartActivityDetection(): void {
		if (this.activityTimer) {
			window.clearTimeout(this.activityTimer);
		}
		if (this.autoLockTimer) {
			window.clearTimeout(this.autoLockTimer);
			this.autoLockTimer = null;
		}

		if (this.settings.autoLockOnInactivity) {
			this.scheduleAutoLock();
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

	destroy(): void {
		if (this.activityTimer) {
			window.clearTimeout(this.activityTimer);
		}
		if (this.autoLockTimer) {
			window.clearTimeout(this.autoLockTimer);
		}
		
		if (this.clipboardTimer) {
			window.clearTimeout(this.clipboardTimer);
		}

		const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
		events.forEach(event => {
			window.removeEventListener(event, this.activityHandler);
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
		autoLockOnInactivity: false,
		autoLockTimeout: 5,
		confirmSensitiveActions: true,
	};
}
