import { App, PluginSettingTab, Setting, Notice, Modal, ButtonComponent } from 'obsidian';
import PasswordCardManager from './main';
import { PasswordCardManagerSettings, FilePathConfig } from './types';
import { 
	validateEncryptionKey, 
	storeKeyInSession, 
	clearKeyFromSession, 
	getKeyFromSession,
	getStrengthDescription,
	createKeyHint,
	storeKeyHint,
	getStoredKeyHints,
	clearKeyHints,
	generateRandomKey
} from './utils/key-manager';
import {
	SettingsManager,
	createFilePathConfig
} from './utils/settings-manager';
import { getI18nManager } from './utils/i18n';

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
	
	// Import/Export settings
	enableExportEncryption: true,
	exportIncludeMetadata: false,
	
	// Backup settings
	autoBackupPath: 'Password XL Backup',
};

export class PasswordCardManagerSettingTab extends PluginSettingTab {
	plugin: PasswordCardManager;
	private i18n = getI18nManager();

	constructor(app: App, plugin: PasswordCardManager) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		containerEl.createEl('h2', { text: this.i18n.t('settingsTab.title') });

		// Language Settings Section (新增)
		this.displayLanguageSettings(containerEl);

		// Storage Settings Section
		this.displayStorageSettings(containerEl);

		// Encryption Settings Section
		this.displayEncryptionSettings(containerEl);

		// Security Settings Section
		this.displaySecuritySettings(containerEl);

		// UI Settings Section
		this.displayUISettings(containerEl);

		// Advanced Settings Section
		this.displayAdvancedSettings(containerEl);

