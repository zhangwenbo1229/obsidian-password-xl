/**
 * Password Parser Utilities
 * Handles parsing of password data from Markdown format
 */

import { PasswordData } from '../types';

/**
 * Parser error class for password parsing issues
 */
export class PasswordParserError extends Error {
	constructor(
		message: string,
		public readonly line?: number,
		public readonly column?: number
	) {
		super(message);
		this.name = 'PasswordParserError';
	}
}

/**
 * Parse tags from a tag string (e.g., "#工作 #重要" -> ["工作", "重要"])
 */
export function parseTags(tagString: string): string[] {
	if (!tagString || tagString.trim() === '') {
		return [];
	}
	
	return tagString
		.split('#')
		.map(tag => tag.trim())
		.filter(tag => tag.length > 0);
}

/**
 * Parse a custom field line from markdown format
 * Expected format: "FieldName: FieldContent"
 */
function parseCustomFieldLine(line: string): { name: string; content: string } | null {
	const colonIndex = line.indexOf(':');
	if (colonIndex === -1) {
		return null;
	}
	
	const name = line.substring(0, colonIndex).trim();
	const content = line.substring(colonIndex + 1).trim();
	
	// Skip standard fields that are handled separately
	const standardFields = ['地址', '用户名', '密码', '标签', '备注'];
	if (standardFields.includes(name)) {
		return null;
	}
	
	if (name.length === 0) {
		return null;
	}
	
	return { name, content };
}

/**
 * Parse a single password entry from markdown content (internal function)
 */
function parsePasswordEntryInternal(lines: string[], startIndex: number): { entry: PasswordData; nextIndex: number } {
	const entry: PasswordData = {
		name: '',
		url: '',
		username: '',
		password: '',
		tags: [],
		notes: '',
		customFields: {}
	};
	
	// Extract name from header (## Name)
	const currentLine = lines[startIndex];
	if (!currentLine) {
		throw new PasswordParserError(`无效的账密条目格式：缺少标题行`, startIndex);
	}
	
	const headerMatch = currentLine.match(/^##\s+(.+)$/);
	if (!headerMatch || !headerMatch[1]) {
		throw new PasswordParserError(`无效的标题格式：${currentLine}`, startIndex);
	}
	
	entry.name = headerMatch[1].trim();
	
	let i = startIndex + 1;
	let notesLines: string[] = [];
	let inCustomSection = false;
	
	// Parse fields until next entry or end of file
	while (i < lines.length) {
		const currentLine = lines[i];
		if (!currentLine) {
			i++;
			continue;
		}
		
		const trimmedLine = currentLine.trim();
		
		// Check if we've reached the next entry
		if (trimmedLine.startsWith('## ')) {
			break;
		}
		
		// Empty line handling
		if (trimmedLine.length === 0) {
			i++;
			continue;
		}
		
		// Skip comments
		if (trimmedLine.startsWith('<!--') || trimmedLine.startsWith('//')) {
			i++;
			continue;
		}
		
		const colonIndex = trimmedLine.indexOf(':');
		if (colonIndex === -1) {
			// No colon found, treat as notes content
			notesLines.push(currentLine.trimRight());
			i++;
			continue;
		}
		
		const fieldName = trimmedLine.substring(0, colonIndex).trim();
		const fieldValue = trimmedLine.substring(colonIndex + 1).trim();
		
		// Handle standard fields
		switch (fieldName) {
			case '地址':
				entry.url = fieldValue;
				break;
			case '用户名':
				entry.username = fieldValue;
				break;
			case '密码':
				entry.password = fieldValue;
				break;
			case '标签':
				entry.tags = parseTags(fieldValue || '');
				break;
			case '备注':
				entry.notes = fieldValue;
				break;
			default:
				// Handle as custom field
				const customField = parseCustomFieldLine(trimmedLine);
				if (customField && customField.name.length > 0) {
					entry.customFields[customField.name] = customField.content;
				}
				break;
		}
		
		i++;
	}
	
	// Combine any remaining notes lines
	if (notesLines.length > 0 && entry.notes.length === 0) {
		entry.notes = notesLines.join('\n').trim();
	}
	
	return { entry, nextIndex: i };
}

/**
 * Parse password file content and return array of password entries
 * @throws {PasswordParserError} When parsing fails
 */
export function parsePasswordFile(content: string): PasswordData[] {
	const passwords: PasswordData[] = [];
	
	if (!content || content.trim() === '') {
		return passwords;
	}
	
	const lines = content.split('\n');
	let i = 0;
	
	while (i < lines.length) {
		const currentLine = lines[i];
		if (!currentLine) {
			i++;
			continue;
		}
		
		const line = currentLine.trim();
		
		// Skip empty lines and comments
		if (line.length === 0 || line.startsWith('<!--') || line.startsWith('//')) {
			i++;
			continue;
		}
		
		// Look for password entry headers (## Name)
		if (line.startsWith('## ')) {
			try {
				const { entry, nextIndex } = parsePasswordEntryInternal(lines, i);
				passwords.push(entry);
				i = nextIndex;
			} catch (error) {
				if (error instanceof PasswordParserError) {
					throw error;
				}
				throw new PasswordParserError(`解析账密条目时发生错误: ${error instanceof Error ? error.message : String(error)}`, i);
			}
		} else {
			i++;
		}
	}
	
	return passwords;
}

/**
 * Parse a single password entry from string content
 * @throws {PasswordParserError} When parsing fails
 */
export function parsePasswordEntry(content: string): PasswordData {
	const passwords = parsePasswordFile(content);
	
	if (passwords.length === 0) {
		throw new PasswordParserError('未找到有效的账密条目');
	}
	
	if (passwords.length > 1) {
		throw new PasswordParserError('发现多个账密条目，请确保只有一个条目');
	}
	
	const result = passwords[0];
	if (!result) {
		throw new PasswordParserError('解析账密条目失败');
	}
	
	return result;
}
