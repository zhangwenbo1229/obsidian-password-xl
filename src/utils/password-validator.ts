/**
 * Password Data Validator
 * Provides validation functions for password data entries
 */

import { PasswordData, ValidationResult } from '../types';

/**
 * Validation error types
 */
export enum ValidationError {
	NAME_REQUIRED = '名称不能为空',
	NAME_TOO_LONG = '名称过长（最多100字符）',
	URL_INVALID = 'URL格式无效',
	USERNAME_REQUIRED = '用户名不能为空',
	PASSWORD_REQUIRED = '密码不能为空',
	PASSWORD_TOO_WEAK = '密码强度不足',
	TAGS_INVALID = '标签格式无效',
	CUSTOM_FIELD_INVALID = '自定义字段格式无效',
	TIMESTAMP_INVALID = '时间戳无效'
}

/**
 * Validate a single password entry
 */
export function validatePasswordData(data: PasswordData): ValidationResult {
	const errors: string[] = [];
	const warnings: string[] = [];
	
	// Validate name
	if (!data.name || data.name.trim() === '') {
		errors.push(ValidationError.NAME_REQUIRED);
	} else if (data.name.length > 100) {
		errors.push(ValidationError.NAME_TOO_LONG);
	}
	
	// Validate URL format
	if (data.url && data.url.trim() !== '') {
		try {
			new URL(data.url);
		} catch {
			errors.push(ValidationError.URL_INVALID);
		}
	}
	
	// Validate username
	if (!data.username || data.username.trim() === '') {
		errors.push(ValidationError.USERNAME_REQUIRED);
	}
	
	// Validate password
	if (!data.password || data.password.trim() === '') {
		errors.push(ValidationError.PASSWORD_REQUIRED);
	} else {
		// Check password strength
		const strength = calculatePasswordStrength(data.password);
		if (strength.score < 2) {
			warnings.push(ValidationError.PASSWORD_TOO_WEAK);
		}
	}
	
	// Validate tags
	if (data.tags && data.tags.length > 0) {
		for (const tag of data.tags) {
			if (tag.includes('#') || tag.includes(' ')) {
				errors.push(ValidationError.TAGS_INVALID);
				break;
			}
		}
	}
	
	// Validate custom fields
	if (data.customFields && Object.keys(data.customFields).length > 0) {
		for (const fieldName in data.customFields) {
			if (!fieldName || fieldName.trim() === '') {
				errors.push(ValidationError.CUSTOM_FIELD_INVALID);
				break;
			}
		}
	}
	
	return {
		isValid: errors.length === 0,
		errors,
		warnings
	};
}

/**
 * Calculate password strength (0-4 scale)
 */
function calculatePasswordStrength(password: string): { score: number; suggestions: string[] } {
	const suggestions: string[] = [];
	let score = 0;
	
	// Length check
	if (password.length >= 8) {
		score += 1;
	} else {
		suggestions.push('密码长度应至少8个字符');
	}
	
	// Character variety checks
	if (/[a-z]/.test(password) && /[A-Z]/.test(password)) {
		score += 1;
	} else {
		suggestions.push('密码应包含大小写字母');
	}
	
	if (/\d/.test(password)) {
		score += 1;
	} else {
		suggestions.push('密码应包含数字');
	}
	
	if (/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
		score += 1;
	} else {
		suggestions.push('密码应包含特殊字符');
	}
	
	return { score, suggestions };
}

/**
 * Validate multiple password entries
 */
export function validatePasswordEntries(entries: PasswordData[]): Map<string, ValidationResult> {
	const results = new Map<string, ValidationResult>();
	
	for (const entry of entries) {
		const result = validatePasswordData(entry);
		results.set(entry.name, result);
	}
	
	return results;
}

/**
 * Check for duplicate names in password entries
 */
export function findDuplicateNames(entries: PasswordData[]): string[] {
	const nameMap = new Map<string, number>();
	const duplicates: string[] = [];
	
	for (const entry of entries) {
		const name = entry.name.trim().toLowerCase();
		const count = nameMap.get(name) || 0;
		nameMap.set(name, count + 1);
		
		if (count === 1) {
			duplicates.push(entry.name);
		}
	}
	
	return duplicates;
}

/**
 * Sanitize and clean password data
 */
export function sanitizePasswordData(data: PasswordData): PasswordData {
	const sanitizedCustomFields: Record<string, string> = {};
	
	// Clean custom fields
	if (data.customFields) {
		for (const fieldName in data.customFields) {
			const cleanedName = fieldName?.trim();
			const cleanedValue = data.customFields[fieldName]?.trim() || '';
			if (cleanedName && cleanedName.length > 0) {
				sanitizedCustomFields[cleanedName] = cleanedValue;
			}
		}
	}
	
	const sanitized: PasswordData = {
		name: data.name?.trim() || '',
		url: data.url?.trim() || '',
		username: data.username?.trim() || '',
		password: data.password || '', // Don't trim passwords
		tags: data.tags?.map(tag => tag.trim()).filter(tag => tag.length > 0) || [],
		notes: data.notes?.trim() || '',
		customFields: sanitizedCustomFields
	};
	
	return sanitized;
}