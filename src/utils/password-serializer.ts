/**
 * Password Serializer Utilities
 * Handles serialization of password data to Markdown format
 */

import { PasswordData } from '../types';
import { withPasswordId } from './password-id';

/**
 * Serialize tags without Markdown hashtags so Obsidian does not index them as vault tags.
 */
export function serializeTags(tags: string[]): string {
	if (!tags || tags.length === 0) {
		return '';
	}
	
	return tags
		.map(tag => tag.trim())
		.filter(tag => tag.length > 0)
		.join(', ');
}

/**
 * Serialize a single password entry to markdown format
 */
export function serializePassword(data: PasswordData): string {
	const entry = withPasswordId(data);
	const lines: string[] = [];
	const heading = entry.name.replace(/[\r\n]+/g, ' ').replace(/^#+\s*/, '').trim() || '未命名账密';
	lines.push(`## ${heading}`);
	lines.push(`<!-- password-xl-entry: ${JSON.stringify({ version: 2, id: entry.id })} -->`);
	lines.push(`名称: ${JSON.stringify(entry.name)}`);
	lines.push(`地址: ${JSON.stringify(entry.url)}`);
	lines.push(`用户名: ${JSON.stringify(entry.username)}`);
	lines.push(`密码: ${JSON.stringify(entry.password)}`);
	lines.push(`标签: ${JSON.stringify(entry.tags)}`);
	lines.push(`备注: ${JSON.stringify(entry.notes)}`);
	lines.push(`自定义字段: ${JSON.stringify(entry.customFields)}`);
	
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
		id: data.id,
		name: data.name,
		url: data.url,
		username: data.username,
		password: data.password,
		tags: [...data.tags],
		notes: data.notes,
		customFields: { ...data.customFields }
	};
}
