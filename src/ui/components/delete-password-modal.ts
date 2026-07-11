import { App, Modal } from 'obsidian';
import { PasswordCard } from '../../types';
import { localized, t } from '../../utils/i18n';

export class DeletePasswordModal extends Modal {
	constructor(
		app: App,
		private readonly card: PasswordCard,
		private readonly onConfirm: () => Promise<boolean>,
	) {
		super(app);
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.addClass('password-delete-modal');
		contentEl.createEl('h2', { text: localized('删除账密', 'Delete credential') });
		contentEl.createEl('p', {
			text: localized(
				`确定要删除账密卡片“${this.card.title}”吗？此操作无法撤销。`,
				`Delete “${this.card.title}”? This action cannot be undone.`,
			),
			cls: 'setting-item-description',
		});

		const actions = contentEl.createDiv('modal-button-container');
		const deleteButton = actions.createEl('button', {
			text: t('common.delete'),
			cls: 'mod-warning',
		});
		deleteButton.addEventListener('click', () => void this.confirmDelete(deleteButton));

		const cancelButton = actions.createEl('button', { text: t('common.cancel') });
		cancelButton.addEventListener('click', () => this.close());
	}

	private async confirmDelete(deleteButton: HTMLButtonElement): Promise<void> {
			deleteButton.disabled = true;
			if (await this.onConfirm()) {
				this.close();
			} else {
				deleteButton.disabled = false;
			}
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