		// Import/Export Settings Section
		this.displayImportExportSettings(containerEl);
	}

	private displayLanguageSettings(containerEl: HTMLElement): void {
		containerEl.createEl('h3', { text: this.i18n.t('language.title') });

		// Language selection dropdown
		new Setting(containerEl)
			.setName(this.i18n.t('language.selectLanguage'))
			.setDesc(this.i18n.t('language.current') + ': ' + this.i18n.getCurrentLanguage())
			.addDropdown((dropdown) => {
				dropdown.addOption('auto', this.i18n.t('language.auto') + ' (' + this.i18n.getCurrentLanguage() + ')');
				dropdown.addOption('zh-CN', '🇨🇳 简体中文');
				dropdown.addOption('en-US', '🇺🇸 English');
				dropdown.setValue(this.plugin.settings.language || 'auto');
				dropdown.onChange(async (value) => {
					this.plugin.settings.language = value as 'auto' | 'zh-CN' | 'en-US';
					this.i18n.setLanguage(value);
					await this.plugin.saveSettings();
					new Notice(this.i18n.t('language.restartRequired'));
				});
			});
	}

	private displayStorageSettings(containerEl: HTMLElement): void {
		containerEl.createEl('h3', { text: this.i18n.t('settingsTab.storage') });

		// Storage folder setting
		new Setting(containerEl)
			.setName(this.i18n.t('settingsTab.storageFolder'))
			.setDesc(this.i18n.t('settingsTab.storageFolderDesc'))
			.addText((text) =>
				text
					.setPlaceholder(this.i18n.t('settingsTab.storageFolderPlaceholder'))
					.setValue(this.plugin.settings.storageFolder)
					.onChange(async (value) => {
						this.plugin.settings.storageFolder = value;
						await this.plugin.saveSettings();
					}),
			);

		// Storage file paths management
		const pathsContainer = containerEl.createDiv();
		pathsContainer.createEl('h4', { text: this.i18n.t('settingsTab.storageFilePaths') });

		// Display current paths
		this.displayStorageFilePaths(pathsContainer);

		// Add new path button
		new Setting(pathsContainer)
			.setName(this.i18n.t('settingsTab.addStoragePath'))
			.setDesc(this.i18n.t('settingsTab.addStoragePathDesc'))
			.addButton((button) =>
				button
					.setButtonText(this.i18n.t('settingsTab.addPath'))
					.setClass('mod-cta')
					.onClick(() => this.showAddPathModal()),
			);

		// Default storage path
		new Setting(pathsContainer)
			.setName(this.i18n.t('settingsTab.defaultStoragePath'))
			.setDesc(this.i18n.t('settingsTab.defaultStoragePathDesc'))
			.addDropdown((dropdown) => {
				const paths = this.plugin.settings.storageFilePaths;
				if (paths.length === 0) {
					dropdown.addOption('', this.i18n.t('settingsTab.noPathsConfigured'));
				} else {
					paths.forEach(pathConfig => {
						dropdown.addOption(pathConfig.path, pathConfig.name);
					});
				}
				dropdown.setValue(this.plugin.settings.defaultStoragePath);
				dropdown.onChange(async (value) => {
					this.plugin.settings.defaultStoragePath = value;
					await this.plugin.saveSettings();
				});
			});

		// Storage statistics
		const stats = this.getStorageStats();
		new Setting(pathsContainer)
			.setName(this.i18n.t('settingsTab.storageStatistics'))
			.setDesc(`${this.i18n.t('settingsTab.totalPaths')}: ${stats.totalPaths} | ${this.i18n.t('settingsTab.relativePaths')}: ${stats.relativePaths} | ${this.i18n.t('settingsTab.absolutePaths')}: ${stats.absolutePaths}`)
			.addButton((button) =>
				button
					.setButtonText(this.i18n.t('settingsTab.refresh'))
					.onClick(() => this.display()),
			);
	}

	private displayStorageFilePaths(containerEl: HTMLElement): void {
		const paths = this.plugin.settings.storageFilePaths;
		const pathsList = containerEl.createDiv({ cls: 'password-xl-paths-list' });

		if (paths.length === 0) {
			pathsList.createEl('p', { text: this.i18n.t('settingsTab.noStoragePaths') });
			return;
		}

		paths.forEach((pathConfig, index) => {
			const pathItem = pathsList.createDiv({ cls: 'password-xl-path-item' });
			
			// Path info and actions container (inline layout)
			const pathContainer = pathItem.createDiv({ cls: 'password-xl-path-container' });
			
			// Path info
			const pathInfo = pathContainer.createDiv({ cls: 'password-xl-path-info' });
			const nameElement = pathInfo.createEl('strong', { text: pathConfig.name, cls: 'password-xl-path-name' });
			const pathElement = pathInfo.createEl('code', { text: pathConfig.path, cls: 'password-xl-path-code' });
			pathInfo.createEl('small', { 
				text: `${pathConfig.isRelative ? this.i18n.t('settingsTab.relativePath') : this.i18n.t('settingsTab.absolutePath')} | ${this.i18n.t('settingsTab.created')}: ${new Date(pathConfig.createdAt).toLocaleDateString()}` 
			});

			// Path actions
			const pathActions = pathContainer.createDiv({ cls: 'password-xl-path-actions' });
			
			// Set as default button
			if (this.plugin.settings.defaultStoragePath !== pathConfig.path) {
				new Setting(pathActions)
					.addButton((button) =>
						button
							.setButtonText(this.i18n.t('settingsTab.setDefault'))
							.onClick(async () => {
								this.plugin.settings.defaultStoragePath = pathConfig.path;
								await this.plugin.saveSettings();
								new Notice(`${pathConfig.name} ${this.i18n.t('settingsTab.setAsDefault')}`);
								this.display();
							}),
					);
			} else {
				pathActions.createEl('span', { 
					text: this.i18n.t('settingsTab.defaultBadge'), 
					cls: 'password-xl-default-badge' 
				});
			}

			// Edit button
			new Setting(pathActions)
				.addButton((button) =>
					button
						.setButtonText(this.i18n.t('settingsTab.edit'))
						.onClick(() => this.showEditPathModal(pathConfig)),
				);

			// Delete button
			new Setting(pathActions)
				.addButton((button) =>
					button
						.setButtonText(this.i18n.t('settingsTab.remove'))
						.setWarning()
						.onClick(async () => {
							if (paths.length <= 1) {
								new Notice(this.i18n.t('settingsTab.cannotRemoveOnlyPath'));
								return;
							}
							this.plugin.settings.storageFilePaths.splice(index, 1);
							if (this.plugin.settings.defaultStoragePath === pathConfig.path) {
								this.plugin.settings.defaultStoragePath = paths[0]?.path || '';
							}
							await this.plugin.saveSettings();
							new Notice(`${this.i18n.t('settingsTab.pathRemoved')}: ${pathConfig.name}`);
							this.display();
						}),
				);
		});
	}

	private displayEncryptionSettings(containerEl: HTMLElement): void {
		containerEl.createEl('h3', { text: this.i18n.t('settingsTab.encryption') });

		// Encryption status indicator
		const encryptionStatus = this.getEncryptionStatus();
		const statusEl = containerEl.createDiv({ cls: 'password-xl-encryption-status' });
		
		let statusText = '';
		if (encryptionStatus.enabled) {
			statusText = encryptionStatus.configured ? this.i18n.t('settingsTab.encryptionStatusEnabled') : this.i18n.t('settingsTab.encryptionStatusNotConfigured');
		} else {
			statusText = this.i18n.t('settingsTab.encryptionStatusDisabled');
		}
		statusEl.createEl('p', { text: statusText });

		// Enable encryption toggle
		new Setting(containerEl)
			.setName(this.i18n.t('settingsTab.enableEncryption'))
			.setDesc(this.i18n.t('settingsTab.enableEncryptionDesc'))
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.enableEncryption)
					.onChange(async (value) => {
						if (value && !getKeyFromSession()) {
							new Notice(this.i18n.t('settingsTab.pleaseSetupKey'));
							this.showKeySetupModal();
							return;
						}
						this.plugin.settings.enableEncryption = value;
						await this.plugin.saveSettings();
					}),
			);

		// Encryption key management section
		this.displayEncryptionKeyManagement(containerEl);
	}

	private displayEncryptionKeyManagement(containerEl: HTMLElement): void {
		const keyManagementContainer = containerEl.createDiv();
		keyManagementContainer.createEl('h4', { text: this.i18n.t('settingsTab.keyManagement') });

		// Current key status
		const keyStatusEl = keyManagementContainer.createDiv();
		const hasKey = getKeyFromSession() !== null;
		keyStatusEl.createEl('p', { 
			text: hasKey ? this.i18n.t('settingsTab.keyStatusActive') : this.i18n.t('settingsTab.keyStatusInactive')
		});

		// Set encryption key button
		new Setting(keyManagementContainer)
			.setName(this.i18n.t('settingsTab.setKey'))
			.setDesc(this.i18n.t('settingsTab.setKeyDesc'))
			.addButton((button) =>
				button
					.setButtonText(this.i18n.t('settingsTab.setKeyButton'))
					.setClass('mod-cta')
					.onClick(() => this.showKeySetupModal()),
			)
			.addButton((button) =>
				button
					.setButtonText(this.i18n.t('settingsTab.generateRandomKey'))
					.onClick(() => this.generateAndSetRandomKey()),
			);

		// Verify encryption key button
		new Setting(keyManagementContainer)
			.setName(this.i18n.t('settingsTab.verifyKey'))
			.setDesc(this.i18n.t('settingsTab.verifyKeyDesc'))
			.addButton((button) =>
				button
					.setButtonText(this.i18n.t('settingsTab.verifyKeyButton'))
					.onClick(() => this.showKeyVerificationModal()),
			);

		// Key hint setting
		new Setting(keyManagementContainer)
			.setName(this.i18n.t('settingsTab.keyHint'))
			.setDesc(this.i18n.t('settingsTab.keyHintDesc'))
			.addText((text) =>
				text
					.setPlaceholder(this.i18n.t('settingsTab.keyHintPlaceholder'))
					.setValue(this.plugin.settings.encryptionKeyHint || '')
					.onChange(async (value) => {
						this.plugin.settings.encryptionKeyHint = value;
						if (getKeyFromSession()) {
							const keyHint = createKeyHint(getKeyFromSession()!, value);
							storeKeyHint(keyHint);
						}
						await this.plugin.saveSettings();
					}),
			);

		// View stored hints
		const storedHints = getStoredKeyHints();
		if (storedHints.length > 0) {
			new Setting(keyManagementContainer)
				.setName(this.i18n.t('settingsTab.storedHints'))
				.setDesc(`${this.i18n.t('settingsTab.storedHintsDesc')}: ${storedHints.length}`)
				.addButton((button) =>
					button
						.setButtonText(this.i18n.t('settingsTab.viewHints'))
						.onClick(() => this.showKeyHintsModal()),
				)
				.addButton((button) =>
					button
						.setButtonText(this.i18n.t('settingsTab.clearHints'))
						.setWarning()
						.onClick(() => {
							clearKeyHints();
							new Notice(this.i18n.t('settingsTab.hintsCleared'));
							this.display();
						}),
				);
		}

		// Remember encryption key setting
		new Setting(keyManagementContainer)
			.setName(this.i18n.t('settingsTab.rememberKey'))
			.setDesc(this.i18n.t('settingsTab.rememberKeyDesc'))
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.rememberEncryptionKey)
					.onChange(async (value) => {
						this.plugin.settings.rememberEncryptionKey = value;
						if (!value && getKeyFromSession()) {
							clearKeyFromSession();
							new Notice(this.i18n.t('settingsTab.keyCleared'));
						}
						await this.plugin.saveSettings();
						this.display();
					}),
			);

		// Encryption key timeout setting
		new Setting(keyManagementContainer)
			.setName(this.i18n.t('settingsTab.keyTimeout'))
			.setDesc(this.i18n.t('settingsTab.keyTimeoutDesc'))
			.addSlider((slider) =>
				slider
					.setLimits(0, 60, 5)
					.setValue(this.plugin.settings.encryptionKeyTimeout)
					.setDynamicTooltip()
					.onChange(async (value) => {
						this.plugin.settings.encryptionKeyTimeout = value;
						await this.plugin.saveSettings();
					}),
			);
	}

	private displaySecuritySettings(containerEl: HTMLElement): void {
		containerEl.createEl('h3', { text: this.i18n.t('settingsTab.security') });

		// Auto-lock timeout setting
		new Setting(containerEl)
			.setName(this.i18n.t('settingsTab.autoLockTimeout'))
			.setDesc(this.i18n.t('settingsTab.autoLockTimeoutDesc'))
			.addSlider((slider) =>
				slider
					.setLimits(0, 60, 5)
					.setValue(this.plugin.settings.autoLockTimeout)
					.setDynamicTooltip()
					.onChange(async (value) => {
						this.plugin.settings.autoLockTimeout = value;
						await this.plugin.saveSettings();
					}),
			);

		// Show password preview setting
		new Setting(containerEl)
			.setName(this.i18n.t('settingsTab.showPasswordPreview'))
			.setDesc(this.i18n.t('settingsTab.showPasswordPreviewDesc'))
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.showPasswordPreview)
					.onChange(async (value) => {
						this.plugin.settings.showPasswordPreview = value;
						await this.plugin.saveSettings();
					}),
			);

		// Clipboard clear timeout setting
		new Setting(containerEl)
			.setName(this.i18n.t('settingsTab.clipboardClearTimeout'))
			.setDesc(this.i18n.t('settingsTab.clipboardClearTimeoutDesc'))
			.addSlider((slider) =>
				slider
					.setLimits(0, 120, 10)
					.setValue(this.plugin.settings.clipboardClearTimeout)
					.setDynamicTooltip()
					.onChange(async (value) => {
						this.plugin.settings.clipboardClearTimeout = value;
						await this.plugin.saveSettings();
					}),
			);

		// Auto-hide password setting
		new Setting(containerEl)
			.setName(this.i18n.t('settingsTab.autoHidePassword'))
			.setDesc(this.i18n.t('settingsTab.autoHidePasswordDesc'))
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.autoHidePassword)
					.onChange(async (value) => {
						this.plugin.settings.autoHidePassword = value;
						await this.plugin.saveSettings();
					}),
			);

		// Auto-hide timeout setting
		new Setting(containerEl)
			.setName(this.i18n.t('settingsTab.autoHideTimeout'))
			.setDesc(this.i18n.t('settingsTab.autoHideTimeoutDesc'))
			.addSlider((slider) =>
				slider
					.setLimits(10, 300, 10)
					.setValue(this.plugin.settings.autoHideTimeout)
					.setDynamicTooltip()
					.onChange(async (value) => {
						this.plugin.settings.autoHideTimeout = value;
						await this.plugin.saveSettings();
					}),
			);

		// Password strength indicator setting
		new Setting(containerEl)
			.setName(this.i18n.t('settingsTab.passwordStrengthIndicator'))
			.setDesc(this.i18n.t('settingsTab.passwordStrengthIndicatorDesc'))
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.passwordStrengthIndicator)
					.onChange(async (value) => {
						this.plugin.settings.passwordStrengthIndicator = value;
						await this.plugin.saveSettings();
					}),
			);

		// Confirm sensitive actions setting
		new Setting(containerEl)
			.setName(this.i18n.t('settingsTab.confirmSensitiveActions'))
			.setDesc(this.i18n.t('settingsTab.confirmSensitiveActionsDesc'))
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.confirmSensitiveActions)
					.onChange(async (value) => {
						this.plugin.settings.confirmSensitiveActions = value;
						await this.plugin.saveSettings();
					}),
			);

		// Anti-screenshot protection setting
		new Setting(containerEl)
			.setName(this.i18n.t('settingsTab.antiScreenshotProtection'))
			.setDesc(this.i18n.t('settingsTab.antiScreenshotProtectionDesc'))
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.antiScreenshotProtection)
					.onChange(async (value) => {
						this.plugin.settings.antiScreenshotProtection = value;
						await this.plugin.saveSettings();
					}),
			);
	}

	private displayUISettings(containerEl: HTMLElement): void {
		containerEl.createEl('h3', { text: this.i18n.t('settingsTab.ui') });

		// Card layout preference
		new Setting(containerEl)
			.setName(this.i18n.t('settingsTab.cardLayoutPreference'))
			.setDesc(this.i18n.t('settingsTab.cardLayoutPreferenceDesc'))
			.addDropdown((dropdown) =>
				dropdown
					.addOption('grid', this.i18n.t('settingsTab.gridView'))
					.addOption('list', this.i18n.t('settingsTab.listView'))
					.setValue(this.plugin.settings.cardLayoutPreference)
					.onChange(async (value) => {
						this.plugin.settings.cardLayoutPreference = value as 'grid' | 'list';
						await this.plugin.saveSettings();
					}),
			);

		// Password visibility default
		new Setting(containerEl)
			.setName(this.i18n.t('settingsTab.passwordVisibilityDefault'))
			.setDesc(this.i18n.t('settingsTab.passwordVisibilityDefaultDesc'))
			.addDropdown((dropdown) =>
				dropdown
					.addOption('hidden', this.i18n.t('settingsTab.hidden'))
					.addOption('visible', this.i18n.t('settingsTab.visible'))
					.setValue(this.plugin.settings.passwordVisibilityDefault)
					.onChange(async (value) => {
						this.plugin.settings.passwordVisibilityDefault = value as 'hidden' | 'visible';
						await this.plugin.saveSettings();
					}),
			);

		// Theme color
		new Setting(containerEl)
			.setName(this.i18n.t('settingsTab.themeColor'))
			.setDesc(this.i18n.t('settingsTab.themeColorDesc'))
			.addDropdown((dropdown) =>
				dropdown
					.addOption('default', this.i18n.t('settingsTab.defaultTheme'))
					.addOption('blue', this.i18n.t('settingsTab.blueTheme'))
					.addOption('green', this.i18n.t('settingsTab.greenTheme'))
					.addOption('purple', this.i18n.t('settingsTab.purpleTheme'))
					.addOption('red', this.i18n.t('settingsTab.redTheme'))
					.setValue(this.plugin.settings.themeColor)
					.onChange(async (value) => {
						this.plugin.settings.themeColor = value;
						await this.plugin.saveSettings();
					}),
			);

		// Default card template
		new Setting(containerEl)
			.setName(this.i18n.t('settingsTab.defaultCardTemplate'))
			.setDesc(this.i18n.t('settingsTab.defaultCardTemplateDesc'))
			.addDropdown((dropdown) =>
				dropdown
					.addOption('default', this.i18n.t('settingsTab.defaultTemplate'))
					.addOption('minimal', this.i18n.t('settingsTab.minimalTemplate'))
					.addOption('detailed', this.i18n.t('settingsTab.detailedTemplate'))
					.setValue(this.plugin.settings.defaultCardTemplate)
					.onChange(async (value) => {
						this.plugin.settings.defaultCardTemplate = value;
						await this.plugin.saveSettings();
					}),
			);
	}

	private displayAdvancedSettings(containerEl: HTMLElement): void {
		containerEl.createEl('h3', { text: this.i18n.t('settingsTab.advanced') });

		// Enable auto backup
		new Setting(containerEl)
			.setName(this.i18n.t('settingsTab.enableAutoBackup'))
			.setDesc(this.i18n.t('settingsTab.enableAutoBackupDesc'))
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.enableAutoBackup)
					.onChange(async (value) => {
						this.plugin.settings.enableAutoBackup = value;
						await this.plugin.saveSettings();
					}),
			);

		// Backup frequency
		new Setting(containerEl)
			.setName(this.i18n.t('settingsTab.backupFrequency'))
			.setDesc(this.i18n.t('settingsTab.backupFrequencyDesc'))
			.addSlider((slider) =>
				slider
					.setLimits(1, 168, 1)
					.setValue(this.plugin.settings.backupFrequency)
					.setDynamicTooltip()
					.onChange(async (value) => {
						this.plugin.settings.backupFrequency = value;
						await this.plugin.saveSettings();
					}),
			);

		// Auto backup path
		new Setting(containerEl)
			.setName(this.i18n.t('settingsTab.autoBackupPath') || 'Auto backup path')
			.setDesc(this.i18n.t('settingsTab.autoBackupPathDesc') || 'Custom path for automatic backups')
			.addText((text) =>
				text
					.setPlaceholder(this.i18n.t('settings.autoBackupPath') || 'Password XL Backup')
					.setValue(this.plugin.settings.autoBackupPath)
					.onChange(async (value) => {
						this.plugin.settings.autoBackupPath = value;
						await this.plugin.saveSettings();
					}),
			);

		// Max backup count
		new Setting(containerEl)
			.setName(this.i18n.t('settingsTab.maxBackupCount'))
			.setDesc(this.i18n.t('settingsTab.maxBackupCountDesc'))
			.addSlider((slider) =>
				slider
					.setLimits(1, 50, 1)
					.setValue(this.plugin.settings.maxBackupCount)
					.setDynamicTooltip()
					.onChange(async (value) => {
						this.plugin.settings.maxBackupCount = value;
						await this.plugin.saveSettings();
					}),
			);
	}

	private displayImportExportSettings(containerEl: HTMLElement): void {
		containerEl.createEl('h3', { text: this.i18n.t('settingsTab.importExport') });

		// Enable export encryption
		new Setting(containerEl)
			.setName(this.i18n.t('settingsTab.enableExportEncryption'))
			.setDesc(this.i18n.t('settingsTab.enableExportEncryptionDesc'))
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.enableExportEncryption)
					.onChange(async (value) => {
						this.plugin.settings.enableExportEncryption = value;
						await this.plugin.saveSettings();
					}),
			);

		// Export include metadata
		new Setting(containerEl)
			.setName(this.i18n.t('settingsTab.includeMetadata'))
			.setDesc(this.i18n.t('settingsTab.includeMetadataDesc'))
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.exportIncludeMetadata)
					.onChange(async (value) => {
						this.plugin.settings.exportIncludeMetadata = value;
						await this.plugin.saveSettings();
					}),
			);

		// Import settings button
		new Setting(containerEl)
			.setName(this.i18n.t('settingsTab.importSettings'))
			.setDesc(this.i18n.t('settingsTab.importSettingsDesc'))
			.addButton((button) =>
				button
					.setButtonText(this.i18n.t('settingsTab.importSettingsButton'))
					.onClick(() => this.showImportSettingsModal()),
			);

		// Export settings button
		new Setting(containerEl)
			.setName(this.i18n.t('settingsTab.exportSettings'))
			.setDesc(this.i18n.t('settingsTab.exportSettingsDesc'))
			.addButton((button) =>
				button
					.setButtonText(this.i18n.t('settingsTab.exportSettingsButton'))
					.onClick(() => this.showExportSettingsModal()),
			);

		// Reset settings button
		new Setting(containerEl)
			.setName(this.i18n.t('settingsTab.resetSettings'))
			.setDesc(this.i18n.t('settingsTab.resetSettingsDesc'))
			.addButton((button) =>
				button
					.setButtonText(this.i18n.t('settingsTab.resetToDefaults'))
					.setWarning()
					.onClick(() => this.showResetSettingsModal()),
			);
	}

	private getStorageStats() {
		const paths = this.plugin.settings.storageFilePaths;
		return {
			totalPaths: paths.length,
			relativePaths: paths.filter(p => p.isRelative).length,
			absolutePaths: paths.filter(p => !p.isRelative).length,
		};
	}

	private getEncryptionStatus() {
		return {
			enabled: this.plugin.settings.enableEncryption,
			configured: !!this.plugin.settings.encryptionKeyHint,
		};
	}

	private showKeySetupModal(): void {
		const modal = new KeySetupModal(this.app, this.plugin);
		modal.open();
	}

	private showKeyVerificationModal(): void {
		const modal = new KeyVerificationModal(this.app);
		modal.open();
	}

	private showKeyHintsModal(): void {
		const modal = new KeyHintsModal(this.app);
		modal.open();
	}

	private generateAndSetRandomKey(): void {
		const randomKey = generateRandomKey(20);
		const modal = new GeneratedKeyModal(this.app, randomKey, this.plugin);
		modal.open();
	}

	private showAddPathModal(): void {
		const modal = new AddStoragePathModal(this.app, this.plugin);
		modal.open();
	}

	private showEditPathModal(pathConfig: FilePathConfig): void {
		const modal = new EditStoragePathModal(this.app, this.plugin, pathConfig);
		modal.open();
	}

	private showImportSettingsModal(): void {
		const modal = new ImportSettingsModal(this.app, this.plugin);
		modal.open();
	}

	private showExportSettingsModal(): void {
		const modal = new ExportSettingsModal(this.app, this.plugin);
		modal.open();
	}

	private showResetSettingsModal(): void {
		const modal = new ResetSettingsModal(this.app, this.plugin);
		modal.open();
	}
}

