/**
 * Settings Manager Utility
 * Handles settings persistence, validation, and management operations
 */

import { App, Notice } from 'obsidian';
import { PasswordCardManagerSettings, FilePathConfig } from '../types';

export interface SettingsValidationResult {
	isValid: boolean;
	errors: string[];
	warnings: string[];
}

export interface FilePathValidationResult {
	isValid: boolean;
	path: string;
	error?: string;
	isRelative: boolean;
	normalizedPath?: string;
}

/**
 * Default settings configuration
 */
export const DEFAULT_SETTINGS: PasswordCardManagerSettings = {
	// Storage settings
	storageFolder: 'Password Cards',
	storageFilePaths: [],
	defaultStoragePath: '',
	
	// Language settings
	language: 'auto',
	
	// Encryption settings
	enableEncryption: false,
	encryptionKeyHint: '',
	rememberEncryptionKey: false,
	encryptionKeyTimeout: 5,
	
	// Security settings
	autoLockTimeout: 5,
	showPasswordPreview: false,
	clipboardClearTimeout: 30,
	autoHidePassword: true,
	autoHideTimeout: 30,
	passwordStrengthIndicator: true,
	confirmSensitiveActions: true,
	antiScreenshotProtection: false,
	
	// UI settings
	defaultCardTemplate: 'default',
	cardLayoutPreference: 'grid',
	passwordVisibilityDefault: 'hidden',
	themeColor: 'default',
	
	// Advanced settings
	confirmBeforeDelete: true,
	enableAutoBackup: false,
	backupFrequency: 24,
	maxBackupCount: 10,
	autoBackupPath: 'Password XL Backup',
	
	// Import/Export settings
	enableExportEncryption: true,
	exportIncludeMetadata: false,
};

/**
 * Settings Manager Class
 * Manages all settings operations including validation, persistence, and file path management
 */
export class SettingsManager {
	private app: App;
	private settings: PasswordCardManagerSettings;
	private saveCallback: (settings: PasswordCardManagerSettings) => Promise<void>;

	constructor(
		app: App,
		settings: PasswordCardManagerSettings,
		saveCallback: (settings: PasswordCardManagerSettings) => Promise<void>
	) {
		this.app = app;
		this.settings = settings;
		this.saveCallback = saveCallback;
	}

	/**
	 * Gets current settings
	 */
	getSettings(): PasswordCardManagerSettings {
		return { ...this.settings };
	}

	/**
	 * Updates settings and saves them
	 */
	async updateSettings(updates: Partial<PasswordCardManagerSettings>): Promise<void> {
		const validation = this.validateSettings(updates);
		
		if (!validation.isValid) {
			throw new Error(`Settings validation failed: ${validation.errors.join(', ')}`);
		}

		Object.assign(this.settings, updates);
		await this.saveCallback(this.settings);

		if (validation.warnings.length > 0) {
			new Notice(`Settings updated with warnings: ${validation.warnings.join(', ')}`);
		}
	}

	/**
	 * Validates settings before applying
	 */
	private validateSettings(updates: Partial<PasswordCardManagerSettings>): SettingsValidationResult {
		const result: SettingsValidationResult = {
			isValid: true,
			errors: [],
			warnings: [],
		};

		// Validate timeout values
		if ('autoLockTimeout' in updates && updates.autoLockTimeout! < 0) {
			result.errors.push('Auto-lock timeout cannot be negative');
		}

		if ('clipboardClearTimeout' in updates && updates.clipboardClearTimeout! < 0) {
			result.errors.push('Clipboard clear timeout cannot be negative');
		}

		if ('encryptionKeyTimeout' in updates && updates.encryptionKeyTimeout! < 0) {
			result.errors.push('Encryption key timeout cannot be negative');
		}

		// Validate file paths
		if ('storageFilePaths' in updates) {
			const paths = updates.storageFilePaths!;
			if (!Array.isArray(paths)) {
				result.errors.push('Storage file paths must be an array');
			} else {
				for (const pathConfig of paths) {
					const validation = this.validateFilePathConfig(pathConfig);
					if (!validation.isValid) {
						result.errors.push(`Invalid file path: ${validation.error}`);
					}
				}
			}
		}

		// Validate backup settings
		if ('backupFrequency' in updates && updates.backupFrequency! < 1) {
			result.errors.push('Backup frequency must be at least 1 hour');
		}

		if ('maxBackupCount' in updates && updates.maxBackupCount! < 1) {
			result.errors.push('Maximum backup count must be at least 1');
		}

		// Validate encryption settings consistency
		if ('enableEncryption' in updates && updates.enableEncryption && !this.settings.encryptionKeyHint) {
			result.warnings.push('Encryption enabled but no key hint set - consider setting a hint for key recovery');
		}

		result.isValid = result.errors.length === 0;
		return result;
	}

