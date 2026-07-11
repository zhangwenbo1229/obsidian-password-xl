import { normalizePath, Notice, Platform, Plugin, TFile } from 'obsidian';
import { DEFAULT_SETTINGS, PasswordCardManagerSettingTab } from './settings';
import { PasswordCardManagerSettings } from './types';
import { KeyManager } from './utils/key-manager';
import {
	decryptPassword,
	deserializeEncryptedData,
	encryptPassword,
	isEncryptedData,
	serializeEncryptedData,
} from './utils/encryption';
import {
	rotateEncryptionKeyForStorage,
	recoverInterruptedKeyRotation,
	validateEncryptionKeyForStorage,
} from './utils/password-storage';
import { PasswordCardView, VIEW_TYPE } from './ui/password-card-view';
import { AddPasswordModal } from './ui/components/add-password-modal';
import { initI18n, getI18nManager, localized } from './utils/i18n';
import { TagManager } from './utils/tag-manager';
import { FavoritesManager } from './utils/favorites-manager';

const BODY_CLASS = 'password-xl-v1-2-5';
const KEY_VERIFIER_TEXT = 'password-xl-key-verifier';

export default class PasswordCardManager extends Plugin {
	settings!: PasswordCardManagerSettings;
	keyManager!: KeyManager;
	tagManager!: TagManager;
	favoritesManager!: FavoritesManager;
	i18n = getI18nManager();
	private backupTimer: number | null = null;
	private backupScheduleSignature = '';

	async onload() {
		await this.loadSettings();
		const rotationRecovery = await recoverInterruptedKeyRotation(this.app);
		if (rotationRecovery.recovered) {
			this.settings.encryptionKeyVerifier = rotationRecovery.previousVerifier;
			await this.saveData(this.settings);
		}
		this.keyManager = new KeyManager();
		this.tagManager = new TagManager(this.settings.tags, (tags) => {
			this.settings.tags = tags;
			void this.saveMetadata();
		});
		let initialFavorites = this.settings.favorites;
		let migratedLegacyFavorites = false;
		if (initialFavorites.items.length === 0 && initialFavorites.lastUpdated === 0) {
			let legacyFavorites: unknown = this.app.loadLocalStorage('password-card-favorites');
			if (!legacyFavorites) {
				// One-time migration from releases that used global browser storage.
				const serialized = window.localStorage.getItem('password-card-favorites');
				if (serialized) {
					try { legacyFavorites = JSON.parse(serialized) as unknown; } catch { legacyFavorites = null; }
				}
			}
			if (
				typeof legacyFavorites === 'object' && legacyFavorites !== null &&
				Array.isArray((legacyFavorites as { items?: unknown }).items)
			) {
				initialFavorites = legacyFavorites as typeof initialFavorites;
				migratedLegacyFavorites = true;
			}
		}
		this.favoritesManager = new FavoritesManager(initialFavorites, (favorites) => {
			this.settings.favorites = favorites;
			void this.saveMetadata();
		});
		if (migratedLegacyFavorites) {
			this.settings.favorites = initialFavorites;
			void this.saveMetadata();
			window.localStorage.removeItem('password-card-favorites');
		}
		// Initialize i18n with user's language preference
		initI18n(this.settings.language);
		
		// Obsidian automatically loads styles.css - no need to manually load
		// Force CSS refresh by adding version-specific class
		document.body.classList.add(BODY_CLASS);

		this.addSettingTab(new PasswordCardManagerSettingTab(this.app, this));
		
		this.registerView(
			VIEW_TYPE,
			(leaf) => new PasswordCardView(leaf, this)
		);

		// 添加新增账密命令
		this.addCommand({
			id: 'add-new-password',
			name: '新增账密',
			callback: () => {
				new AddPasswordModal(
					this.app,
					this,
					undefined,
					undefined,
					this.tagManager.getAllTagNames(),
					this.tagManager.getSelectedTagNames(),
				).open();
			}
		});

		this.addRibbonIcon('key', this.i18n.t('mainView.title'), () => {
			void this.activateView();
		});

		this.configureAutoBackup();
	}