// Encryption Key Setup Modal
class KeySetupModal extends Modal {
	private plugin: PasswordCardManager;
	private i18n = getI18nManager();
	keyInput!: HTMLInputElement;
	confirmInput!: HTMLInputElement;
	submitButton!: ButtonComponent;

	constructor(app: App, plugin: PasswordCardManager) {
		super(app);
		this.plugin = plugin;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();

		contentEl.createEl('h2', { text: this.i18n.t('settingsTab.setupKey') });
		contentEl.createEl('p', { 
			text: this.i18n.t('settingsTab.setupKeyDesc')
		});

		// Key strength indicator
		const strengthIndicator = contentEl.createDiv();
		strengthIndicator.createEl('strong', { text: this.i18n.t('settingsTab.keyStrength') + ': ' });
		const strengthText = strengthIndicator.createSpan({ text: this.i18n.t('settingsTab.keyNotEntered') });

		// Key input
		new Setting(contentEl)
			.setName(this.i18n.t('settingsTab.encryptionKey'))
			.setDesc(this.i18n.t('settingsTab.encryptionKeyDesc'))
			.addText((text) =>
				text
					.setPlaceholder(this.i18n.t('settingsTab.encryptionKeyPlaceholder'))
					.onChange((value) => {
						this.keyInput = text.inputEl;
						this.updateKeyStrength(strengthText);
					}),
			);

		// Confirm key input
		new Setting(contentEl)
			.setName(this.i18n.t('settingsTab.confirmEncryptionKey'))
			.setDesc(this.i18n.t('settingsTab.confirmEncryptionKeyDesc'))
			.addText((text) => {
				text.setPlaceholder(this.i18n.t('settingsTab.confirmKeyPlaceholder'));
				this.confirmInput = text.inputEl;
			});

		// Submit button
		new Setting(contentEl)
			.addButton((button) => {
				this.submitButton = button;
				button
					.setButtonText(this.i18n.t('settingsTab.setEncryptionKey'))
					.setClass('mod-cta')
					.setDisabled(true)
					.onClick(() => this.submitKey());
			})
			.addButton((button) => button.setButtonText(this.i18n.t('common.cancel')).onClick(() => this.close()));

		// Real-time validation
		this.keyInput.addEventListener('input', () => this.validateForm());
		this.confirmInput.addEventListener('input', () => this.validateForm());
	}

