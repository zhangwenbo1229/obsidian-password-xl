import { CustomField } from '../../types';
import { t } from '../../utils/i18n';

export class CustomFieldEditor {
	fields: CustomField[] = [];
	element: HTMLElement | null = null;
	onFieldChange: ((fields: CustomField[]) => void) | null = null;
	isReadOnly: boolean = false;

	constructor(fields: Record<string, string> = {}, isReadOnly: boolean = false) {
		this.isReadOnly = isReadOnly;
		this.fields = this.recordToArray(fields);
	}

	private recordToArray(record: Record<string, string>): CustomField[] {
		return Object.entries(record)
			.filter(([name, content]) => name.trim().length > 0)
			.map(([name, content]) => ({ name, content }));
	}

	private arrayToRecord(fields: CustomField[]): Record<string, string> {
		const record: Record<string, string> = {};
		fields.forEach(field => {
			if (field.name.trim().length > 0) {
				record[field.name] = field.content;
			}
		});
		return record;
	}

	render(): HTMLElement {
		this.element = document.createElement('div');
		this.element.className = 'custom-field-editor';
		
		this.renderContent();
		this.setupEventListeners();
		
		return this.element;
	}

	private renderContent() {
		if (!this.element) return;

		this.element.innerHTML = `
			<div class="custom-fields-header">
				<h4 class="custom-fields-title">${t('card.customField')}</h4>
				${!this.isReadOnly ? `
					<button class="add-field-btn" title="${t('card.customField')}">
						<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
							<line x1="12" y1="5" x2="12" y2="19"></line>
							<line x1="5" y1="12" x2="19" y2="12"></line>
						</svg>
						${t('common.add')}
					</button>
				` : ''}
			</div>
			<div class="custom-fields-list">
				${this.renderFields()}
			</div>
			${this.fields.length === 0 ? `
				<div class="custom-fields-empty">
					<p>${t('common.empty')}</p>
				</div>
			` : ''}
		`;
	}

	private renderFields(): string {
		return this.fields.map((field, index) => `
			<div class="custom-field-item" data-index="${index}">
				<div class="custom-field-name-wrapper">
					<input 
						type="text" 
						class="custom-field-name" 
						value="${this.escapeHtml(field.name)}"
						placeholder="${t('card.customField')}"
						${this.isReadOnly ? 'readonly' : ''}
					>
					<span class="field-separator">:</span>
				</div>
				<div class="custom-field-content-wrapper">
					<input 
						type="text" 
						class="custom-field-content" 
						value="${this.escapeHtml(field.content)}"
						placeholder="${t('card.customField')}"
						${this.isReadOnly ? 'readonly' : ''}
					>
				</div>
				${!this.isReadOnly ? `
					<div class="custom-field-actions">
						<button class="remove-field-btn" data-index="${index}" title="${t('common.delete')}">
							<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
								<line x1="18" y1="6" x2="6" y2="18"></line>
								<line x1="6" y1="6" x2="18" y2="18"></line>
							</svg>
						</button>
					</div>
				` : ''}
			</div>
		`).join('');
	}

	private setupEventListeners() {
		if (!this.element || this.isReadOnly) return;

		const addBtn = this.element.querySelector('.add-field-btn');
		addBtn?.addEventListener('click', () => this.addField());

		const fieldItems = this.element.querySelectorAll('.custom-field-item');
		fieldItems.forEach(item => {
			const nameInput = item.querySelector('.custom-field-name') as HTMLInputElement;
			const contentInput = item.querySelector('.custom-field-content') as HTMLInputElement;
			const removeBtn = item.querySelector('.remove-field-btn');

			nameInput?.addEventListener('input', () => this.updateFieldFromInputs());
			contentInput?.addEventListener('input', () => this.updateFieldFromInputs());
			
			removeBtn?.addEventListener('click', (e) => {
				const index = parseInt((e.currentTarget as HTMLElement).dataset.index || '0');
				this.removeField(index);
			});
		});
	}

	private addField() {
		const newField: CustomField = {
			name: '',
			content: ''
		};
		this.fields.push(newField);
		this.updateUI();
		this.notifyChange();
		
		// Focus on the new field's name input
		setTimeout(() => {
			const fieldItems = this.element?.querySelectorAll('.custom-field-item');
			const lastItem = fieldItems?.[fieldItems.length - 1];
			const nameInput = lastItem?.querySelector('.custom-field-name') as HTMLInputElement;
			nameInput?.focus();
		}, 50);
	}

	private removeField(index: number) {
		this.fields = this.fields.filter((_, i) => i !== index);
		this.updateUI();
		this.notifyChange();
	}

	private updateFieldFromInputs() {
		if (!this.element) return;

		const fieldItems = this.element.querySelectorAll('.custom-field-item');
		const updatedFields: CustomField[] = [];

		fieldItems.forEach(item => {
			const nameInput = item.querySelector('.custom-field-name') as HTMLInputElement;
			const contentInput = item.querySelector('.custom-field-content') as HTMLInputElement;
			
			if (nameInput && contentInput) {
				updatedFields.push({
					name: nameInput.value,
					content: contentInput.value
				});
			}
		});

		this.fields = updatedFields;
		this.notifyChange();
	}

	private updateUI() {
		if (!this.element) return;
		this.renderContent();
		this.setupEventListeners();
	}

	private notifyChange() {
		if (this.onFieldChange) {
			const record = this.arrayToRecord(this.fields);
			this.onFieldChange(this.fields);
		}
	}

	getFields(): Record<string, string> {
		return this.arrayToRecord(this.fields);
	}

	setFields(fields: Record<string, string>) {
		this.fields = this.recordToArray(fields);
		this.updateUI();
	}

	setOnChangeCallback(callback: (fields: CustomField[]) => void) {
		this.onFieldChange = callback;
	}

	validate(): { isValid: boolean; errors: string[] } {
		const errors: string[] = [];
		const fieldNames = new Set<string>();

		this.fields.forEach((field, index) => {
			// Check for empty field names
			if (field.name.trim().length === 0 && field.content.trim().length > 0) {
				errors.push(`Field ${index + 1}: Missing field name`);
			}

			// Check for duplicate field names
			if (field.name.trim().length > 0) {
				if (fieldNames.has(field.name)) {
					errors.push(`Field ${index + 1}: Duplicate field name "${field.name}"`);
				} else {
					fieldNames.add(field.name);
				}
			}

			// Check for invalid characters in field names
			const invalidChars = /[\\/:*?"<>|]/;
			if (invalidChars.test(field.name)) {
				errors.push(`Field ${index + 1}: Field name contains invalid characters`);
			}
		});

		return {
			isValid: errors.length === 0,
			errors
		};
	}

	cleanup() {
		this.element?.remove();
		this.element = null;
		this.onFieldChange = null;
	}

	private escapeHtml(text: string): string {
		const div = document.createElement('div');
		div.textContent = text;
		return div.innerHTML;
	}
}