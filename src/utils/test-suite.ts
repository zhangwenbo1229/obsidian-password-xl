/**
 * Password Parser Test Suite
 * Tests the parsing and serialization functionality
 */

import { parsePasswordFile, parseTags } from './password-parser';
import { serializePassword, serializePasswordFile, serializeTags } from './password-serializer';
import { validatePasswordData, sanitizePasswordData, findDuplicateNames } from './password-validator';
import { samplePasswords, sampleMarkdownContent } from './sample-data';
import { PasswordData } from '../types';

/**
 * Test the parsing of sample markdown content
 */
export function testParser(): boolean {
	console.log('=== Testing Password Parser ===');
	
	// Test parsing sample markdown
	const parsedPasswords = parsePasswordFile(sampleMarkdownContent);
	console.log(`Parsed ${parsedPasswords.length} password entries from sample markdown`);
	
	if (parsedPasswords.length !== samplePasswords.length) {
		console.error(`Expected ${samplePasswords.length} entries, got ${parsedPasswords.length}`);
		return false;
	}
	
	// Test serialization
	const serializedContent = serializePasswordFile(parsedPasswords);
	console.log(`Serialized content length: ${serializedContent.length} characters`);
	
	// Test round-trip parsing
	const reparsedPasswords = parsePasswordFile(serializedContent);
	console.log(`Round-trip parsing: ${reparsedPasswords.length} entries`);
	
	return parsedPasswords.length === reparsedPasswords.length;
}

/**
 * Test tag parsing and serialization
 */
export function testTagParsing(): boolean {
	console.log('=== Testing Tag Parsing ===');
	
	const testCases = [
		{ input: '#工作 #重要 #开发', expected: ['工作', '重要', '开发'] },
		{ input: '#single', expected: ['single'] },
		{ input: '', expected: [] },
		{ input: '  ', expected: [] },
		{ input: '#A #B #C', expected: ['A', 'B', 'C'] }
	];
	
	let allPassed = true;
	
	for (const testCase of testCases) {
		const result = parseTags(testCase.input);
		const passed = JSON.stringify(result) === JSON.stringify(testCase.expected);
		
		if (passed) {
			console.log(`✓ Parse tags: "${testCase.input}" -> ${JSON.stringify(result)}`);
		} else {
			console.error(`✗ Parse tags failed: "${testCase.input}" expected ${JSON.stringify(testCase.expected)} got ${JSON.stringify(result)}`);
			allPassed = false;
		}
		
		// Test serialization
		const serialized = serializeTags(testCase.expected);
		const reparsed = parseTags(serialized);
		const roundTripPassed = JSON.stringify(reparsed) === JSON.stringify(testCase.expected);
		
		if (roundTripPassed) {
			console.log(`✓ Serialize tags: ${JSON.stringify(testCase.expected)} -> "${serialized}"`);
		} else {
			console.error(`✗ Serialize tags round-trip failed`);
			allPassed = false;
		}
	}
	
	return allPassed;
}

/**
 * Test validation functionality
 */
export function testValidation(): boolean {
	console.log('=== Testing Password Validation ===');
	
	// Test valid data
	const validData: PasswordData = {
		name: 'Test Entry',
		url: 'https://example.com',
		username: 'testuser',
		password: 'SecurePass123!',
		tags: ['test', 'demo'],
		notes: 'Test notes',
		customFields: {}
	};
	
	const validationResult = validatePasswordData(validData);
	if (validationResult.isValid) {
		console.log('✓ Valid password data passes validation');
	} else {
		console.error('✗ Valid password data failed validation:', validationResult.errors);
		return false;
	}
	
	// Test invalid data
	const invalidData: PasswordData = {
		name: 'Test Entry 2',
		url: '',
		username: '', // Empty username
		password: '123', // Weak password
		tags: [],
		notes: '',
		customFields: {}
	};
	
	const invalidResult = validatePasswordData(invalidData);
	if (!invalidResult.isValid && invalidResult.errors.length > 0) {
		console.log('✓ Invalid password data correctly detected:', invalidResult.errors);
	} else {
		console.error('✗ Invalid password data not detected');
		return false;
	}
	
	// Test duplicate detection
	const duplicateResult = findDuplicateNames([
		validData,
		{ ...validData, name: 'Duplicate Test' },
		{ ...validData, name: 'duplicate test' }, // Case-insensitive duplicate
	]);
	
	if (duplicateResult.length === 2) {
		console.log('✓ Duplicate names correctly detected:', duplicateResult);
	} else {
		console.error('✗ Duplicate detection failed, expected 2 duplicates got', duplicateResult.length);
		return false;
	}
	
	return true;
}

/**
 * Test data sanitization
 */
export function testSanitization(): boolean {
	console.log('=== Testing Data Sanitization ===');
	
	const messyData: PasswordData = {
		name: '  Test Entry  ',
		url: 'https://example.com',
		username: 'testuser',
		password: 'password  ', // Password should not be trimmed
		tags: ['valid', ''], // Contains empty tag
		notes: '  Some notes  ',
		customFields: {
			'  Field  ': '  Value  ',
			'': 'Invalid'
		}
	};
	
	const sanitized = sanitizePasswordData(messyData);
	
	const checks = [
		sanitized.name === 'Test Entry',
		sanitized.url === 'https://example.com',
		sanitized.username === 'testuser',
		sanitized.password === 'password  ', // Password should not be trimmed
		sanitized.tags.length === 1, // Empty tag should be removed
		Object.keys(sanitized.customFields).length === 1, // Invalid field should be removed
		sanitized.customFields['Field'] === 'Value'
	];
	
	const allPassed = checks.every(check => check);
	
	if (allPassed) {
		console.log('✓ Data sanitization working correctly');
	} else {
		console.error('✗ Data sanitization failed:', checks);
		return false;
	}
	
	return true;
}

/**
 * Run all tests
 */
export function runAllTests(): boolean {
	console.log('🧪 Running Password Parser Test Suite...\n');
	
	const results = [
		testParser(),
		testTagParsing(),
		testValidation(),
		testSanitization()
	];
	
	const allPassed = results.every(result => result);
	
	console.log('\n=== Test Results ===');
	if (allPassed) {
		console.log('✅ All tests passed!');
	} else {
		console.log('❌ Some tests failed');
	}
	
	return allPassed;
}

// Auto-run tests if this file is executed directly
if (typeof window !== 'undefined') {
	// Running in browser/Obsidian environment
	(window as any).runPasswordParserTests = runAllTests;
	console.log('Password parser test suite loaded. Run runPasswordParserTests() to test.');
}