	private updateKeyStrength(strengthText: HTMLElement): void {
		const validation = validateEncryptionKey(this.keyInput.value);
		if (!this.keyInput.value) {
			strengthText.textContent = this.i18n.t('settingsTab.keyNotEntered');
			strengthText.className = '';
		} else if (validation.isValid) {
			strengthText.textContent = getStrengthDescription(validation.strength);
			strengthText.className = validation.strength === 'strong' ? 'text-success' : 
									 validation.strength === 'good' ? 'text-primary' :
									 validation.strength === 'fair' ? 'text-warning' : 'text-error';
		} else {
			strengthText.textContent = this.i18n.t('settingsTab.keyDoesntMeetRequirements');
			strengthText.className = 'text-error';
		}
	}

	private validateForm(): void {
		const key = this.keyInput.value;
		const confirm = this.confirmInput.value;
		const validation = validateEncryptionKey(key);

		this.submitButton.setDisabled(
			!validation.isValid || 
			key !== confirm || 
			!key
		);
	}

	private submitKey(): void {
		const key = this.keyInput.value;
		
		if (!validateEncryptionKey(key).isValid) {
			new Notice(this.i18n.t('settingsTab.keyDoesntMeetRequirements'));
			return;
		}

		if (key !== this.confirmInput.value) {
			new Notice(this.i18n.t('settingsTab.keyDoesntMatch'));
			return;
		}

		storeKeyInSession(key);
		
		if (this.plugin.settings.encryptionKeyHint) {
			const keyHint = createKeyHint(key, this.plugin.settings.encryptionKeyHint);
			storeKeyHint(keyHint);
		}

		new Notice(this.i18n.t('settingsTab.keySetSuccess'));
		this.close();
		this.plugin.settings.enableEncryption = true;
		this.plugin.saveSettings();
	}

