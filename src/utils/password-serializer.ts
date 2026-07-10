/**
 * Password Serializer Utilities
 * Handles serialization of password data to Markdown format
 */

import { PasswordData } from '../types';

/**
 * Serialize tags array to a tag string (e.g., ["工作", "重要"] -> "#工作 #重要")
 */
export function serializeTags(tags: string[]): string {
	if (!tags || tags.length === 0) {
		return '';
	}
	
	return tags
		.map(tag => tag.trim())
		.filter(tag => tag.length > 0)
		.map(tag => `#${tag}`)
		.join(' ');
}

/**
 * Escape special characters in markdown content
 */
function escapeMarkdown(text: string): string {
	if (!text) return '';
	
	// Escape special markdown characters that could break formatting
	return text
		.replace(/\\/g, '\\\\')  // Backslash
		.replace(/\*/g, '\\*')    // Asterisk
		.replace(/_/g, '\\_')     // Underscore
		.replace(/\[/g, '\\[')   // Opening bracket
		.replace(/\]/g, '\\]')   // Closing bracket
		.replace(/\(/g, '\\(')   // Opening paren
		.replace(/\)/g, '\\)');  // Closing paren
}

/**
 * Serialize a single password entry to markdown format
 */
export function serializePassword(data: PasswordData): string {
	const lines: string[] = [];
	
	// Header with name
	lines.push(`## ${data.name}`);
	lines.push('');
	
	// Standard fields
	if (data.url && data.url.trim() !== '') {
		lines.push(`地址: ${data.url}`);
	}
	
	if (data.username && data.username.trim() !== '') {
		lines.push(`用户名: ${data.username}`);
	}
	
	if (data.password && data.password.trim() !== '') {
		lines.push(`密码: ${data.password}`);
	}
	
	if (data.tags && data.tags.length > 0) {
		const tagString = serializeTags(data.tags);
		if (tagString) {
			lines.push(`标签: ${tagString}`);
		}
	}
	
	if (data.notes && data.notes.trim() !== '') {
		// Handle multi-line notes
		const notesLines = data.notes.trim().split('\n');
		if (notesLines.length === 1) {
			const firstLine = notesLines[0];
			if (firstLine) {
				lines.push(`备注: ${firstLine}`);
			}
		} else {
			// For multi-line notes, use the first line as the main notes field
			const firstLine = notesLines[0];
			if (firstLine) {
				lines.push(`备注: ${firstLine}`);
			}
			// Add remaining lines as separate content lines (not field format)
			for (let i = 1; i < notesLines.length; i++) {
				const line = notesLines[i];
				if (line && line.trim()) {
					lines.push(line);
				}
			}
		}
	}
	
	// Custom fields (sorted alphabetically for consistency)
	if (data.customFields && Object.keys(data.customFields).length > 0) {
		const sortedFieldNames = Object.keys(data.customFields).sort();
		
		for (const fieldName of sortedFieldNames) {
			const fieldValue = data.customFields[fieldName];
			if (fieldValue && fieldValue.trim() !== '') {
				lines.push(`${fieldName}: ${fieldValue}`);
			}
		}
	}
	
	return lines.join('\n');
}

/**
 * Serialize multiple password entries to markdown format
 */
export function serializePasswordFile(passwords: PasswordData[]): string {
	if (!passwords || passwords.length === 0) {
		return '';
	}
	
	const sections: string[] = [];
	
	for (const password of passwords) {
		sections.push(serializePassword(password));
		sections.push(''); // Empty line between entries
	}
	
	return sections.join('\n').trim() + '\n';
}

/**
 * Create a template for a new password entry
 */
export function createPasswordTemplate(name: string = '新账密'): PasswordData {
	return {
		name,
		url: '',
		username: '',
		password: '',
		tags: [],
		notes: '',
		customFields: {}
	};
}

/**
 * Clone password data (deep copy)
 */
export function clonePasswordData(data: PasswordData): PasswordData {
	return {
		name: data.name,
		url: data.url,
		username: data.username,
		password: data.password,
		tags: [...data.tags],
		notes: data.notes,
		customFields: { ...data.customFields }
	};
}
