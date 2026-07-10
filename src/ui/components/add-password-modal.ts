import { App, Modal, Notice, Setting } from 'obsidian';
import PasswordCardManager from '../../main';
import { serializePassword } from '../../utils';
import { t } from '../../utils/i18n';

/**
 * 新增账密弹窗
 * 允许用户快速创建新的密码卡片
 */
export class AddPasswordModal extends Modal {
	plugin: PasswordCardManager;
	
	// 表单数据
	titleValue: string = '';
	urlValue: string = '';
	usernameValue: string = '';
	passwordValue: string = '';
	emailValue: string = '';
	phoneValue: string = '';
	notesValue: string = '';
	tagsValue: string = '';
	customPath: string = '';
	
	constructor(app: App, plugin: PasswordCardManager) {
		super(app);
		this.plugin = plugin;
	}

	onOpen() {
		const { contentEl } = this;
		
		contentEl.createEl('h2', { text: t('mainView.title') });
		contentEl.createEl('p', { 
			text: t('mainView.noPasswordsHint'),
			cls: 'setting-item-description'
		});

		// 标题
		new Setting(contentEl)
			.setName(t('card.username'))
			.setDesc('账户名称')
			.addText((text) => {
				text.setPlaceholder('例如：GitHub 账户')
					.setValue(this.titleValue)
					.onChange((value) => {
						this.titleValue = value;
					});
				text.inputEl.addEventListener('keydown', (event) => {
					if (event.key === 'Enter') {
						event.preventDefault();
						this.savePassword();
					}
				});
			});

		// 网站 URL
		new Setting(contentEl)
			.setName(t('card.url'))
			.setDesc('网站地址')
			.addText((text) => {
				text.setPlaceholder('https://github.com')
					.setValue(this.urlValue)
					.onChange((value) => {
						this.urlValue = value;
					});
			});

		// 用户名
		new Setting(contentEl)
			.setName(t('card.username'))
			.setDesc('登录用户名')
			.addText((text) => {
				text.setPlaceholder('user@example.com')
					.setValue(this.usernameValue)
					.onChange((value) => {
						this.usernameValue = value;
					});
			});

		// 密码
		new Setting(contentEl)
			.setName(t('card.password'))
			.setDesc('登录密码')
			.addText((text) => {
				text.setPlaceholder('••••••••')
					.setValue(this.passwordValue)
					.onChange((value) => {
						this.passwordValue = value;
					});
				text.inputEl.type = 'password';
			});

		// 邮箱
		new Setting(contentEl)
			.setName(t('card.email'))
			.setDesc('备用邮箱')
			.addText((text) => {
				text.setPlaceholder('backup@example.com')
					.setValue(this.emailValue)
					.onChange((value) => {
						this.emailValue = value;
					});
			});

		// 电话
		new Setting(contentEl)
			.setName(t('card.phone'))
			.setDesc('备用电话')
			.addText((text) => {
				text.setPlaceholder('+86 138 0000 0000')
					.setValue(this.phoneValue)
					.onChange((value) => {
						this.phoneValue = value;
					});
			});

		// 备注
		new Setting(contentEl)
			.setName(t('card.note'))
			.setDesc('备注信息')
			.addTextArea((text) => {
				text.setPlaceholder('其他备注信息...')
					.setValue(this.notesValue)
					.onChange((value) => {
						this.notesValue = value;
					});
				text.inputEl.rows = 4;
			});

		// 标签
		new Setting(contentEl)
			.setName(t('tags.title'))
			.setDesc('用空格分隔多个标签')
			.addText((text) => {
				text.setPlaceholder('#工作 #重要')
					.setValue(this.tagsValue)
					.onChange((value) => {
						this.tagsValue = value;
					});
			});

		// 保存路径选择
		new Setting(contentEl)
			.setName('保存路径')
			.setDesc('选择保存此账密的文件路径')
			.addDropdown((dropdown) => {
				// 获取配置的存储路径列表
				const storagePaths = this.plugin.settings.storageFilePaths || [];
				
				if (storagePaths.length === 0) {
					dropdown.addOption('default', '请先在设置中配置存储路径');
					dropdown.setValue('default');
					dropdown.setDisabled(true);
				} else {
					storagePaths.forEach((pathConfig, index) => {
						dropdown.addOption(pathConfig.path, pathConfig.name || pathConfig.path);
					});
					
					// 默认选择第一个路径
					if (storagePaths.length > 0) {
						const firstPath = storagePaths[0];
						if (firstPath) {
							this.customPath = firstPath.path;
							dropdown.setValue(firstPath.path);
						}
					}
					
					dropdown.onChange((value) => {
						this.customPath = value;
					});
				}
			});

		// 按钮区域
		const buttonContainer = contentEl.createDiv({ cls: 'modal-button-container' });
		
		// 保存按钮
		const saveButton = buttonContainer.createEl('button', {
			text: t('common.add'),
			cls: 'mod-cta'
		});
		saveButton.addEventListener('click', () => {
			this.savePassword();
		});

		// 取消按钮
		const cancelButton = buttonContainer.createEl('button', {
			text: t('common.cancel')
		});
		cancelButton.addEventListener('click', () => {
			this.close();
		});

		// 自动聚焦到标题输入框
		setTimeout(() => {
			const firstInput = contentEl.find('input[type="text"]') as HTMLInputElement;
			if (firstInput) {
				firstInput.focus();
			}
		}, 100);
	}