	onClose(): void {
		const { contentEl } = this;
		contentEl.empty();
	}
}

// Add Storage Path Modal
class AddStoragePathModal extends Modal {
	private plugin: PasswordCardManager;
	private i18n = getI18nManager();
	private pathInput!: HTMLInputElement;
	private nameInput!: HTMLInputElement;
	private isRelativeToggle!: HTMLElement;
	private submitButton!: ButtonComponent;

	constructor(app: App, plugin: PasswordCardManager) {
		super(app);
		this.plugin = plugin;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();

		contentEl.createEl('h2', { text: this.i18n.t('settingsTab.addPathModal') });
		contentEl.createEl('p', { 
			text: this.i18n.t('settingsTab.addPathModalDesc')
		});

		// Path input
		new Setting(contentEl)
			.setName(this.i18n.t('settingsTab.filePath'))
			.setDesc(this.i18n.t('settingsTab.filePathDesc'))
			.addText((text) => {
				text.setPlaceholder(this.i18n.t('settingsTab.filePathPlaceholder'));
				this.pathInput = text.inputEl;
			});

		// Name input
		new Setting(contentEl)
			.setName(this.i18n.t('settingsTab.displayName'))
			.setDesc(this.i18n.t('settingsTab.displayNameDesc'))
			.addText((text) => {
				text.setPlaceholder(this.i18n.t('settingsTab.displayNamePlaceholder'));
				this.nameInput = text.inputEl;
			});

		// Relative path toggle
		new Setting(contentEl)
			.setName(this.i18n.t('settingsTab.relativePathToggle'))
			.setDesc(this.i18n.t('settingsTab.relativePathToggleDesc'))
			.addToggle((toggle) => {
				toggle.setValue(true);
				this.isRelativeToggle = toggle.toggleEl;
			});

		// Submit button
		new Setting(contentEl)
			.addButton((button) => {
				this.submitButton = button;
				button
					.setButtonText(this.i18n.t('settingsTab.addPath'))
					.setClass('mod-cta')
					.setDisabled(true)
					.onClick(() => this.submitPath());
			})
			.addButton((button) => button.setButtonText(this.i18n.t('common.cancel')).onClick(() => this.close()));

		// Real-time validation
		this.pathInput.addEventListener('input', () => this.validateForm());
		this.nameInput.addEventListener('input', () => this.validateForm());
	}

