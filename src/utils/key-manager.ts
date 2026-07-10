/**
 * Key management utilities for password encryption
 * Handles secure key storage, validation, and session management
 */

import { hashPassword } from './encryption';

export interface KeyHint {
	id: string;
	hint: string;
	created: number;
	lastUsed: number;
}

export interface KeyValidationResult {
	isValid: boolean;
	strength: 'weak' | 'fair' | 'good' | 'strong';
	errors: string[];
	warnings: string[];
}

const SESSION_STORAGE_KEY = 'password-xl-key-session';
const KEY_HINT_STORAGE_KEY = 'password-xl-key-hints';
const MIN_KEY_LENGTH = 12;

/**
 * Validates encryption key strength and provides feedback
 * @param key The encryption key to validate
 * @returns Validation result with strength assessment
 */
export function validateEncryptionKey(key: string): KeyValidationResult {
	const result: KeyValidationResult = {
		isValid: true,
		strength: 'weak',
		errors: [],
		warnings: [],
	};

	if (!key || key.trim().length === 0) {
		result.isValid = false;
		result.errors.push('Encryption key cannot be empty');
		return result;
	}

	if (key.length < MIN_KEY_LENGTH) {
		result.isValid = false;
		result.errors.push(`Encryption key must be at least ${MIN_KEY_LENGTH} characters`);
	}

	const hasUpperCase = /[A-Z]/.test(key);
	const hasLowerCase = /[a-z]/.test(key);
	const hasNumbers = /\d/.test(key);
	const hasSpecialChars = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(key);
	const hasSpaces = /\s/.test(key);

	const varietyCount = [hasUpperCase, hasLowerCase, hasNumbers, hasSpecialChars].filter(Boolean).length;

	if (varietyCount < 2) {
		result.warnings.push('Consider using a mix of uppercase, lowercase, numbers, and special characters');
	}

	if (hasSpaces) {
		result.warnings.push('Spaces in encryption key may cause issues');
	}

	if (key.length < 16) {
		result.warnings.push('Longer keys provide better security (16+ characters recommended)');
	}

	if (result.errors.length === 0) {
		if (varietyCount >= 3 && key.length >= 16) {
			result.strength = 'strong';
		} else if (varietyCount >= 2 && key.length >= 14) {
			result.strength = 'good';
		} else if (varietyCount >= 2 && key.length >= 12) {
			result.strength = 'fair';
		} else {
			result.strength = 'weak';
		}
	}

	return result;
}

/**
 * Creates a key hint for password recovery (stored, not the actual key)
 * @param key The encryption key
 * @param hint The user-provided hint
 * @returns Key hint object
 */
export function createKeyHint(key: string, hint: string): KeyHint {
	const keyHash = hashPassword(key);
	
	return {
		id: Date.now().toString(),
		hint: hint.trim(),
		created: Date.now(),
		lastUsed: Date.now(),
	};
}

/**
 * Stores key hint in localStorage for recovery assistance
 * @param keyHint The key hint to store
 */
export function storeKeyHint(keyHint: KeyHint): void {
	try {
		const existingHints = getStoredKeyHints();
		existingHints.push(keyHint);
		localStorage.setItem(KEY_HINT_STORAGE_KEY, JSON.stringify(existingHints));
	} catch (error) {
		console.error('Failed to store key hint:', error);
	}
}

/**
 * Retrieves stored key hints
 * @returns Array of stored key hints
 */
export function getStoredKeyHints(): KeyHint[] {
	try {
		const stored = localStorage.getItem(KEY_HINT_STORAGE_KEY);
		return stored ? JSON.parse(stored) : [];
	} catch (error) {
		console.error('Failed to retrieve key hints:', error);
		return [];
	}
}

/**
 * Clears all stored key hints
 */
export function clearKeyHints(): void {
	try {
		localStorage.removeItem(KEY_HINT_STORAGE_KEY);
	} catch (error) {
		console.error('Failed to clear key hints:', error);
	}
}

/**
 * Stores encryption key in session storage (temporary, cleared on browser close)
 * @param key The encryption key to store
 */
export function storeKeyInSession(key: string): void {
	try {
		sessionStorage.setItem(SESSION_STORAGE_KEY, key);
	} catch (error) {
		console.error('Failed to store key in session:', error);
	}
}

/**
 * Retrieves encryption key from session storage
 * @returns The stored encryption key or null if not found
 */
