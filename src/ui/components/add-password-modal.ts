import { App, Modal, Notice, Setting } from 'obsidian';
import PasswordCardManager from '../../main';
import { PasswordCard, PasswordData } from '../../types';
import { appendPassword, movePassword } from '../../utils/password-storage';
import { localized, t } from '../../utils/i18n';

/**
 * 新增账密弹窗
 * 允许用户快速创建新的密码卡片
 */
export class AddPasswordModal extends Modal {
	plugin: PasswordCardManager;
	private existingCard?: PasswordCard;
	private onSaved?: (data: PasswordData) => void | Promise<void>;
	private availableTags: string[];
	private selectedTags: string[];
	private customFields: Array<{ name: string; value: string }> = [];
	private tagInputValue = '';
	
	// 表单数据
	titleValue: string = '';
	urlValue: string = '';
	usernameValue: string = '';
	passwordValue: string = '';
	notesValue: string = '';
	customPath: string = '';
	
	constructor(
		app: App,
		plugin: PasswordCardManager,
		existingCard?: PasswordCard,
		onSaved?: (data: PasswordData) => void | Promise<void>,
		availableTags: string[] = [],
		initialTags: string[] = [],
	) {
		super(app);
		this.plugin = plugin;
		this.existingCard = existingCard;
		this.onSaved = onSaved;
		this.availableTags = Array.from(new Set([
			...availableTags,
			...(existingCard?.tags ?? []),
		])).sort((a, b) => a.localeCompare(b));
		this.selectedTags = Array.from(new Set(existingCard?.tags ?? initialTags));

		if (existingCard) {
			this.titleValue = existingCard.title;
			this.urlValue = existingCard.url ?? '';
			this.usernameValue = existingCard.username ?? '';
			this.passwordValue = existingCard.password ?? '';
			this.notesValue = existingCard.notes ?? '';
			this.customPath = existingCard.sourcePath ?? '';
			this.customFields = Object.entries(existingCard.customFields ?? {}).map(([name, value]) => ({
				name,
				value,
			}));
		}
	}

	onOpen() {
		const { contentEl } = this;
		this.modalEl.addClass('password-entry-modal');
		
		contentEl.createEl('h2', { text: this.existingCard ? '编辑账密' : t('mainView.title') });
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
						void this.savePassword();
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

		this.renderCustomFieldsEditor(contentEl);

		// 备注
		const notesSetting = new Setting(contentEl)
			.setName(t('card.note'))
			.setDesc('备注信息')
			.addTextArea((text) => {
				text.setPlaceholder('其他备注信息...')
					.setValue(this.notesValue)
					.onChange((value) => {
						this.notesValue = value;
					});
				text.inputEl.rows = 4;
				text.inputEl.addClass('password-notes-input');
			});
		notesSetting.settingEl.addClass('password-notes-setting');

		this.renderTagPicker(contentEl);

		// 保存路径选择
		new Setting(contentEl)
			.setName('保存路径')
			.setDesc(this.existingCard ? '可将账密移动到其他存储文件' : '选择保存此账密的文件路径')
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
					
					const configuredDefault = this.plugin.settings.defaultStoragePath;
					const selectedPath = storagePaths.find(
						(pathConfig) => pathConfig.path === configuredDefault,
					) ?? storagePaths[0];
					if (selectedPath) {
						const selectedValue = this.existingCard?.sourcePath ?? selectedPath.path;
						this.customPath = selectedValue;
						dropdown.setValue(selectedValue);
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
			text: this.existingCard ? t('common.confirm') : t('common.add'),
			cls: 'mod-cta'
		});
		saveButton.addEventListener('click', () => {
			void this.savePassword();
		});

		// 取消按钮
		const cancelButton = buttonContainer.createEl('button', {
			text: t('common.cancel')
		});
		cancelButton.addEventListener('click', () => {
			this.close();
		});