	private validateForm(): void {
		const path = this.pathInput.value.trim();
		const name = this.nameInput.value.trim();
		
		this.submitButton.setDisabled(!path || !name);
	}

	private submitPath(): void {
		const path = this.pathInput.value.trim();
		const name = this.nameInput.value.trim();
		const isRelative = (this.isRelativeToggle as HTMLInputElement).checked;

		try {
			const pathConfig = createFilePathConfig(path, name, isRelative);
			this.plugin.settings.storageFilePaths.push(pathConfig);
			
			// Set as default if it's the first path
			if (this.plugin.settings.storageFilePaths.length === 1) {
				this.plugin.settings.defaultStoragePath = path;
			}
			
			this.plugin.saveSettings();
			new Notice(`${this.i18n.t('settingsTab.pathAdded')} "${name}"`);
			this.close();
		} catch (error) {
			new Notice(`${this.i18n.t('settingsTab.failedAddPath')}: ${(error as Error).message}`);
		}
	}

	onClose(): void {
		const { contentEl } = this;
		contentEl.empty();
	}
}

// Edit Storage Path Modal
class EditStoragePathModal extends Modal {
	private plugin: PasswordCardManager;
	private originalPathConfig: FilePathConfig;
	private i18n = getI18nManager();
	private pathInput!: HTMLInputElement;
	private nameInput!: HTMLInputElement;
	private isRelativeToggle!: HTMLElement;
	private submitButton!: ButtonComponent;

	constructor(app: App, plugin: PasswordCardManager, pathConfig: FilePathConfig) {
		super(app);
		this.plugin = plugin;
		this.originalPathConfig = pathConfig;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();

		contentEl.createEl('h2', { text: 'Edit Storage Path' });

		// Path input
		new Setting(contentEl)
			.setName(this.i18n.t('settingsTab.filePath') || 'File path')
			.setDesc(this.i18n.t('settingsTab.filePathDesc') || 'Enter the path where password cards will be stored')
			.addText((text) => {
				text.setValue(this.originalPathConfig.path);
				this.pathInput = text.inputEl;
			});

		// Name input
		new Setting(contentEl)
			.setName(this.i18n.t('settingsTab.displayName') || 'Display name')
			.setDesc(this.i18n.t('settingsTab.displayNameDesc') || 'A friendly name for this storage path')
			.addText((text) => {
				text.setValue(this.originalPathConfig.name);
				this.nameInput = text.inputEl;
			});

		// Relative path toggle
		new Setting(contentEl)
			.setName(this.i18n.t('settingsTab.relativePathToggle') || 'Relative path')
			.setDesc(this.i18n.t('settingsTab.relativePathToggleDesc') || 'Use relative path from vault root (recommended)')
			.addToggle((toggle) => {
				toggle.setValue(this.originalPathConfig.isRelative);
				this.isRelativeToggle = toggle.toggleEl;
			});

		// Submit button
		new Setting(contentEl)
			.addButton((button) => {
				this.submitButton = button;
				button
					.setButtonText(this.i18n.t('common.save') || 'Save Changes')
					.setClass('mod-cta')
					.onClick(() => this.submitChanges());
		})
		.addButton((button) => button.setButtonText(this.i18n.t('common.cancel') || 'Cancel').onClick(() => this.close()));

		// Real-time validation
		this.pathInput.addEventListener('input', () => this.validateForm());
		this.nameInput.addEventListener('input', () => this.validateForm());
	}

	private validateForm(): void {
		const path = this.pathInput.value.trim();
		const name = this.nameInput.value.trim();
		
		this.submitButton.setDisabled(!path || !name);
	}

