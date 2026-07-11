import { App, PluginSettingTab, Setting, Notice, Modal, ButtonComponent, ToggleComponent } from 'obsidian';
import PasswordCardManager from './main';
import { PasswordCardManagerSettings, FilePathConfig } from './types';
import { 
	validateEncryptionKey, 
	getStrengthDescription,
	createKeyHint,
	storeKeyHint,
	getStoredKeyHints,
	clearKeyHints,
	generateRandomKey
} from './utils/key-manager';
import {
	createFilePathConfig
} from './utils/storage-path-config';
import { getI18nManager } from './utils/i18n';
import { decryptPassword, encryptPassword, EncryptedData } from './utils/encryption';
import {
	downloadPasswordsAsCsv,
	downloadPasswordsAsExcel,
	loadPasswordsForExport,
	parsePasswordTransferFile,
} from './utils/password-file-transfer';
import { appendPasswords } from './utils/password-storage';
import { encryptPlaintextPasswordsForStorage } from './utils/password-storage';
import { reorderStoragePaths } from './utils/storage-path-order';
import { setupPointerDrag } from './utils/pointer-drag';

export const DEFAULT_SETTINGS: PasswordCardManagerSettings = {
	// Storage settings
	storageFilePaths: [],
	defaultStoragePath: '',
	tags: [],
	favorites: { items: [], version: '1.0', lastUpdated: 0 },
	
	// Language settings
	language: 'auto',
	
	// Encryption settings
	enableEncryption: false,
	encryptionAlgorithm: 'AES-256-GCM',
	encryptionKeyHint: '',
	encryptionKeyTimeout: 5,
	
	// Security settings
	showPasswordPreview: false,
	clipboardClearTimeout: 30,
	autoHidePassword: true,
	autoHideTimeout: 30,
	confirmSensitiveActions: true,
	
	// UI settings
	cardLayoutPreference: 'grid',
	passwordVisibilityDefault: 'hidden',
	themeColor: 'default',
	
	// Advanced settings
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
	private storagePathPointerDragCleanup: (() => void) | null = null;

	constructor(app: App, plugin: PasswordCardManager) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		this.storagePathPointerDragCleanup?.();
		this.storagePathPointerDragCleanup = null;
		containerEl.empty();

		new Setting(containerEl).setName(this.i18n.t('settingsTab.title')).setHeading();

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
		new Setting(containerEl).setName(this.i18n.t('language.title')).setHeading();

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
		new Setting(containerEl).setName(this.i18n.t('settingsTab.storage')).setHeading();

		// Storage file paths management
		const pathsContainer = containerEl.createDiv();
		new Setting(pathsContainer).setName(this.i18n.t('settingsTab.storageFilePaths')).setHeading();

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
			pathItem.dataset.pathIndex = String(index);
			
			// Path info and actions container (inline layout)
			const pathContainer = pathItem.createDiv({ cls: 'password-xl-path-container' });
			const dragHandle = pathContainer.createSpan({
				cls: 'password-xl-path-drag-handle',
				text: '⋮⋮',
				attr: {
					title: '拖拽调整存储文件顺序',
					'aria-label': '拖拽调整存储文件顺序',
				},
			});
			dragHandle.draggable = true;
			this.setupStoragePathDrag(dragHandle, pathItem, pathsList, index);
			
			// Path info
			const pathInfo = pathContainer.createDiv({ cls: 'password-xl-path-info' });
			pathInfo.createEl('strong', { text: pathConfig.name, cls: 'password-xl-path-name' });
			pathInfo.createEl('code', { text: pathConfig.path, cls: 'password-xl-path-code' });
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
				pathActions.createSpan({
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

		this.storagePathPointerDragCleanup = setupPointerDrag({
			container: pathsList,
			itemSelector: '.password-xl-path-item',
			handleSelector: '.password-xl-path-drag-handle',
			getDropPosition: ({ target, clientY }) => {
				const rect = target.getBoundingClientRect();
				return clientY >= rect.top + rect.height / 2 ? 'after' : 'before';
			},
			onDrop: ({ source, target, position }) => {
				if (!target) return;
				const sourceIndex = Number(source.dataset.pathIndex);
				const targetIndex = Number(target.dataset.pathIndex);
				if (Number.isInteger(sourceIndex) && Number.isInteger(targetIndex)) {
					void this.persistStoragePathOrder(sourceIndex, targetIndex, position === 'after');
				}
			},
		});
	}

	private setupStoragePathDrag(
		handle: HTMLElement,
		pathItem: HTMLElement,
		pathsList: HTMLElement,
		index: number,
	): void {
		const clearDropState = () => {
			pathsList.querySelectorAll('.password-xl-path-item').forEach((item) => {
				item.removeClass('dragging', 'drop-before', 'drop-after');
			});
		};

		handle.addEventListener('dragstart', (event) => {
			pathItem.addClass('dragging');
			if (event.dataTransfer) {
				event.dataTransfer.effectAllowed = 'move';
				event.dataTransfer.setData('text/plain', String(index));
			}
		});
		handle.addEventListener('dragend', clearDropState);

		pathItem.addEventListener('dragover', (event) => {
			event.preventDefault();
			const rect = pathItem.getBoundingClientRect();
			const insertAfter = event.clientY >= rect.top + rect.height / 2;
			pathItem.toggleClass('drop-before', !insertAfter);
			pathItem.toggleClass('drop-after', insertAfter);
			if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
		});
		pathItem.addEventListener('dragleave', (event) => {
			if (!pathItem.contains(event.relatedTarget as Node | null)) {
				pathItem.removeClass('drop-before', 'drop-after');
			}
		});
		pathItem.addEventListener('drop', (event) => {
			event.preventDefault();
			const sourceValue = event.dataTransfer?.getData('text/plain') ?? '';
			const sourceIndex = Number(sourceValue);
			const rect = pathItem.getBoundingClientRect();
			const insertAfter = event.clientY >= rect.top + rect.height / 2;
			clearDropState();
			if (sourceValue !== '' && Number.isInteger(sourceIndex)) {
				void this.persistStoragePathOrder(sourceIndex, index, insertAfter);
			}
		});
	}

	private async persistStoragePathOrder(
		fromIndex: number,
		targetIndex: number,
		insertAfter: boolean,
	): Promise<void> {
		const currentPaths = this.plugin.settings.storageFilePaths;
		const reorderedPaths = reorderStoragePaths(currentPaths, fromIndex, targetIndex, insertAfter);
		if (reorderedPaths.every((path, index) => path === currentPaths[index])) return;

		this.plugin.settings.storageFilePaths = reorderedPaths;
		await this.plugin.saveSettings(false);
		await this.plugin.refreshPasswordViews();
		new Notice(this.i18n.localize('存储文件顺序已更新', 'Storage file order updated'));
		this.display();
	}

	private displayEncryptionSettings(containerEl: HTMLElement): void {
		new Setting(containerEl).setName(this.i18n.t('settingsTab.encryption')).setHeading();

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
						if (value && !this.plugin.keyManager.hasKey()) {
							new Notice(this.i18n.t('settingsTab.pleaseSetupKey'));
							this.showKeySetupModal();
							return;
						}
						if (value) {
							try {
								await encryptPlaintextPasswordsForStorage(
									this.app,
									this.plugin.settings.storageFilePaths,
								);
							} catch (error) {
								toggle.setValue(false);
								new Notice(this.i18n.localize('加密现有账密失败：', 'Failed to encrypt existing credentials: ') + (error instanceof Error ? error.message : String(error)));
								return;
							}
						}
						this.plugin.settings.enableEncryption = value;
						if (!value) {
							this.plugin.lockEncryptionKey();
						}
						await this.plugin.saveSettings();
					}),
			);

		// Encryption key management section
		this.displayEncryptionKeyManagement(containerEl);
	}

	private displayEncryptionKeyManagement(containerEl: HTMLElement): void {
		const keyManagementContainer = containerEl.createDiv();
		new Setting(keyManagementContainer).setName(this.i18n.t('settingsTab.keyManagement')).setHeading();

		// Current key status
		const keyStatusEl = keyManagementContainer.createDiv();
		const hasKey = this.plugin.keyManager.hasKey();
		keyStatusEl.createEl('p', { 
			text: hasKey ? this.i18n.t('settingsTab.keyStatusActive') : this.i18n.t('settingsTab.keyStatusInactive')
		});

		new Setting(keyManagementContainer)
			.setName(this.i18n.localize('加密算法', 'Encryption algorithm'))
			.setDesc(this.i18n.localize('用于密码字段加密的算法。现有数据继续使用当前算法。', 'Algorithm used to encrypt password fields. Existing data continues to use the current algorithm.'))
			.addDropdown((dropdown) => dropdown
				.addOption('AES-256-GCM', 'AES-256-GCM（PBKDF2-SHA-256）')
				.setValue(this.plugin.settings.encryptionAlgorithm)
				.onChange(async (value) => {
					this.plugin.settings.encryptionAlgorithm = value as 'AES-256-GCM';
					await this.plugin.saveSettings();
				}));

		// Set encryption key button
		new Setting(keyManagementContainer)
			.setName(this.plugin.settings.encryptionKeyVerifier
				? this.i18n.localize('解锁加密密钥', 'Unlock encryption key')
				: this.i18n.localize('设置加密密钥', 'Set encryption key'))
			.setDesc(this.plugin.settings.encryptionKeyVerifier
				? '输入当前密钥，将其加载到本次 Obsidian 会话。'
				: '首次设置用于加密密码的密钥。')
			.addButton((button) =>
				button
					.setButtonText(this.plugin.settings.encryptionKeyVerifier ? '解锁密钥' : '设置密钥')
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

		new Setting(keyManagementContainer)
			.setName(this.i18n.localize('修改加密密钥', 'Change encryption key'))
			.setDesc(this.i18n.localize('验证原密钥后，使用新密钥重新加密所有已加密密码。', 'Verify the current key, then re-encrypt all encrypted passwords with a new key.'))
			.addButton((button) =>
				button
					.setButtonText('修改密钥')
					.onClick(() => new ChangeEncryptionKeyModal(this.app, this.plugin).open()),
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

		new Setting(keyManagementContainer)
			.setName(this.i18n.localize('密钥存储', 'Key storage'))
			.setDesc(this.i18n.localize('加密密钥仅保存在内存中，并会在插件卸载或锁定时清除。', 'The encryption key is kept only in memory and cleared when the plugin unloads or locks.'));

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
						this.plugin.refreshEncryptionKeyTimeout();
					}),
			);
	}

	private displaySecuritySettings(containerEl: HTMLElement): void {
		new Setting(containerEl).setName(this.i18n.t('settingsTab.security')).setHeading();

		// Show password preview setting
		new Setting(containerEl)
			.setName(this.i18n.t('settingsTab.showPasswordPreview'))
			.setDesc(this.i18n.t('settingsTab.showPasswordPreviewDesc'))
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.showPasswordPreview)
					.onChange(async (value) => {
						this.plugin.settings.showPasswordPreview = value;
						this.plugin.settings.passwordVisibilityDefault = value ? 'visible' : 'hidden';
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

	}

	private displayUISettings(containerEl: HTMLElement): void {
		new Setting(containerEl).setName(this.i18n.t('settingsTab.ui')).setHeading();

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
						this.plugin.settings.showPasswordPreview = value === 'visible';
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

	}

	private displayAdvancedSettings(containerEl: HTMLElement): void {
		new Setting(containerEl).setName(this.i18n.t('settingsTab.advanced')).setHeading();
		const autoBackupSupported = this.plugin.isAutoBackupPathSupported();
		if (!autoBackupSupported && this.plugin.settings.enableAutoBackup) {
			this.plugin.settings.enableAutoBackup = false;
			void this.plugin.saveSettings();
		}
		let autoBackupToggle: ToggleComponent | null = null;
		let backupNowButton: ButtonComponent | null = null;

		// Enable auto backup
		new Setting(containerEl)
			.setName(this.i18n.t('settingsTab.enableAutoBackup'))
			.setDesc(autoBackupSupported
				? this.i18n.t('settingsTab.enableAutoBackupDesc')
				: '移动端不支持库外备份路径，请改为 Vault 内相对路径后再启用。')
			.addToggle((toggle) => {
				autoBackupToggle = toggle;
				toggle
					.setValue(autoBackupSupported && this.plugin.settings.enableAutoBackup)
					.setDisabled(!autoBackupSupported)
					.onChange(async (value) => {
						this.plugin.settings.enableAutoBackup = value;
						await this.plugin.saveSettings();
					});
			});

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
			.setDesc(this.i18n.localize('支持库内相对路径；桌面端也支持 D:\\Backup 等绝对路径。', 'Vault-relative paths are supported. Desktop also supports absolute paths such as D:\\Backup.'))
			.addText((text) =>
				text
					.setPlaceholder(this.i18n.t('settings.autoBackupPath') || 'Password XL Backup')
					.setValue(this.plugin.settings.autoBackupPath)
					.onChange(async (value) => {
						this.plugin.settings.autoBackupPath = value;
						const supported = this.plugin.isAutoBackupPathSupported(value);
						if (!supported) this.plugin.settings.enableAutoBackup = false;
						autoBackupToggle?.setValue(supported && this.plugin.settings.enableAutoBackup);
						autoBackupToggle?.setDisabled(!supported);
						backupNowButton?.setDisabled(!supported);
						await this.plugin.saveSettings();
					}),
			)
			.addButton((button) => {
				backupNowButton = button;
				button
					.setButtonText('立即备份')
					.setDisabled(!autoBackupSupported)
					.onClick(() => void this.plugin.runBackupNow());
			});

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
		new Setting(containerEl).setName(this.i18n.t('settingsTab.importExport')).setHeading();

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

		new Setting(containerEl)
			.setName(this.i18n.localize('导入密码文件', 'Import password file'))
			.setDesc(this.i18n.localize('从 CSV 或 Excel（XLSX）文件追加密码记录。', 'Append password records from a CSV or Excel (XLSX) file.'))
			.addButton((button) =>
				button.setButtonText('导入密码').onClick(() => new ImportPasswordFileModal(this.app, this.plugin).open()),
			);

		new Setting(containerEl)
			.setName(this.i18n.localize('导出密码文件', 'Export password file'))
			.setDesc(this.i18n.localize('将全部配置存储文件中的密码导出为 CSV 或 Excel（XLSX）。', 'Export passwords from all configured storage files to CSV or Excel (XLSX).'))
			.addButton((button) =>
				button.setButtonText('导出密码').onClick(() => new ExportPasswordFileModal(this.app, this.plugin).open()),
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
			configured: this.plugin.keyManager.hasKey(),
		};
	}

	private showKeySetupModal(): void {
		const modal = new KeySetupModal(this.app, this.plugin);
		modal.open();
	}

	private showKeyVerificationModal(): void {
		const modal = new KeyVerificationModal(this.app, this.plugin);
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
			.addText((text) => {
				this.keyInput = text.inputEl;
				text.inputEl.type = 'password';
				text
					.setPlaceholder(this.i18n.t('settingsTab.encryptionKeyPlaceholder'))
					.onChange(() => {
						this.updateKeyStrength(strengthText);
					});
			});

		// Confirm key input
		new Setting(contentEl)
			.setName(this.i18n.t('settingsTab.confirmEncryptionKey'))
			.setDesc(this.i18n.t('settingsTab.confirmEncryptionKeyDesc'))
			.addText((text) => {
				text.setPlaceholder(this.i18n.t('settingsTab.confirmKeyPlaceholder'));
				this.confirmInput = text.inputEl;
				this.confirmInput.type = 'password';
			});

		// Submit button
		new Setting(contentEl)
			.addButton((button) => {
				this.submitButton = button;
				button
					.setButtonText(this.i18n.t('settingsTab.setEncryptionKey'))
					.setClass('mod-cta')
					.setDisabled(true)
					.onClick(() => void this.submitKey());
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

	private async submitKey(): Promise<void> {
		const key = this.keyInput.value;
		
		if (!validateEncryptionKey(key).isValid) {
			new Notice(this.i18n.t('settingsTab.keyDoesntMeetRequirements'));
			return;
		}

		if (key !== this.confirmInput.value) {
			new Notice(this.i18n.t('settingsTab.keyDoesntMatch'));
			return;
		}

		try {
			await this.plugin.setEncryptionKey(key);
			if (this.plugin.settings.encryptionKeyHint) {
				const keyHint = createKeyHint(this.plugin.settings.encryptionKeyHint);
				storeKeyHint(keyHint);
			}

			new Notice(this.i18n.t('settingsTab.keySetSuccess'));
			this.close();
			this.plugin.settings.enableEncryption = true;
			await this.plugin.saveSettings();
		} catch (error) {
			new Notice(error instanceof Error ? error.message : String(error));
		}
	}

	onClose(): void {
		const { contentEl } = this;
		contentEl.empty();
	}
}

class ChangeEncryptionKeyModal extends Modal {
	private readonly i18n = getI18nManager();
	private oldKey = '';
	private newKey = '';
	private confirmKey = '';
	private submitButton!: ButtonComponent;

	constructor(app: App, private plugin: PasswordCardManager) {
		super(app);
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.createEl('h2', { text: this.i18n.localize('修改加密密钥', 'Change encryption key') });
		contentEl.createEl('p', {
			text: this.i18n.localize('修改前会验证原密钥，并重新加密所有已加密密码文件。', 'The current key will be verified before all encrypted password files are re-encrypted.'),
			cls: 'setting-item-description',
		});

		this.addPasswordInput(contentEl, '原密钥', '输入当前使用的密钥', (value) => {
			this.oldKey = value;
		});
		this.addPasswordInput(contentEl, '新密钥', '至少 12 个字符', (value) => {
			this.newKey = value;
		});
		this.addPasswordInput(contentEl, '确认新密钥', '再次输入新密钥', (value) => {
			this.confirmKey = value;
		});

		new Setting(contentEl)
			.addButton((button) => {
				this.submitButton = button;
				button
					.setButtonText('确认修改')
					.setClass('mod-cta')
					.setDisabled(true)
					.onClick(() => void this.submit());
			})
			.addButton((button) => button.setButtonText('取消').onClick(() => this.close()));
	}

	private addPasswordInput(
		container: HTMLElement,
		name: string,
		placeholder: string,
		onChange: (value: string) => void,
	): void {
		new Setting(container)
			.setName(name)
			.addText((text) => {
				text.inputEl.type = 'password';
				text.setPlaceholder(placeholder).onChange((value) => {
					onChange(value);
					this.validate();
				});
			});
	}

	private validate(): void {
		this.submitButton.setDisabled(
			!this.oldKey ||
			!validateEncryptionKey(this.newKey).isValid ||
			this.newKey !== this.confirmKey ||
			this.oldKey === this.newKey,
		);
	}

	private async submit(): Promise<void> {
		if (!validateEncryptionKey(this.newKey).isValid) {
			new Notice(this.i18n.localize('新密钥不符合要求', 'The new key does not meet the requirements'));
			return;
		}
		if (this.newKey !== this.confirmKey) {
			new Notice(this.i18n.localize('两次输入的新密钥不一致', 'The new key entries do not match'));
			return;
		}

		this.submitButton.setDisabled(true);
		try {
			await this.plugin.changeEncryptionKey(this.oldKey, this.newKey);
			new Notice(this.i18n.localize('加密密钥修改成功', 'Encryption key changed successfully'));
			this.close();
		} catch (error) {
			new Notice(this.i18n.localize('修改密钥失败：', 'Failed to change encryption key: ') + (error instanceof Error ? error.message : String(error)));
			this.validate();
		}
	}
}

// Add Storage Path Modal
class AddStoragePathModal extends Modal {
	private plugin: PasswordCardManager;
	private i18n = getI18nManager();
	private pathInput!: HTMLInputElement;
	private nameInput!: HTMLInputElement;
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
				text.setPlaceholder(this.i18n.t('settingsTab.filePathPlaceholder'))
					.setValue('Password Cards/passwords.md');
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

		try {
			const pathConfig = createFilePathConfig(path, name, true);
			this.plugin.settings.storageFilePaths.push(pathConfig);
			
			// Set as default if it's the first path
			if (this.plugin.settings.storageFilePaths.length === 1) {
				this.plugin.settings.defaultStoragePath = pathConfig.path;
			}
			
			void this.plugin.saveSettings();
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
	private submitButton!: ButtonComponent;

	constructor(app: App, plugin: PasswordCardManager, pathConfig: FilePathConfig) {
		super(app);
		this.plugin = plugin;
		this.originalPathConfig = pathConfig;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();

		contentEl.createEl('h2', { text: this.i18n.localize('编辑存储路径', 'Edit storage path') });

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

		// Submit button
		new Setting(contentEl)
			.addButton((button) => {
				this.submitButton = button;
				button
					.setButtonText('保存更改')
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

		try {
			const validatedConfig = createFilePathConfig(path, name, true);
			const index = this.plugin.settings.storageFilePaths.findIndex(
				p => p.path === this.originalPathConfig.path
			);

			if (index === -1) {
				throw new Error('Original path configuration not found');
			}

			const updatedConfig: FilePathConfig = {
				...this.originalPathConfig,
				path: validatedConfig.path,
				name: validatedConfig.name,
				isRelative: true,
				lastAccessed: Date.now(),
			};

			this.plugin.settings.storageFilePaths[index] = updatedConfig;
			
			// Update default path if needed
			if (this.plugin.settings.defaultStoragePath === this.originalPathConfig.path) {
				this.plugin.settings.defaultStoragePath = validatedConfig.path;
			}
			
			void this.plugin.saveSettings();
			new Notice(this.i18n.localize(`存储路径“${name}”已更新`, `Storage path “${name}” updated successfully`));
			this.close();
		} catch (error) {
			new Notice(this.i18n.localize('更新存储路径失败：', 'Failed to update storage path: ') + (error as Error).message);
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
		const fileInput = contentEl.createEl('input');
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
					.onClick(() => void this.handleImport(fileInput, mergeWithExisting)),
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
			const parsed: unknown = JSON.parse(text);
			let imported: unknown = parsed;
			if (this.isEncryptedExport(parsed)) {
				const key = this.plugin.keyManager.getKey();
				if (!key) {
					throw new Error('请先在加密密钥管理中设置密钥，再导入加密配置');
				}
				imported = JSON.parse(await decryptPassword(parsed.encryptedData, key));
			}
			if (this.isSettingsEnvelope(imported)) {
				imported = imported.settings;
			}

			// Validate basic structure
			if (typeof imported !== 'object' || !imported) {
				throw new Error('Invalid settings format');
			}
			const safeSettings = this.sanitizeImportedSettings(imported as Record<string, unknown>);

			// Apply imported settings
			this.plugin.lockEncryptionKey();
			if (mergeWithExisting) {
				Object.assign(this.plugin.settings, safeSettings);
			} else {
				this.plugin.settings = { ...DEFAULT_SETTINGS, ...safeSettings };
			}

			await this.plugin.saveSettings();
			new Notice('Settings imported successfully');
			this.close();
		} catch (error) {
			new Notice(`Failed to import settings: ${(error as Error).message}`);
		}
	}

	private sanitizeImportedSettings(value: Record<string, unknown>): Partial<PasswordCardManagerSettings> {
		const safe: Partial<PasswordCardManagerSettings> = {};
		if (typeof value.defaultStoragePath === 'string') safe.defaultStoragePath = value.defaultStoragePath;
		if (typeof value.encryptionKeyHint === 'string') safe.encryptionKeyHint = value.encryptionKeyHint;
		if (typeof value.encryptionKeyVerifier === 'string') safe.encryptionKeyVerifier = value.encryptionKeyVerifier;
		if (typeof value.themeColor === 'string') safe.themeColor = value.themeColor;
		if (typeof value.autoBackupPath === 'string') safe.autoBackupPath = value.autoBackupPath;
		if (typeof value.encryptionKeyTimeout === 'number' && value.encryptionKeyTimeout >= 0) safe.encryptionKeyTimeout = value.encryptionKeyTimeout;
		if (typeof value.clipboardClearTimeout === 'number' && value.clipboardClearTimeout >= 0) safe.clipboardClearTimeout = value.clipboardClearTimeout;
		if (typeof value.autoHideTimeout === 'number' && value.autoHideTimeout >= 0) safe.autoHideTimeout = value.autoHideTimeout;
		if (typeof value.backupFrequency === 'number' && value.backupFrequency >= 1) safe.backupFrequency = value.backupFrequency;
		if (typeof value.maxBackupCount === 'number' && value.maxBackupCount >= 1) safe.maxBackupCount = value.maxBackupCount;
		if (typeof value.enableEncryption === 'boolean') safe.enableEncryption = value.enableEncryption;
		if (typeof value.showPasswordPreview === 'boolean') safe.showPasswordPreview = value.showPasswordPreview;
		if (typeof value.autoHidePassword === 'boolean') safe.autoHidePassword = value.autoHidePassword;
		if (typeof value.confirmSensitiveActions === 'boolean') safe.confirmSensitiveActions = value.confirmSensitiveActions;
		if (typeof value.enableAutoBackup === 'boolean') safe.enableAutoBackup = value.enableAutoBackup;
		if (typeof value.enableExportEncryption === 'boolean') safe.enableExportEncryption = value.enableExportEncryption;
		if (typeof value.exportIncludeMetadata === 'boolean') safe.exportIncludeMetadata = value.exportIncludeMetadata;
		if (value.language === 'auto' || value.language === 'zh-CN' || value.language === 'en-US') safe.language = value.language;
		if (value.cardLayoutPreference === 'grid' || value.cardLayoutPreference === 'list') safe.cardLayoutPreference = value.cardLayoutPreference;
		if (value.passwordVisibilityDefault === 'hidden' || value.passwordVisibilityDefault === 'visible') safe.passwordVisibilityDefault = value.passwordVisibilityDefault;
		if (value.encryptionAlgorithm === 'AES-256-GCM') safe.encryptionAlgorithm = value.encryptionAlgorithm;
		if (Array.isArray(value.storageFilePaths)) {
			safe.storageFilePaths = value.storageFilePaths.map((item) => {
				if (typeof item !== 'object' || item === null) throw new Error('存储路径配置格式无效');
				const path = String((item as FilePathConfig).path ?? '');
				const name = String((item as FilePathConfig).name ?? '');
				return createFilePathConfig(path, name, true);
			});
		}
		if (Array.isArray(value.tags)) {
			safe.tags = value.tags.filter((tag): tag is PasswordCardManagerSettings['tags'][number] => (
				typeof tag === 'object' && tag !== null &&
				typeof (tag as { id?: unknown }).id === 'string' &&
				typeof (tag as { name?: unknown }).name === 'string'
			));
		}
		if (typeof value.favorites === 'object' && value.favorites !== null && Array.isArray((value.favorites as { items?: unknown }).items)) {
			safe.favorites = value.favorites as PasswordCardManagerSettings['favorites'];
		}
		return safe;
	}

	private isEncryptedExport(value: unknown): value is { encryptedData: EncryptedData } {
		return typeof value === 'object' && value !== null &&
			'encryptedData' in value && typeof value.encryptedData === 'object' && value.encryptedData !== null;
	}

	private isSettingsEnvelope(value: unknown): value is { settings: Record<string, unknown> } {
		return typeof value === 'object' && value !== null &&
			'settings' in value && typeof value.settings === 'object' && value.settings !== null;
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
					.onClick(() => void this.handleExport(includeSensitive)),
			)
			.addButton((button) => button.setButtonText(this.i18n.t('common.cancel') || 'Cancel').onClick(() => this.close()));
	}

	private async handleExport(includeSensitive: boolean): Promise<void> {
		try {
			const exportData: Partial<PasswordCardManagerSettings> = { ...this.plugin.settings };

			if (!includeSensitive) {
				delete exportData.encryptionKeyHint;
				delete exportData.encryptionKeyVerifier;
			}

			const payload = {
				...(this.plugin.settings.exportIncludeMetadata ? {
					metadata: {
						pluginId: this.plugin.manifest.id,
						pluginVersion: this.plugin.manifest.version,
						exportedAt: new Date().toISOString(),
					},
				} : {}),
				settings: exportData,
			};
			let downloadedData: unknown = payload;
			if (this.plugin.settings.enableExportEncryption) {
				const key = this.plugin.keyManager.getKey();
				if (!key) {
					throw new Error('请先在加密密钥管理中设置密钥，再导出加密配置');
				}
				downloadedData = {
					format: 'password-xl-encrypted-settings',
					version: 1,
					encryptedData: await encryptPassword(JSON.stringify(payload), key),
				};
			}

			const json = JSON.stringify(downloadedData, null, 2);
			const blob = new Blob([json], { type: 'application/json' });
			const url = URL.createObjectURL(blob);
			
			const link = createEl('a');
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

class ImportPasswordFileModal extends Modal {
	private readonly i18n = getI18nManager();
	private selectedFile: File | null = null;
	private targetPath = '';
	private importButton!: ButtonComponent;

	constructor(app: App, private plugin: PasswordCardManager) {
		super(app);
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.createEl('h2', { text: this.i18n.localize('导入密码文件', 'Import password file') });
		contentEl.createEl('p', {
			text: this.i18n.localize('选择由 Password XL 导出的 CSV 或 XLSX 文件，记录将追加到目标存储文件。', 'Select a CSV or XLSX file exported by Password XL. Records will be appended to the target storage file.'),
			cls: 'setting-item-description',
		});

		const fileInput = contentEl.createEl('input', { type: 'file' });
		fileInput.accept = '.csv,.xlsx';
		fileInput.addEventListener('change', () => {
			this.selectedFile = fileInput.files?.[0] ?? null;
			this.updateButton();
		});

		new Setting(contentEl)
			.setName(this.i18n.localize('目标存储文件', 'Target storage file'))
			.addDropdown((dropdown) => {
				for (const pathConfig of this.plugin.settings.storageFilePaths) {
					dropdown.addOption(pathConfig.path, pathConfig.name || pathConfig.path);
				}
				this.targetPath = this.plugin.settings.defaultStoragePath ||
					this.plugin.settings.storageFilePaths[0]?.path || '';
				dropdown.setValue(this.targetPath).onChange((value) => {
					this.targetPath = value;
					this.updateButton();
				});
			});

		new Setting(contentEl)
			.addButton((button) => {
				this.importButton = button;
				button
					.setButtonText('开始导入')
					.setClass('mod-cta')
					.setDisabled(true)
					.onClick(() => void this.importFile());
			})
			.addButton((button) => button.setButtonText('取消').onClick(() => this.close()));
		this.updateButton();
	}

	private updateButton(): void {
		this.importButton?.setDisabled(!this.selectedFile || !this.targetPath);
	}

	private async importFile(): Promise<void> {
		if (!this.selectedFile || !this.targetPath) return;
		this.importButton.setDisabled(true);
		try {
			if (this.plugin.settings.enableEncryption && !this.plugin.keyManager.hasKey()) {
				throw new Error('已启用加密，请先设置并解锁加密密钥');
			}
			const passwords = await parsePasswordTransferFile(this.selectedFile);
			await appendPasswords(
				this.app,
				this.targetPath,
				passwords,
				this.plugin.settings.enableEncryption,
			);
			await this.plugin.refreshPasswordViews();
			new Notice(this.i18n.localize(`成功导入 ${passwords.length} 条密码记录`, `Imported ${passwords.length} password records`));
			this.close();
		} catch (error) {
			new Notice(this.i18n.localize('导入失败：', 'Import failed: ') + (error instanceof Error ? error.message : String(error)));
			this.updateButton();
		}
	}
}

class ExportPasswordFileModal extends Modal {
	private readonly i18n = getI18nManager();
	private format: 'csv' | 'xlsx' = 'csv';
	private exportButton!: ButtonComponent;

	constructor(app: App, private plugin: PasswordCardManager) {
		super(app);
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.createEl('h2', { text: this.i18n.localize('导出密码文件', 'Export password file') });
		contentEl.createEl('p', {
			text: this.i18n.localize('导出文件包含明文密码，请妥善保管。加密记录导出前需要先解锁密钥。', 'The export contains plaintext passwords. Store it securely and unlock encrypted records before exporting.'),
			cls: 'setting-item-description',
		});

		new Setting(contentEl)
			.setName(this.i18n.localize('文件格式', 'File format'))
			.addDropdown((dropdown) => dropdown
				.addOption('csv', 'CSV')
				.addOption('xlsx', 'Excel（XLSX）')
				.setValue(this.format)
				.onChange((value) => {
					this.format = value as 'csv' | 'xlsx';
				}));

		new Setting(contentEl)
			.addButton((button) => {
				this.exportButton = button;
				button
					.setButtonText('开始导出')
					.setClass('mod-cta')
					.onClick(() => void this.exportFile());
			})
			.addButton((button) => button.setButtonText('取消').onClick(() => this.close()));
	}

	private async exportFile(): Promise<void> {
		this.exportButton.setDisabled(true);
		try {
			const passwords = await loadPasswordsForExport(
				this.app,
				this.plugin.settings.storageFilePaths,
				this.plugin.keyManager.getKey(),
			);
			if (passwords.length === 0) throw new Error('没有可导出的密码记录');
			if (this.format === 'csv') {
				downloadPasswordsAsCsv(passwords);
			} else {
				await downloadPasswordsAsExcel(passwords);
			}
			new Notice(this.i18n.localize(`成功导出 ${passwords.length} 条密码记录`, `Exported ${passwords.length} password records`));
			this.close();
		} catch (error) {
			new Notice(this.i18n.localize('导出失败：', 'Export failed: ') + (error instanceof Error ? error.message : String(error)));
			this.exportButton.setDisabled(false);
		}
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
			this.plugin.lockEncryptionKey();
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
	private plugin: PasswordCardManager;
	private keyInput = '';
	
	constructor(app: App, plugin: PasswordCardManager) {
		super(app);
		this.plugin = plugin;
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
			.addText((text) => text
				.setPlaceholder(this.i18n.t('settings.encryptionKey') || 'Enter your encryption key')
				.onChange((value) => {
					this.keyInput = value;
				}));

		new Setting(contentEl)
			.addButton((button) =>
				button
					.setButtonText(this.i18n.t('common.confirm') || 'Verify')
					.setClass('mod-cta')
					.onClick(() => void this.verifyKey()),
			)
			.addButton((button) => button.setButtonText(this.i18n.t('common.cancel') || 'Cancel').onClick(() => this.close()));
	}

	private async verifyKey(): Promise<void> {
		if (!(await this.plugin.verifyEncryptionKey(this.keyInput))) {
			new Notice('Encryption key does not match');
			return;
		}

		new Notice(this.i18n.t('success.settingsUpdated') || 'Encryption key verified');
		this.plugin.refreshEncryptionKeyTimeout();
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
						void navigator.clipboard.writeText(this.randomKey);
						new Notice(this.i18n.t('success.copied') || 'Key copied to clipboard');
					}),
			)
			.addButton((button) =>
				button
					.setButtonText(this.i18n.t('settingsTab.iHaveSavedKey') || 'I Have Saved the Key')
					.setClass('mod-cta')
					.setWarning()
					.onClick(async () => {
						try {
							await this.plugin.setEncryptionKey(this.randomKey);
							new Notice(this.i18n.t('success.settingsUpdated') || 'Encryption key set successfully');
							this.close();
							this.plugin.settings.enableEncryption = true;
							await this.plugin.saveSettings();
						} catch (error) {
							new Notice(error instanceof Error ? error.message : String(error));
						}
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