	/**
	 * Validates a single file path configuration
	 */
	validateFilePathConfig(pathConfig: FilePathConfig): FilePathValidationResult {
		const result: FilePathValidationResult = {
			isValid: false,
			path: pathConfig.path,
			isRelative: pathConfig.isRelative,
		};

		if (!pathConfig.path || pathConfig.path.trim().length === 0) {
			result.error = 'Path cannot be empty';
			return result;
		}

		if (!pathConfig.name || pathConfig.name.trim().length === 0) {
			result.error = 'Name cannot be empty';
			return result;
		}

		try {
			if (pathConfig.isRelative) {
				// Validate relative path
				const normalized = this.normalizeRelativePath(pathConfig.path);
				result.normalizedPath = normalized;
				result.isValid = true;
			} else {
				// Validate absolute path
				if (!this.isValidAbsolutePath(pathConfig.path)) {
					result.error = 'Invalid absolute path format';
					return result;
				}
				result.normalizedPath = pathConfig.path;
				result.isValid = true;
			}
		} catch (error) {
			result.error = `Path validation error: ${(error as Error).message}`;
			return result;
		}

		return result;
	}

	/**
	 * Validates a file path string
	 */
	validateFilePath(path: string): FilePathValidationResult {
		const result: FilePathValidationResult = {
			isValid: false,
			path: path,
			isRelative: false,
		};

		if (!path || path.trim().length === 0) {
			result.error = 'Path cannot be empty';
			return result;
		}

		try {
			// Check if it's an absolute path
			if (this.isAbsolutePath(path)) {
				if (!this.isValidAbsolutePath(path)) {
					result.error = 'Invalid absolute path format';
					return result;
				}
				result.isRelative = false;
				result.normalizedPath = path;
			} else {
				// Treat as relative path
				const normalized = this.normalizeRelativePath(path);
				result.isRelative = true;
				result.normalizedPath = normalized;
			}

			result.isValid = true;
		} catch (error) {
			result.error = `Path validation error: ${(error as Error).message}`;
			return result;
		}

		return result;
	}

	/**
	 * Checks if a path is an absolute path
	 */
	private isAbsolutePath(path: string): boolean {
		// Windows absolute paths: C:\ or C:/ 
		if (/^[a-zA-Z]:[\/\\]/.test(path)) return true;
		// Unix absolute paths: /path
		if (path.startsWith('/')) return true;
		return false;
	}