	async savePassword() {
		// 验证必填字段
		if (!this.titleValue.trim()) {
			new Notice('账户名称不能为空');
			return;
		}

		if (!this.usernameValue.trim()) {
			new Notice('用户名不能为空');
			return;
		}

		if (!this.passwordValue.trim()) {
			new Notice('密码不能为空');
			return;
		}

		try {
			// 解析标签
			const tags = this.tagsValue.trim() ? 
				this.tagsValue.split(/\s+/).filter(tag => tag.startsWith('#')).map(tag => tag.substring(1)) :
				[];

			// 构建密码数据
			const passwordData = {
				name: this.titleValue.trim(),
				url: this.urlValue.trim(),
				username: this.usernameValue.trim(),
				password: this.passwordValue.trim(),
				email: this.emailValue.trim(),
				phone: this.phoneValue.trim(),
				notes: this.notesValue.trim(),
				tags: tags,
				customFields: {}
			};

			// 序列化为 Markdown
			const markdown = serializePassword(passwordData);

			// 确定保存路径
			let storagePath: string;
			
			if (this.customPath) {
				// 使用用户选择的路径
				storagePath = this.customPath;
			} else {
				// 如果没有选择路径，使用第一个配置的路径
				const storagePaths = this.plugin.settings.storageFilePaths || [];
				if (storagePaths.length === 0) {
					new Notice('请先在插件设置中配置存储路径');
					return;
				}
				const firstPath = storagePaths[0];
				if (firstPath) {
					storagePath = firstPath.path;
				} else {
					new Notice('配置的存储路径无效');
					return;
				}
			}

			// 检查文件是否存在
			const exists = await this.app.vault.adapter.exists(storagePath);
			
			if (exists) {
				// 文件已存在，追加内容
				const existingContent = await this.app.vault.adapter.read(storagePath);
				const updatedContent = existingContent.trimEnd() + '\n\n' + markdown;
				await this.app.vault.adapter.write(storagePath, updatedContent);
				new Notice(t('success.saved'));
			} else {
				// 创建文件夹（如果不存在）
				const folderPath = storagePath.substring(0, storagePath.lastIndexOf('/'));
				if (folderPath) {
					const folderExists = await this.app.vault.adapter.exists(folderPath);
					if (!folderExists) {
						await this.app.vault.createFolder(folderPath);
					}
				}
				
				// 创建新文件
				await this.app.vault.create(storagePath, markdown);
				new Notice(t('success.saved'));
			}
			this.close();

			// 刷新视图
			this.app.workspace.trigger('password-xl:refresh');

		} catch (error) {
			console.error('Failed to save password / 保存密码失败:', error);
			new Notice(t('errors.saveFailed') + ': ' + (error as Error).message);
		}
	}

	onClose() {
		const { contentEl } = this;
		contentEl.empty();
	}
}