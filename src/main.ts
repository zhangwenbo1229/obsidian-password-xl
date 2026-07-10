import { Plugin } from 'obsidian';
import {
	DEFAULT_SETTINGS,
} from './settings';
import { PasswordCardManagerSettingTab } from './settings';
import { PasswordCardManagerSettings } from './types';
import { 
	parsePasswordFile, 
	serializePassword, 
	parseTags,
	encryptPasswordField,
	decryptPasswordField,
	serializePasswordFileWithEncryption,
	parsePasswordContentWithDecryption,
	isPasswordEncrypted,
	getEncryptionStatus,
	KeyManager
} from './utils';
import { PasswordCardView, VIEW_TYPE } from './ui/password-card-view';
import { AddPasswordModal } from './ui/components/add-password-modal';
import { initI18n, getI18nManager } from './utils/i18n';

export default class PasswordCardManager extends Plugin {
	settings!: PasswordCardManagerSettings;
	keyManager!: KeyManager;
	i18n = getI18nManager();

	async onload() {
		await this.loadSettings();
		this.keyManager = new KeyManager();

		// Initialize i18n with user's language preference
		initI18n(this.settings.language);
		
		// Obsidian automatically loads styles.css - no need to manually load
		// Force CSS refresh by adding version-specific class
		document.body.classList.add('password-xl-v1-2-5');

		this.addSettingTab(new PasswordCardManagerSettingTab(this.app, this));
		
		this.registerView(
			VIEW_TYPE,
			(leaf) => new PasswordCardView(leaf, this)
		);

		// 添加新增账密命令
		this.addCommand({
			id: 'add-new-password',
			name: this.i18n.t('mainView.title'),
			callback: () => {
				new AddPasswordModal(this.app, this).open();
			}
		});

		this.addRibbonIcon('key', this.i18n.t('mainView.title'), () => {
			this.activateView();
		});

		// Add a test command for encryption
		this.addCommand({
			id: 'test-encryption',
			name: 'Test encryption functionality',
			callback: () => this.testEncryption()
		});
		
		// Test the password parser functionality
		const sampleMarkdown = `## 测试账户
用户名: test@example.com
密码: password123
标签: #测试 #工作
备注: 这是一个测试账户`;
		
		try {
			const parsed = parsePasswordFile(sampleMarkdown);
			console.log('Parsed password entries:', parsed);
			
			if (parsed.length > 0 && parsed[0]) {
				const serialized = serializePassword(parsed[0]);
				console.log('Serialized password:', serialized);
			}
		} catch (error) {
			console.error('Error testing password parser:', error);
		}
	}

	async testEncryption() {
		const { Notice } = require('obsidian');
		
		try {
			// Test password encryption
			const testPassword = { 
				name: 'Test Account',
				url: 'https://example.com',
				username: 'test@example.com',
				password: 'testPassword123',
				tags: ['test', 'encryption'],
				notes: 'Test encryption functionality',
				customFields: {}
			};

			// Encrypt the password
			const encrypted = await encryptPasswordField(testPassword);
			new Notice('Password encrypted successfully!');
			console.log('Encrypted password data:', encrypted);
			
			// Decrypt the password
			const decrypted = await decryptPasswordField(encrypted);
			new Notice('Password decrypted successfully!');
			console.log('Decrypted password data:', decrypted);
			
			// Verify encryption status
			const status = getEncryptionStatus(encrypted);
			console.log('Encryption status:', status);
			
		} catch (error) {
			new Notice('Encryption test failed: ' + (error as Error).message);
			console.error('Encryption test error:', error);
		}
	}

	onunload() {}

	async loadSettings() {
		this.settings = Object.assign(
			{},
			DEFAULT_SETTINGS,
			(await this.loadData()) as Partial<PasswordCardManagerSettings>,
		);
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}

	async activateView() {
		const { workspace } = this.app;

		let leaf = workspace.getLeavesOfType(VIEW_TYPE)[0];

		if (!leaf) {
			leaf = workspace.getLeaf();
			await leaf.setViewState({ type: VIEW_TYPE, active: true });
		}

		workspace.revealLeaf(leaf);
	}
}