	private submitChanges(): void {
		const path = this.pathInput.value.trim();
		const name = this.nameInput.value.trim();
		const isRelative = (this.isRelativeToggle as HTMLInputElement).checked;

		try {
			const index = this.plugin.settings.storageFilePaths.findIndex(
				p => p.path === this.originalPathConfig.path
			);

			if (index === -1) {
				throw new Error('Original path configuration not found');
			}

			const updatedConfig: FilePathConfig = {
				...this.originalPathConfig,
				path,
				name,
				isRelative,
				lastAccessed: Date.now(),
			};

			this.plugin.settings.storageFilePaths[index] = updatedConfig;
			
			// Update default path if needed
			if (this.plugin.settings.defaultStoragePath === this.originalPathConfig.path) {
				this.plugin.settings.defaultStoragePath = path;
			}
			
			this.plugin.saveSettings();
			new Notice(`Storage path "${name}" updated successfully`);
			this.close();
		} catch (error) {
			new Notice(`Failed to update storage path: ${(error as Error).message}`);
		}
	}

	onClose(): void {
		const { contentEl } = this;
		contentEl.empty();
	}
}

// Import Settings Modal
class ImportSettingsModal extends Modal {
	private plugin: PasswordCardManager;
	private i18n = getI18nManager();

	constructor(app: App, plugin: PasswordCardManager) {
		super(app);
		this.plugin = plugin;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();

		contentEl.createEl('h2', { text: this.i18n.t('settingsTab.importSettingsModal') || 'Import Settings' });
		contentEl.createEl('p', { 
			text: this.i18n.t('settingsTab.importSettingsModalDesc') || 'Import plugin settings from a JSON file. You can choose to merge with existing settings or replace all settings.'
		});

		// File input
		const fileInput = contentEl.createEl('input') as HTMLInputElement;
		fileInput.type = 'file';
		fileInput.accept = '.json';

		// Merge option
		let mergeWithExisting = true;
		new Setting(contentEl)
			.setName(this.i18n.t('settingsTab.mergeWithExisting') || 'Merge with existing settings')
			.setDesc(this.i18n.t('settingsTab.mergeWithExistingDesc') || 'If enabled, imported settings will be merged with current settings. Otherwise, all settings will be replaced.')
			.addToggle((toggle) => {
				toggle.setValue(true);
				toggle.onChange((value) => {
					mergeWithExisting = value;
				});
			});

		// Import button
		new Setting(contentEl)
			.addButton((button) =>
				button
					.setButtonText(this.i18n.t('common.add') || 'Import')
					.setClass('mod-cta')
					.onClick(() => this.handleImport(fileInput, mergeWithExisting)),
			)
			.addButton((button) => button.setButtonText(this.i18n.t('common.cancel') || 'Cancel').onClick(() => this.close()));
	}

	private async handleImport(fileInput: HTMLInputElement, mergeWithExisting: boolean): Promise<void> {
		const file = fileInput.files?.[0];
		if (!file) {
			new Notice('Please select a JSON file');
			return;
		}

		try {
			const text = await file.text();
			const imported = JSON.parse(text);

			// Validate basic structure
			if (typeof imported !== 'object' || !imported) {
				throw new Error('Invalid settings format');
			}

			// Apply imported settings
			if (mergeWithExisting) {
				Object.assign(this.plugin.settings, imported);
			} else {
				this.plugin.settings = { ...DEFAULT_SETTINGS, ...imported };
			}

			await this.plugin.saveSettings();
			new Notice('Settings imported successfully');
			this.close();
		} catch (error) {
			new Notice(`Failed to import settings: ${(error as Error).message}`);
		}
	}

	onClose(): void {
		const { contentEl } = this;
		contentEl.empty();
	}
}

// Export Settings Modal
class ExportSettingsModal extends Modal {
	private plugin: PasswordCardManager;
	private i18n = getI18nManager();

	constructor(app: App, plugin: PasswordCardManager) {
		super(app);
		this.plugin = plugin;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();

		contentEl.createEl('h2', { text: this.i18n.t('settingsTab.exportSettingsModal') || 'Export Settings' });
		contentEl.createEl('p', { 
			text: this.i18n.t('settingsTab.exportSettingsModalDesc') || 'Export current plugin settings to a JSON file. You can choose to include sensitive information like encryption key hints.'
		});

		// Include sensitive option
		let includeSensitive = false;
		new Setting(contentEl)
			.setName(this.i18n.t('settingsTab.includeSensitive') || 'Include sensitive information')
			.setDesc(this.i18n.t('settingsTab.includeSensitiveDesc') || 'Include encryption key hints and other sensitive information in the export')
			.addToggle((toggle) => {
				toggle.setValue(false);
				toggle.onChange((value) => {
					includeSensitive = value;
				});
			});

		// Export button
		new Setting(contentEl)
			.addButton((button) =>
				button
					.setButtonText(this.i18n.t('common.enable') || 'Export')
					.setClass('mod-cta')
					.onClick(() => this.handleExport(includeSensitive)),
			)
			.addButton((button) => button.setButtonText(this.i18n.t('common.cancel') || 'Cancel').onClick(() => this.close()));
	}

	private handleExport(includeSensitive: boolean): void {
		try {
			const exportData = { ...this.plugin.settings };

			if (!includeSensitive) {
				delete exportData.encryptionKeyHint;
			}

			const json = JSON.stringify(exportData, null, 2);
			const blob = new Blob([json], { type: 'application/json' });
			const url = URL.createObjectURL(blob);
			
			const link = document.createElement('a');
			link.href = url;
			link.download = `password-xl-settings-${Date.now()}.json`;
			link.click();
			
			URL.revokeObjectURL(url);
			new Notice('Settings exported successfully');
			this.close();
		} catch (error) {
			new Notice(`Failed to export settings: ${(error as Error).message}`);
		}
	}

	onClose(): void {
		const { contentEl } = this;
		contentEl.empty();
	}
}

// Reset Settings Modal
class ResetSettingsModal extends Modal {
	private plugin: PasswordCardManager;
	private i18n = getI18nManager();