		// 自动聚焦到标题输入框
		window.setTimeout(() => {
			const firstInput = contentEl.find('input[type="text"]') as HTMLInputElement;
			if (firstInput) {
				firstInput.focus();
			}
		}, 100);
	}

	private renderCustomFieldsEditor(container: HTMLElement): void {
		if (this.customFields.length === 0) {
			this.customFields.push({ name: '', value: '' });
		}

		const section = container.createDiv('password-custom-fields-section');
		const header = section.createDiv('password-custom-fields-header');
		const heading = header.createDiv('password-custom-fields-heading');
		heading.createDiv({ text: '自定义字段', cls: 'password-custom-fields-title' });
		heading.createDiv({
			text: '可添加手机号、邮箱或其他任意字段',
			cls: 'setting-item-description',
		});
		const addButton = header.createEl('button', {
			text: '添加字段',
			cls: 'password-custom-field-add',
		});
		const list = section.createDiv('password-custom-fields-list');

		const renderRows = () => {
			list.empty();
			this.customFields.forEach((field, index) => {
				const row = list.createDiv('password-custom-field-row');
				const nameInput = row.createEl('input', {
					type: 'text',
					placeholder: '字段名，例如：手机号',
					cls: 'password-custom-field-name',
				});
				nameInput.value = field.name;
				nameInput.addEventListener('input', () => {
					field.name = nameInput.value;
				});

				const valueInput = row.createEl('input', {
					type: 'text',
					placeholder: '字段值',
					cls: 'password-custom-field-value',
				});
				valueInput.value = field.value;
				valueInput.addEventListener('input', () => {
					field.value = valueInput.value;
				});

				const removeButton = row.createEl('button', {
					text: '删除',
					cls: 'password-custom-field-remove',
				});
				removeButton.addEventListener('click', () => {
					this.customFields.splice(index, 1);
					if (this.customFields.length === 0) {
						this.customFields.push({ name: '', value: '' });
					}
					renderRows();
				});
			});
		};

		addButton.addEventListener('click', () => {
			this.customFields.push({ name: '', value: '' });
			renderRows();
			const inputs = list.querySelectorAll<HTMLInputElement>('.password-custom-field-name');
			inputs.item(inputs.length - 1)?.focus();
		});
		renderRows();
	}

	private renderTagPicker(container: HTMLElement): void {
		const section = container.createDiv('password-tag-picker-section');
		section.createDiv({ text: '标签', cls: 'password-tag-picker-title' });
		section.createDiv({
			text: '从右侧标签树已有标签中选择；输入文字可筛选选项',
			cls: 'setting-item-description',
		});

		const selectedContainer = section.createDiv('password-selected-tags');
		const inputWrapper = section.createDiv('password-tag-input-wrapper');
		const input = inputWrapper.createEl('input', {
			type: 'text',
			placeholder: '输入标签名称进行筛选',
			cls: 'password-tag-input',
		});
		const suggestions = inputWrapper.createDiv('password-tag-suggestions');

		const renderSelected = () => {
			selectedContainer.empty();
			this.selectedTags.forEach((tag) => {
				const chip = selectedContainer.createDiv('password-selected-tag');
				chip.createSpan({ text: tag });
				const remove = chip.createEl('button', { text: '×', cls: 'password-selected-tag-remove' });
				remove.addEventListener('click', () => {
					this.selectedTags = this.selectedTags.filter((selected) => selected !== tag);
					renderSelected();
					renderSuggestions(input.value);
				});
			});
		};

		const selectTag = (tag: string) => {
			if (!this.selectedTags.includes(tag)) {
				this.selectedTags.push(tag);
				renderSelected();
			}
			input.value = '';
			this.tagInputValue = '';
			renderSuggestions('');
			input.focus();
		};

		const renderSuggestions = (query: string) => {
			this.tagInputValue = query;
			const normalizedQuery = query.trim().toLowerCase();
			const matches = this.availableTags.filter((tag) =>
				!this.selectedTags.includes(tag) &&
				(!normalizedQuery || tag.toLowerCase().includes(normalizedQuery)),
			);

			suggestions.empty();
			suggestions.classList.toggle('visible', document.activeElement === input && matches.length > 0);
			matches.forEach((tag) => {
				const option = suggestions.createEl('button', {
					text: tag,
					cls: 'password-tag-suggestion',
				});
				option.addEventListener('mousedown', (event) => {
					event.preventDefault();
					selectTag(tag);
				});
			});
		};

		input.addEventListener('focus', () => renderSuggestions(input.value));
		input.addEventListener('input', () => renderSuggestions(input.value));
		input.addEventListener('keydown', (event) => {
			if (event.key === 'Enter') {
				const firstMatch = this.availableTags.find((tag) =>
					!this.selectedTags.includes(tag) &&
					tag.toLowerCase().includes(input.value.trim().toLowerCase()),
				);
				if (firstMatch) {
					event.preventDefault();
					selectTag(firstMatch);
				}
			}
		});
		input.addEventListener('blur', () => {
			window.setTimeout(() => suggestions.removeClass('visible'), 100);
		});

		renderSelected();
	}

	async savePassword() {
		// 验证必填字段
		if (!this.titleValue.trim()) {
			new Notice(localized('账户名称不能为空', 'Account name is required'));
			return;
		}

		if (!this.usernameValue.trim()) {
			new Notice(localized('用户名不能为空', 'Username is required'));
			return;
		}

		if (!this.passwordValue.trim()) {
			new Notice(localized('密码不能为空', 'Password is required'));
			return;
		}

		try {
			if (this.tagInputValue.trim()) {
				new Notice(localized('请从标签候选项中选择标签', 'Select tags from the available suggestions'));
				return;
			}

			const customFields: Record<string, string> = {};
			for (const field of this.customFields) {
				const name = field.name.trim();
				const value = field.value.trim();
				if (!name && !value) continue;
				if (!name || !value) {
					new Notice(localized('自定义字段的字段名和字段值需要同时填写', 'Enter both a name and a value for each custom field'));
					return;
				}
				if (Object.prototype.hasOwnProperty.call(customFields, name)) {
					new Notice(`自定义字段“${name}”重复`);
					return;
				}
				customFields[name] = value;
			}

			const passwordData: PasswordData = {
				name: this.titleValue.trim(),
				url: this.urlValue.trim(),
				username: this.usernameValue.trim(),
				password: this.passwordValue,
				notes: this.notesValue.trim(),
				tags: [...this.selectedTags],
				customFields,
			};

			// 确定保存路径
			let storagePath: string;
			
			if (this.customPath) {
				// 使用用户选择的路径
				storagePath = this.customPath;
			} else {
				// 如果没有选择路径，使用配置的默认路径
				const storagePaths = this.plugin.settings.storageFilePaths || [];
				if (storagePaths.length === 0) {
					new Notice(localized('请先在插件设置中配置存储路径', 'Configure a storage path in plugin settings first'));
					return;
				}
				const defaultPath = storagePaths.find(
					(pathConfig) => pathConfig.path === this.plugin.settings.defaultStoragePath,
				) ?? storagePaths[0];
				if (defaultPath) {
					storagePath = defaultPath.path;
				} else {
					new Notice(localized('配置的存储路径无效', 'The configured storage path is invalid'));
					return;
				}
			}

			if (this.existingCard) {
				await movePassword(
					this.app,
					this.existingCard,
					storagePath,
					passwordData,
					this.plugin.settings.enableEncryption || this.existingCard.isEncrypted === true,
				);
			} else {
				await appendPassword(
					this.app,
					storagePath,
					passwordData,
					this.plugin.settings.enableEncryption,
				);
			}
			this.plugin.refreshEncryptionKeyTimeout();
			new Notice(t('success.saved'));
			this.close();

			await this.onSaved?.(passwordData);
			await this.plugin.refreshPasswordViews();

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