export function getKeyFromSession(): string | null {
	try {
		return sessionStorage.getItem(SESSION_STORAGE_KEY);
	} catch (error) {
		console.error('Failed to retrieve key from session:', error);
		return null;
	}
}

/**
 * Clears encryption key from session storage
 */
export function clearKeyFromSession(): void {
	try {
		sessionStorage.removeItem(SESSION_STORAGE_KEY);
	} catch (error) {
		console.error('Failed to clear key from session:', error);
	}
}

/**
 * Checks if a key is currently stored in session
 * @returns True if a key exists in session storage
 */
export function hasKeyInSession(): boolean {
	return getKeyFromSession() !== null;
}

/**
 * Generates a random strong encryption key
 * @param length Length of the key to generate (default 20)
 * @returns Randomly generated encryption key
 */
export function generateRandomKey(length: number = 20): string {
	const charset = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*';
	const array = new Uint8Array(length);
	crypto.getRandomValues(array);
	
	return Array.from(array)
		.map((b) => charset[b % charset.length])
		.join('');
}

/**
 * Creates a human-readable key strength description
 * @param strength The strength level
 * @returns Human-readable description
 */
export function getStrengthDescription(strength: KeyValidationResult['strength']): string {
	switch (strength) {
		case 'strong':
			return 'Strong - Excellent security';
		case 'good':
			return 'Good - Adequate security';
		case 'fair':
			return 'Fair - Minimum security requirements met';
		case 'weak':
			return 'Weak - Does not meet security requirements';
		default:
			return 'Unknown strength';
	}
}

/**
 * Exports key hints for backup
 * @returns JSON string of all key hints
 */
export function exportKeyHints(): string {
	try {
		const hints = getStoredKeyHints();
		return JSON.stringify(hints, null, 2);
	} catch (error) {
		console.error('Failed to export key hints:', error);
		return '[]';
	}
}

/**
 * Imports key hints from backup
 * @param jsonData JSON string of key hints
 * @returns Number of hints imported
 */
export function importKeyHints(jsonData: string): number {
	try {
		const hints = JSON.parse(jsonData) as KeyHint[];
		if (!Array.isArray(hints)) {
			throw new Error('Invalid key hints format');
		}

		let count = 0;
		for (const hint of hints) {
			if (hint.id && hint.hint) {
				storeKeyHint(hint);
				count++;
			}
		}
		return count;
	} catch (error) {
		console.error('Failed to import key hints:', error);
		return 0;
	}
}

/**
 * Manages the encryption key lifecycle
 */
export class KeyManager {
	private currentKey: string | null = null;
	private keyTimeout: number | null = null;
	private readonly AUTO_LOCK_DEFAULT = 5 * 60 * 1000; // 5 minutes

	/**
	 * Sets the current encryption key and optionally auto-lock timeout
	 * @param key The encryption key
	 * @param autoLockMs Auto-lock timeout in milliseconds (0 to disable)
	 */
	setKey(key: string, autoLockMs: number = this.AUTO_LOCK_DEFAULT): void {
		this.currentKey = key;
		storeKeyInSession(key);

		if (this.keyTimeout) {
			clearTimeout(this.keyTimeout);
		}

		if (autoLockMs > 0) {
			this.keyTimeout = window.setTimeout(() => {
				this.clearKey();
			}, autoLockMs);
		}
	}

	/**
	 * Gets the current encryption key
	 * @returns The current key or null if not set
	 */
	getKey(): string | null {
		if (this.currentKey) {
			return this.currentKey;
		}
		return getKeyFromSession();
	}

	/**
	 * Checks if a key is currently available
	 * @returns True if a key is available
	 */
	hasKey(): boolean {
		return this.getKey() !== null;
	}

	/**
	 * Clears the current encryption key
	 */
	clearKey(): void {
		this.currentKey = null;
		clearKeyFromSession();
		
		if (this.keyTimeout) {
			clearTimeout(this.keyTimeout);
			this.keyTimeout = null;
		}
	}

	/**
	 * Refreshes the auto-lock timer
	 * @param autoLockMs Auto-lock timeout in milliseconds
	 */
	refreshKeyTimer(autoLockMs: number = this.AUTO_LOCK_DEFAULT): void {
		if (this.currentKey && autoLockMs > 0) {
			if (this.keyTimeout) {
				clearTimeout(this.keyTimeout);
			}
			
			this.keyTimeout = window.setTimeout(() => {
				this.clearKey();
			}, autoLockMs);
		}
	}
}