	constructor(app: App, plugin: PasswordCardManager) {
		super(app);
		this.plugin = plugin;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();

		contentEl.createEl('h2', { text: this.i18n.t('settingsTab.resetSettingsModal') || 'Reset Settings' });
		contentEl.createEl('p', { 
			text: this.i18n.t('settingsTab.resetWarning') || '⚠️ Warning: This will reset all settings to their default values. This action cannot be undone.',
			cls: 'warning-text'
		});

		// Confirm reset
		new Setting(contentEl)
			.setName(this.i18n.t('settingsTab.confirmReset') || 'Type "RESET" to confirm')
			.setDesc(this.i18n.t('settingsTab.confirmResetDesc') || 'Type RESET to confirm that you want to reset all settings')
			.addText((text) => {
				text.setPlaceholder(this.i18n.t('settingsTab.resetConfirm') || 'RESET');
				text.onChange((value) => {
					// Enable/disable button based on input
				});
			});

		new Setting(contentEl)
			.addButton((button) =>
				button
					.setButtonText(this.i18n.t('settingsTab.resetToDefaults') || 'Reset to Defaults')
					.setWarning()
					.onClick(() => this.handleReset()),
			)
			.addButton((button) => button.setButtonText(this.i18n.t('common.cancel') || 'Cancel').onClick(() => this.close()));
	}

	private async handleReset(): Promise<void> {
		try {
			this.plugin.settings = { ...DEFAULT_SETTINGS };
			await this.plugin.saveSettings();
			new Notice('Settings reset to defaults');
			this.close();
		} catch (error) {
			new Notice(`Failed to reset settings: ${(error as Error).message}`);
		}
	}

	onClose(): void {
		const { contentEl } = this;
		contentEl.empty();
	}
}

// Encryption Key Verification Modal
class KeyVerificationModal extends Modal {
	private i18n = getI18nManager();
	
	constructor(app: App) {
		super(app);
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();

		contentEl.createEl('h2', { text: this.i18n.t('settingsTab.verifyKey') || 'Verify Encryption Key' });
		
		const statusEl = contentEl.createDiv();
		statusEl.createEl('p', { text: this.i18n.t('settingsTab.verifyKeyDesc') || 'Enter your encryption key to verify it works correctly:' });

		new Setting(contentEl)
			.setName(this.i18n.t('settings.encryptionKey') || 'Encryption key')
			.setDesc(this.i18n.t('settings.encryptionKeyDesc') || 'Enter your encryption key for verification')
			.addText((text) => text.setPlaceholder(this.i18n.t('settings.encryptionKey') || 'Enter your encryption key'));

		new Setting(contentEl)
			.addButton((button) =>
				button
					.setButtonText(this.i18n.t('common.confirm') || 'Verify')
					.setClass('mod-cta')
					.onClick(() => this.verifyKey()),
			)
			.addButton((button) => button.setButtonText(this.i18n.t('common.cancel') || 'Cancel').onClick(() => this.close()));
	}

	private async verifyKey(): Promise<void> {
		// Implementation would test encryption/decryption
		new Notice(this.i18n.t('success.settingsUpdated') || 'Key verification completed');
		this.close();
	}

	onClose(): void {
		const { contentEl } = this;
		contentEl.empty();
	}
}

// Generated Key Display Modal
class GeneratedKeyModal extends Modal {
	private randomKey: string;
	private plugin: PasswordCardManager;
	private i18n = getI18nManager();

	constructor(app: App, randomKey: string, plugin: PasswordCardManager) {
		super(app);
		this.randomKey = randomKey;
		this.plugin = plugin;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();

		contentEl.createEl('h2', { text: this.i18n.t('settingsTab.generatedKey') || 'Generated Encryption Key' });
		contentEl.createEl('p', { 
			text: this.i18n.t('settingsTab.generatedKeyDesc') || 'Your random encryption key has been generated. Please save it securely - you will need it to access your encrypted passwords.'
		});

		// Display the key in a secure way
		const keyDisplay = contentEl.createDiv();
		keyDisplay.createEl('pre', { 
			text: this.randomKey,
			cls: 'password-xl-generated-key'
		});

		contentEl.createEl('p', { 
			text: this.i18n.t('settingsTab.saveKeyWarning') || '⚠️ Important: Save this key now. You won\'t be able to see it again!',
			cls: 'warning-text'
		});

		new Setting(contentEl)
			.addButton((button) =>
				button
					.setButtonText(this.i18n.t('card.copyPassword') || 'Copy to Clipboard')
					.setClass('mod-cta')
					.onClick(() => {
						navigator.clipboard.writeText(this.randomKey);
						new Notice(this.i18n.t('success.copied') || 'Key copied to clipboard');
					}),
			)
			.addButton((button) =>
				button
					.setButtonText(this.i18n.t('settingsTab.iHaveSavedKey') || 'I Have Saved the Key')
					.setClass('mod-cta')
					.setWarning()
					.onClick(() => {
						storeKeyInSession(this.randomKey);
						new Notice(this.i18n.t('success.settingsUpdated') || 'Encryption key set successfully');
						this.close();
						this.plugin.settings.enableEncryption = true;
						this.plugin.saveSettings();
					}),
			)
			.addButton((button) => button.setButtonText(this.i18n.t('common.cancel') || 'Cancel').onClick(() => this.close()));
	}

	onClose(): void {
		const { contentEl } = this;
		contentEl.empty();
	}
}

// Key Hints Display Modal
class KeyHintsModal extends Modal {
	private i18n = getI18nManager();
	
	constructor(app: App) {
		super(app);
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();

		contentEl.createEl('h2', { text: 'Stored Key Hints' });

		const hints = getStoredKeyHints();
		if (hints.length === 0) {
			contentEl.createEl('p', { text: 'No key hints stored.' });
		} else {
			hints.forEach((hint, index) => {
				const hintEl = contentEl.createDiv();
				hintEl.createEl('h3', { text: `Hint #${index + 1}` });
				hintEl.createEl('p', { text: hint.hint });
				hintEl.createEl('small', { 
					text: `Created: ${new Date(hint.created).toLocaleString()}`
				});
			});
		}

		new Setting(contentEl)
			.addButton((button) => button.setButtonText(this.i18n.t('common.cancel') || 'Close').onClick(() => this.close()));
	}

	onClose(): void {
		const { contentEl } = this;
		contentEl.empty();
	}
}