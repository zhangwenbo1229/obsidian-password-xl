/**
 * Password Parser Utilities
 * Handles parsing of password data from Markdown format
 */

import { PasswordData } from '../types';
import { createPasswordId } from './password-id';

const LEGACY_ID_PATTERN = /^<!--\s*password-xl-entry-id:\s*([0-9a-f-]+)\s*-->$/i;
const V2_MARKER_PATTERN = /^<!--\s*password-xl-entry:\s*(\{.*\})\s*-->$/;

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
 * Parse current comma-separated tags and legacy hashtag-formatted tags.
 */
export function parseTags(tagString: string): string[] {
	if (!tagString || tagString.trim() === '') {
		return [];
	}
	
	const separator = tagString.includes('#') ? /#/ : /[,，]/;
	return tagString
		.split(separator)
		.map(tag => tag.trim())
		.filter(tag => tag.length > 0);
}

/**
 * Parse a custom field line from markdown format
 * Expected format: "FieldName: FieldContent"
 */
function parseCustomFieldLine(line: string): { name: string; content: string } | null {
	const asciiColonIndex = line.indexOf(':');
	const fullWidthColonIndex = line.indexOf('：');
	const colonIndex = [asciiColonIndex, fullWidthColonIndex]
		.filter((index) => index >= 0)
		.sort((a, b) => a - b)[0] ?? -1;
	if (colonIndex === -1) {
		return null;
	}
	
	const name = line.substring(0, colonIndex).trim();
	const content = line.substring(colonIndex + 1).trim();
	
	// Skip standard fields that are handled separately
	const standardFields = [
		'地址', '网址', 'URL', 'url',
		'用户名', 'username',
		'密码', 'password',
		'标签', 'Tags', 'tags',
		'备注', 'Notes', 'notes',
	];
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
	for (let markerIndex = i; markerIndex < lines.length; markerIndex++) {
		const markerLine = lines[markerIndex]?.trim() ?? '';
		if (!markerLine) continue;
		const v2Marker = markerLine.match(V2_MARKER_PATTERN);
		if (v2Marker?.[1]) {
			return parseV2PasswordEntry(lines, startIndex, markerIndex, v2Marker[1]);
		}
		const legacyId = markerLine.match(LEGACY_ID_PATTERN);
		if (legacyId?.[1]) entry.id = legacyId[1];
		break;
	}
	let notesLines: string[] = [];
	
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
		
		const contentLine = currentLine.trimStart().replace(/\r$/, '');
		const asciiColonIndex = contentLine.indexOf(':');
		const fullWidthColonIndex = contentLine.indexOf('：');
		const colonIndex = [asciiColonIndex, fullWidthColonIndex]
			.filter((index) => index >= 0)
			.sort((a, b) => a - b)[0] ?? -1;
		if (colonIndex === -1) {
			// No colon found, treat as notes content
			notesLines.push(currentLine.trimEnd());
			i++;
			continue;
		}
		
		const fieldName = contentLine.substring(0, colonIndex).trim();
		const rawFieldValue = contentLine.substring(colonIndex + 1);
		const fieldValue = fieldName === '密码' || fieldName === 'password'
			? rawFieldValue.replace(/^[ \t]/, '')
			: rawFieldValue.trim();
		
		// Handle standard fields
		switch (fieldName) {
			case '地址':
			case '网址':
			case 'URL':
			case 'url':
				entry.url = fieldValue;
				break;
			case '用户名':
			case 'username':
				entry.username = fieldValue;
				break;
			case '密码':
			case 'password':
				entry.password = fieldValue;
				break;
			case '标签':
			case 'Tags':
			case 'tags':
				entry.tags = parseTags(fieldValue || '');
				break;
			case '备注':
			case 'Notes':
			case 'notes':
				entry.notes = fieldValue;
				break;
			default: {
				// Handle as custom field
				const customField = parseCustomFieldLine(contentLine);
				if (customField && customField.name.length > 0) {
					entry.customFields[customField.name] = customField.content;
				}
				break;
			}
		}
		
		i++;
	}
	
	// Combine any remaining notes lines
	if (notesLines.length > 0) {
		entry.notes = [entry.notes, notesLines.join('\n')]
			.filter((value) => value.length > 0)
			.join('\n')
			.trim();
	}
	
	return { entry, nextIndex: i };
}

function parseV2PasswordEntry(
	lines: string[],
	startIndex: number,
	markerIndex: number,
	markerJson: string,
): { entry: PasswordData; nextIndex: number } {
	let marker: { version?: number; id?: string };
	try {
		marker = JSON.parse(markerJson) as { version?: number; id?: string };
	} catch {
		throw new PasswordParserError('Password XL 条目标记格式无效', markerIndex);
	}
	if (marker.version !== 2 || !marker.id) {
		throw new PasswordParserError('不支持的 Password XL 条目版本', markerIndex);
	}
	const entry: PasswordData = {
		id: marker.id,
		name: '',
		url: '',
		username: '',
		password: '',
		tags: [],
		notes: '',
		customFields: {},
	};
	let index = markerIndex + 1;
	while (index < lines.length) {
		const rawLine = lines[index] ?? '';
		if (rawLine.trim().startsWith('## ')) break;
		if (!rawLine.trim()) {
			index++;
			continue;
		}
		const colonIndex = rawLine.indexOf(':');
		if (colonIndex < 0) {
			index++;
			continue;
		}
		const fieldName = rawLine.slice(0, colonIndex).trim();
		const encodedValue = rawLine.slice(colonIndex + 1).trim();
		try {
			const value: unknown = JSON.parse(encodedValue);
			switch (fieldName) {
				case '名称': entry.name = typeof value === 'string' ? value : ''; break;
				case '地址': entry.url = typeof value === 'string' ? value : ''; break;
				case '用户名': entry.username = typeof value === 'string' ? value : ''; break;
				case '密码': entry.password = typeof value === 'string' ? value : ''; break;
				case '标签': entry.tags = Array.isArray(value) ? value.filter((tag): tag is string => typeof tag === 'string') : []; break;
				case '备注': entry.notes = typeof value === 'string' ? value : ''; break;
				case '自定义字段':
					entry.customFields = typeof value === 'object' && value !== null && !Array.isArray(value)
						? Object.fromEntries(Object.entries(value).map(([name, content]) => [name, String(content ?? '')]))
						: {};
					break;
			}
		} catch {
			throw new PasswordParserError(`Password XL v2 字段“${fieldName}”格式无效`, index);
		}
		index++;
	}
	if (!entry.name) {
		const header = lines[startIndex]?.match(/^##\s+(.+)$/)?.[1];
		entry.name = header?.trim() || '未命名账密';
	}
	return { entry, nextIndex: index };
}

export function ensurePasswordEntryIds(content: string): { content: string; changed: boolean } {
	const lines = content.split('\n');
	let changed = false;
	for (let index = 0; index < lines.length; index++) {
		if (!lines[index]?.trim().startsWith('## ')) continue;
		let nextContentIndex = index + 1;
		while (nextContentIndex < lines.length && !lines[nextContentIndex]?.trim()) nextContentIndex++;
		const nextLine = lines[nextContentIndex]?.trim() ?? '';
		if (LEGACY_ID_PATTERN.test(nextLine) || V2_MARKER_PATTERN.test(nextLine)) continue;
		lines.splice(index + 1, 0, `<!-- password-xl-entry-id: ${createPasswordId()} -->`);
		changed = true;
		index++;
	}
	return { content: lines.join('\n'), changed };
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