	onunload() {
		this.keyManager.clearKey();
		if (this.backupTimer !== null) {
			window.clearInterval(this.backupTimer);
			this.backupTimer = null;
		}
		document.body.classList.remove(BODY_CLASS);
	}

	async setEncryptionKey(key: string): Promise<void> {
		if (!(await this.verifyEncryptionKey(key))) {
			throw new Error('Encryption key does not match existing encrypted data');
		}

		if (!this.settings.encryptionKeyVerifier) {
			const verifier = await encryptPassword(KEY_VERIFIER_TEXT, key);
			this.settings.encryptionKeyVerifier = serializeEncryptedData(verifier);
			await this.saveSettings();
		}

		const timeoutMinutes = this.settings.encryptionKeyTimeout;
		const timeoutMs = timeoutMinutes > 0 ? timeoutMinutes * 60 * 1000 : 0;
		this.keyManager.setKey(key, timeoutMs);
		await this.refreshPasswordViews();
	}

	async verifyEncryptionKey(key: string): Promise<boolean> {
		if (this.settings.encryptionKeyVerifier) {
			try {
				const verifier = deserializeEncryptedData(this.settings.encryptionKeyVerifier);
				return await decryptPassword(verifier, key) === KEY_VERIFIER_TEXT;
			} catch {
				return false;
			}
		}

		const existingDataResult = await validateEncryptionKeyForStorage(
			this.app,
			this.settings.storageFilePaths,
			key,
		);
		return existingDataResult !== false;
	}

	async changeEncryptionKey(oldKey: string, newKey: string): Promise<void> {
		if (!(await this.verifyEncryptionKey(oldKey))) {
			throw new Error('原密钥不正确');
		}
		if (oldKey === newKey) {
			throw new Error('新密钥不能与原密钥相同');
		}

		const previousVerifier = this.settings.encryptionKeyVerifier;
		const transaction = await rotateEncryptionKeyForStorage(
			this.app,
			this.settings.storageFilePaths,
			oldKey,
			newKey,
			previousVerifier,
		);
		try {
			this.settings.encryptionKeyVerifier = serializeEncryptedData(
				await encryptPassword(KEY_VERIFIER_TEXT, newKey),
			);
			await this.saveSettings();
			const timeoutMs = this.settings.encryptionKeyTimeout > 0
				? this.settings.encryptionKeyTimeout * 60 * 1000
				: 0;
			this.keyManager.setKey(newKey, timeoutMs);
			await this.refreshPasswordViews();
			await transaction.commit();
		} catch (error) {
			await transaction.rollback();
			this.settings.encryptionKeyVerifier = previousVerifier;
			const timeoutMs = this.settings.encryptionKeyTimeout > 0
				? this.settings.encryptionKeyTimeout * 60 * 1000
				: 0;
			this.keyManager.setKey(oldKey, timeoutMs);
			try {
				await this.saveSettings();
			} catch (restoreError) {
				console.error('Failed to restore encryption key verifier:', restoreError);
			}
			throw error;
		}
	}

	refreshEncryptionKeyTimeout(): void {
		const timeoutMinutes = this.settings.encryptionKeyTimeout;
		const timeoutMs = timeoutMinutes > 0 ? timeoutMinutes * 60 * 1000 : 0;
		this.keyManager.refreshKeyTimer(timeoutMs);
	}

	lockEncryptionKey(): void {
		this.keyManager.clearKey();
	}

