import { App, Modal } from 'obsidian';
import { PasswordCard } from '../../types';
import { localized, t } from '../../utils/i18n';

export class MovePasswordModal extends Modal {
	constructor(
		app: App,
		private readonly card: PasswordCard,
		private readonly sourceName: string,
		private readonly targetName: string,
		private readonly onConfirm: () => Promise<boolean>,
	) {
		super(app);
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.addClass('password-delete-modal');
		contentEl.createEl('h2', { text: localized('移动账密', 'Move credential') });
		contentEl.createEl('p', {
			text: localized(
				`确定将“${this.card.title}”从“${this.sourceName}”移动到“${this.targetName}”吗？`,
				`Move “${this.card.title}” from “${this.sourceName}” to “${this.targetName}”?`,
			),
			cls: 'setting-item-description',
		});
		contentEl.createEl('p', {
			text: localized('确认后会同时修改原密码文件和目标密码文件。', 'The source and target password files will both be updated.'),
			cls: 'setting-item-description',
		});

		const actions = contentEl.createDiv('modal-button-container');
		const confirmButton = actions.createEl('button', { text: localized('确认移动', 'Move'), cls: 'mod-cta' });
		confirmButton.addEventListener('click', () => void this.confirmMove(confirmButton));
		const cancelButton = actions.createEl('button', { text: t('common.cancel') });
		cancelButton.addEventListener('click', () => this.close());
	}

	private async confirmMove(confirmButton: HTMLButtonElement): Promise<void> {
			confirmButton.disabled = true;
			if (await this.onConfirm()) {
				this.close();
			} else {
				confirmButton.disabled = false;
			}
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