	/**
	 * Validates an absolute path format
	 */
	private isValidAbsolutePath(path: string): boolean {
		if (!this.isAbsolutePath(path)) return false;

		// Check for invalid characters
		const invalidChars = /[<>:"|?*]/;
		if (invalidChars.test(path)) {
			return false;
		}

		// Check for reserved device names on Windows
		const reservedNames = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(\.|$)/i;
		if (reservedNames.test(path)) {
			return false;
		}

		return true;
	}

	/**
	 * Normalizes a relative path
	 */
	private normalizeRelativePath(path: string): string {
		// Remove leading slashes and dots
		let normalized = path.replace(/^\.?[\/\\]?/, '');
		
		// Replace backslashes with forward slashes
		normalized = normalized.replace(/\\/g, '/');
		
		// Remove trailing slashes
		normalized = normalized.replace(/\/+$/, '');
		
		// Remove duplicate slashes
		normalized = normalized.replace(/\/+/g, '/');
		
		return normalized;
	}

	/**
	 * Adds a new file path to storage paths
	 */
	async addStorageFilePath(pathConfig: FilePathConfig): Promise<void> {
		const validation = this.validateFilePathConfig(pathConfig);
		
		if (!validation.isValid) {
			throw new Error(`Invalid file path: ${validation.error}`);
		}

		// Check for duplicate paths
		const exists = this.settings.storageFilePaths.some(
			p => p.path === pathConfig.path
		);

		if (exists) {
			throw new Error('File path already exists in settings');
		}

		this.settings.storageFilePaths.push({
			...pathConfig,
			createdAt: Date.now(),
			lastAccessed: Date.now(),
		});

		await this.saveCallback(this.settings);
	}

	/**
	 * Removes a file path from storage paths
	 */
	async removeStorageFilePath(path: string): Promise<void> {
		const index = this.settings.storageFilePaths.findIndex(
			p => p.path === path
		);

		if (index === -1) {
			throw new Error('File path not found in settings');
		}

		this.settings.storageFilePaths.splice(index, 1);

		// Update default path if needed
		if (this.settings.defaultStoragePath === path) {
			this.settings.defaultStoragePath = this.settings.storageFilePaths[0]?.path || '';
		}

		await this.saveCallback(this.settings);
	}

	/**
	 * Updates a file path configuration
	 */
	async updateStorageFilePath(path: string, updates: Partial<FilePathConfig>): Promise<void> {
		const index = this.settings.storageFilePaths.findIndex(
			p => p.path === path
		);

		if (index === -1) {
			throw new Error('File path not found in settings');
		}

		const existing = this.settings.storageFilePaths[index];
		if (!existing) {
			throw new Error('File path configuration not found');
		}

		const updated: FilePathConfig = {
			path: updates.path ?? existing.path,
			name: updates.name ?? existing.name,
			isRelative: updates.isRelative ?? existing.isRelative,
			createdAt: updates.createdAt ?? existing.createdAt,
			lastAccessed: Date.now(),
		};

		const validation = this.validateFilePathConfig(updated);
		
		if (!validation.isValid) {
			throw new Error(`Invalid file path: ${validation.error}`);
		}

		this.settings.storageFilePaths[index] = updated;
		await this.saveCallback(this.settings);
	}

	/**
	 * Sets the default storage path
	 */
	async setDefaultStoragePath(path: string): Promise<void> {
		const exists = this.settings.storageFilePaths.some(
			p => p.path === path
		);

		if (!exists) {
			throw new Error('Cannot set non-existent path as default');
		}

		this.settings.defaultStoragePath = path;
		await this.saveCallback(this.settings);
	}

	/**
	 * Exports settings to JSON string
	 */
	exportSettings(excludeSensitive: boolean = true): string {
		const exportData = { ...this.settings };

		if (excludeSensitive) {
			delete exportData.encryptionKeyHint;
		}

		return JSON.stringify(exportData, null, 2);
	}

	/**
	 * Imports settings from JSON string
	 */
	async importSettings(jsonData: string, mergeWithExisting: boolean = false): Promise<void> {
		try {
			const imported = JSON.parse(jsonData) as PasswordCardManagerSettings;

			// Validate imported settings
			const validation = this.validateSettings(imported);
			if (!validation.isValid) {
				throw new Error(`Invalid settings: ${validation.errors.join(', ')}`);
			}

			if (mergeWithExisting) {
				// Merge with existing settings
				Object.assign(this.settings, imported);
			} else {
				// Replace all settings
				this.settings = { ...DEFAULT_SETTINGS, ...imported };
			}

			await this.saveCallback(this.settings);
			new Notice('Settings imported successfully');
		} catch (error) {
			throw new Error(`Failed to import settings: ${(error as Error).message}`);
		}
	}

	/**
	 * Resets settings to defaults
	 */
	async resetToDefaults(): Promise<void> {
		this.settings = { ...DEFAULT_SETTINGS };
		await this.saveCallback(this.settings);
		new Notice('Settings reset to defaults');
	}

	/**
	 * Gets storage statistics
	 */
	getStorageStats(): {
		totalPaths: number;
		relativePaths: number;
		absolutePaths: number;
		defaultPath: string;
	} {
		return {
			totalPaths: this.settings.storageFilePaths.length,
			relativePaths: this.settings.storageFilePaths.filter(p => p.isRelative).length,
			absolutePaths: this.settings.storageFilePaths.filter(p => !p.isRelative).length,
			defaultPath: this.settings.defaultStoragePath || 'Not set',
		};
	}

	/**
	 * Checks if encryption is properly configured
	 */
	isEncryptionConfigured(): boolean {
		return this.settings.enableEncryption === true && 
			   !!this.settings.encryptionKeyHint && 
			   this.settings.encryptionKeyHint.length > 0;
	}

	/**
	 * Gets encryption status
	 */
	getEncryptionStatus(): {
		enabled: boolean;
		configured: boolean;
		hasKeyHint: boolean;
		rememberKey: boolean;
	} {
		return {
			enabled: this.settings.enableEncryption,
			configured: this.isEncryptionConfigured(),
			hasKeyHint: !!this.settings.encryptionKeyHint,
			rememberKey: this.settings.rememberEncryptionKey,
		};
	}
}

/**
 * Creates a file path configuration object
 */
export function createFilePathConfig(
	path: string,
	name: string,
	isRelative: boolean = true
): FilePathConfig {
	return {
		path,
		name,
		isRelative,
		createdAt: Date.now(),
		lastAccessed: Date.now(),
	};
}

/**
 * Validates settings values
 */
export function validateSettingsValue(key: string, value: any): boolean {
	switch (key) {
		case 'autoLockTimeout':
		case 'clipboardClearTimeout':
		case 'encryptionKeyTimeout':
			return typeof value === 'number' && value >= 0;
		
		case 'enableEncryption':
		case 'showPasswordPreview':
		case 'rememberEncryptionKey':
		case 'confirmBeforeDelete':
		case 'enableAutoBackup':
		case 'enableExportEncryption':
		case 'exportIncludeMetadata':
			return typeof value === 'boolean';
		
		case 'storageFolder':
		case 'defaultCardTemplate':
		case 'encryptionKeyHint':
		case 'themeColor':
			return typeof value === 'string' && value.length > 0;
		
		case 'cardLayoutPreference':
			return value === 'grid' || value === 'list';
		
		case 'passwordVisibilityDefault':
			return value === 'hidden' || value === 'visible';
		
		case 'storageFilePaths':
			return Array.isArray(value);
		
		default:
			return true;
	}
}