	async refreshPasswordViews(): Promise<void> {
		for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
			if (leaf.view instanceof PasswordCardView) {
				await leaf.view.refreshData();
			}
		}
	}

	async loadSettings() {
		const loadedSettings = ((await this.loadData()) ?? {}) as Record<string, unknown>;
		const hadStorageFolder = Object.prototype.hasOwnProperty.call(loadedSettings, 'storageFolder');
		this.removeLegacySettings(loadedSettings);
		if (loadedSettings.encryptionAlgorithm !== 'AES-256-GCM') {
			delete loadedSettings.encryptionAlgorithm;
		}
		this.settings = Object.assign(
			{},
			DEFAULT_SETTINGS,
			loadedSettings as Partial<PasswordCardManagerSettings>,
		);
		if (
			this.settings.encryptionKeyVerifier &&
			!isEncryptedData(this.settings.encryptionKeyVerifier)
		) {
			delete this.settings.encryptionKeyVerifier;
		}
		if (!this.isAutoBackupPathSupported()) {
			this.settings.enableAutoBackup = false;
		}
		if (hadStorageFolder || !this.isAutoBackupPathSupported()) {
			await this.saveData(this.settings);
		}
	}

	async saveSettings(applyRuntime = true) {
		this.removeLegacySettings(this.settings as unknown as Record<string, unknown>);
		if (!this.isAutoBackupPathSupported()) {
			this.settings.enableAutoBackup = false;
		}
		await this.saveData(this.settings);
		this.configureAutoBackup();
		if (!applyRuntime) return;
		for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
			if (leaf.view instanceof PasswordCardView) {
				leaf.view.applySettings();
			}
		}
	}

	private async saveMetadata(): Promise<void> {
		await this.saveData(this.settings);
	}

	private removeLegacySettings(settings: Record<string, unknown>): void {
		for (const key of [
			'rememberEncryptionKey',
			'passwordStrengthIndicator',
			'antiScreenshotProtection',
			'defaultCardTemplate',
			'confirmBeforeDelete',
			'autoLockTimeout',
			'storageFolder',
		]) {
			delete settings[key];
		}
	}

	private configureAutoBackup(): void {
		const signature = JSON.stringify({
			enabled: this.settings.enableAutoBackup,
			frequency: this.settings.backupFrequency,
			path: this.settings.autoBackupPath,
			maxCount: this.settings.maxBackupCount,
			storagePaths: this.settings.storageFilePaths.map((item) => item.path),
		});
		if (signature === this.backupScheduleSignature) return;
		this.backupScheduleSignature = signature;

		if (this.backupTimer !== null) {
			window.clearInterval(this.backupTimer);
			this.backupTimer = null;
		}
		if (!this.settings.enableAutoBackup) return;

		this.backupTimer = window.setInterval(
			() => void this.runAutoBackup(),
			Math.max(1, this.settings.backupFrequency) * 60 * 60 * 1000,
		);
	}

	async runBackupNow(): Promise<void> {
		await this.runAutoBackup(true);
	}

	private async runAutoBackup(showSuccess = false): Promise<void> {
		try {
			const sources = await this.readBackupSources();
			if (sources.length === 0) throw new Error('没有可备份的密码文件');
			if (this.isAbsoluteFileSystemPath(this.settings.autoBackupPath)) {
				await this.runExternalBackup(sources);
			} else {
				await this.runVaultBackup(sources);
			}
			if (showSuccess) new Notice(localized(`自动备份完成，共 ${sources.length} 个文件`, `Automatic backup completed for ${sources.length} files`));
		} catch (error) {
			console.error('Password XL automatic backup failed:', error);
			new Notice(localized('自动备份失败：', 'Automatic backup failed: ') + (error instanceof Error ? error.message : String(error)));
		}
	}

	private async readBackupSources(): Promise<Array<{ name: string; content: string }>> {
		const sources: Array<{ name: string; content: string }> = [];
		for (const pathConfig of this.settings.storageFilePaths) {
			if (!pathConfig.isRelative) continue;
			const source = this.app.vault.getAbstractFileByPath(normalizePath(pathConfig.path));
			if (!(source instanceof TFile)) continue;
			sources.push({
				name: this.getBackupSourceName(source.path),
				content: await this.app.vault.read(source),
			});
		}
		return sources;
	}

	private async runVaultBackup(sources: Array<{ name: string; content: string }>): Promise<void> {
		const backupFolder = this.normalizeVaultFolder(this.settings.autoBackupPath);
		await this.ensureVaultFolder(backupFolder);
		const timestamp = Date.now().toString();
		for (const source of sources) {
			const backupPath = normalizePath(`${backupFolder}/password-xl-${timestamp}-${source.name}`);
			await this.app.vault.create(backupPath, source.content);
		}
		const backups = this.app.vault.getFiles()
			.filter((file) => file.path.startsWith(`${backupFolder}/password-xl-`))
			.sort((a, b) => b.stat.ctime - a.stat.ctime);
		const retainedRuns = new Set(
			backups
				.map((file) => file.name.match(/^password-xl-(\d+)-/)?.[1])
				.filter((run): run is string => Boolean(run))
				.filter((run, index, runs) => runs.indexOf(run) === index)
				.slice(0, Math.max(1, this.settings.maxBackupCount)),
		);
		for (const obsolete of backups.filter((file) => {
			const run = file.name.match(/^password-xl-(\d+)-/)?.[1];
			return Boolean(run) && !retainedRuns.has(run!);
		})) {
			await this.app.vault.delete(obsolete);
		}
	}

	private async runExternalBackup(sources: Array<{ name: string; content: string }>): Promise<void> {
		if (!Platform.isDesktopApp) {
			throw new Error('移动端不支持库外绝对备份路径');
		}
		const desktopRequire = (window as unknown as { require: (moduleId: string) => unknown }).require;
		const fs = desktopRequire('fs/promises') as typeof import('fs/promises');
		const path = desktopRequire('path') as typeof import('path');
		const backupFolder = path.resolve(this.settings.autoBackupPath.trim());
		await fs.mkdir(backupFolder, { recursive: true });
		const timestamp = Date.now().toString();
		for (const source of sources) {
			await fs.writeFile(
				path.join(backupFolder, `password-xl-${timestamp}-${source.name}`),
				source.content,
				'utf8',
			);
		}
		const entries = await fs.readdir(backupFolder, { withFileTypes: true });
		const backups = await Promise.all(entries
			.filter((entry) => entry.isFile() && entry.name.startsWith('password-xl-'))
			.map(async (entry) => {
				const fullPath = path.join(backupFolder, entry.name);
				return { fullPath, mtime: (await fs.stat(fullPath)).mtimeMs };
			}));
		backups.sort((a, b) => b.mtime - a.mtime);
		const retainedRuns = new Set(
			backups
				.map((backup) => path.basename(backup.fullPath).match(/^password-xl-(\d+)-/)?.[1])
				.filter((run): run is string => Boolean(run))
				.filter((run, index, runs) => runs.indexOf(run) === index)
				.slice(0, Math.max(1, this.settings.maxBackupCount)),
		);
		for (const obsolete of backups.filter((backup) => {
			const run = path.basename(backup.fullPath).match(/^password-xl-(\d+)-/)?.[1];
			return Boolean(run) && !retainedRuns.has(run!);
		})) {
			await fs.unlink(obsolete.fullPath);
		}
	}

	private getBackupSourceName(sourcePath: string): string {
		let hash = 2166136261;
		for (const character of sourcePath) {
			hash ^= character.charCodeAt(0);
			hash = Math.imul(hash, 16777619);
		}
		const safeName = sourcePath.replace(/[^a-zA-Z0-9._-]+/g, '_');
		return `${safeName}-${(hash >>> 0).toString(16)}`;
	}

	private isAbsoluteFileSystemPath(path: string): boolean {
		const value = path.trim();
		return /^[a-zA-Z]:[\\/]/.test(value) || value.startsWith('\\\\') || value.startsWith('/');
	}

	isAutoBackupPathSupported(path = this.settings.autoBackupPath): boolean {
		return Platform.isDesktopApp || !this.isAbsoluteFileSystemPath(path);
	}

	private normalizeVaultFolder(path: string): string {
		const value = path.trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
		if (!value || /^[a-zA-Z]:\//.test(value) || value.split('/').includes('..')) {
			throw new Error('备份路径必须是库内相对路径');
		}
		return normalizePath(value);
	}

	private async ensureVaultFolder(folderPath: string): Promise<void> {
		let current = '';
		for (const part of folderPath.split('/')) {
			current = current ? `${current}/${part}` : part;
			if (!this.app.vault.getAbstractFileByPath(current)) {
				await this.app.vault.createFolder(current);
			}
		}
	}

	async activateView() {
		const { workspace } = this.app;

		let leaf = workspace.getLeavesOfType(VIEW_TYPE)[0];

		if (!leaf) {
			leaf = workspace.getLeaf();
			await leaf.setViewState({ type: VIEW_TYPE, active: true });
		}

		await workspace.revealLeaf(leaf);
	}
}
