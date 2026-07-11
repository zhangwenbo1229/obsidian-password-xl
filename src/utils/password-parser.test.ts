/**
 * Unit Tests for Password Parser and Serializer
 * This file contains test examples for the password data model and parsing functionality
 */

import { 
	parsePasswordFile, 
	parsePasswordEntry, 
	parseTags, 
	PasswordParserError 
} from './password-parser';
import { 
	serializePassword, 
	serializePasswordFile, 
	serializeTags,
	createPasswordTemplate,
	clonePasswordData
} from './password-serializer';
import { validatePasswordData } from './password-validator';
import { PasswordData } from '../types';

/**
 * Test helper to run tests and report results
 */
function runTests(testName: string, tests: Array<() => void>): void {
	console.log(`\n${'='.repeat(50)}`);
	console.log(`Running ${testName}`);
	console.log('='.repeat(50));
	
	let passed = 0;
	let failed = 0;
	
	for (const test of tests) {
		try {
			test();
			passed++;
			console.log(`✓ Test passed`);
		} catch (error) {
			failed++;
			console.error(`✗ Test failed: ${error instanceof Error ? error.message : String(error)}`);
		}
	}
	
	console.log(`\nResults: ${passed} passed, ${failed} failed`);
}

// ============================================================================
// Tag Parsing Tests
// ============================================================================

function testTagParsing() {
	runTests('Tag Parsing Tests', [
		// Test empty tags
		() => {
			const result = parseTags('');
			if (result.length !== 0) throw new Error('Empty tags should return empty array');
		},
		
		// Test single tag
		() => {
			const result = parseTags('#工作');
			if (result.length !== 1) throw new Error('Should have 1 tag');
			if (result[0] !== '工作') throw new Error('Tag should be "工作"');
		},
		
		// Test multiple tags
		() => {
			const result = parseTags('#工作 #重要 #个人');
			if (result.length !== 3) throw new Error('Should have 3 tags');
			if (!result.includes('工作') || !result.includes('重要') || !result.includes('个人')) {
				throw new Error('Should contain all tags');
			}
		},
		
		// Test tags with spaces
		() => {
			const result = parseTags('#工作 # 重要');
			if (result.length !== 2) throw new Error('Should handle spaces');
		},

		// Test current comma-separated format
		() => {
			const result = parseTags('工作, 重要');
			if (result.length !== 2 || result[0] !== '工作' || result[1] !== '重要') {
				throw new Error('Should parse non-hashtag tags');
			}
		}
	]);
}

// ============================================================================
// Tag Serialization Tests
// ============================================================================

function testTagSerialization() {
	runTests('Tag Serialization Tests', [
		// Test empty tags
		() => {
			const result = serializeTags([]);
			if (result !== '') throw new Error('Empty tags should return empty string');
		},
		
		// Test single tag
		() => {
			const result = serializeTags(['工作']);
			if (result !== '工作') throw new Error('Should serialize without a hashtag');
		},
		
		// Test multiple tags
		() => {
			const result = serializeTags(['工作', '重要']);
			if (result !== '工作, 重要') throw new Error('Should serialize as comma-separated text');
		}
	]);
}

// ============================================================================
// Password Parsing Tests
// ============================================================================

function testPasswordParsing() {
	runTests('Password Parsing Tests', [
		// Test basic password entry
		() => {
			const content = `## Google账号
地址: https://google.com
用户名: user@gmail.com
密码: mypassword123
标签: #工作 #重要
备注: 主要工作账号`;
			
			const result = parsePasswordEntry(content);
			
			if (result.name !== 'Google账号') throw new Error('Name should be "Google账号"');
			if (result.url !== 'https://google.com') throw new Error('URL mismatch');
			if (result.username !== 'user@gmail.com') throw new Error('Username mismatch');
			if (result.password !== 'mypassword123') throw new Error('Password mismatch');
			if (result.tags.length !== 2) throw new Error('Should have 2 tags');
			if (result.notes !== '主要工作账号') throw new Error('Notes mismatch');
		},
		
		// Test entry with custom fields
		() => {
			const content = `## 银行卡
用户名: zhangsan
密码: bankpass123
安全问题: 母亲的姓氏
备用邮箱: backup@email.com`;
			
			const result = parsePasswordEntry(content);
			
			if (result.name !== '银行卡') throw new Error('Name mismatch');
			if (result.customFields['安全问题'] !== '母亲的姓氏') {
				throw new Error('Custom field not parsed correctly');
			}
			if (result.customFields['备用邮箱'] !== 'backup@email.com') {
				throw new Error('Second custom field not parsed correctly');
			}
		},
		
		// Test multiple entries
		() => {
			const content = `## 账号1
用户名: user1
密码: pass1

## 账号2
用户名: user2
密码: pass2`;
			
			const results = parsePasswordFile(content);
			
			if (results.length !== 2) throw new Error('Should parse 2 entries');
			if (results[0]?.name !== '账号1') throw new Error('First entry name mismatch');
			if (results[1]?.name !== '账号2') throw new Error('Second entry name mismatch');
		},
		
		// Test empty content
		() => {
			const result = parsePasswordFile('');
			if (result.length !== 0) throw new Error('Empty content should return empty array');
		},

		// Test full-width separators and English field aliases
		() => {
			const content = `## Mixed format
URL：https://example.com/account
username：user@example.com
password： part:two${' '}
Tags：#work #important
Notes：first line
second line`;

			const result = parsePasswordEntry(content);
			if (result.url !== 'https://example.com/account') throw new Error('Full-width URL separator mismatch');
			if (result.password !== 'part:two ') throw new Error('Password containing colon or trailing space was truncated');
			if (result.notes !== 'first line\nsecond line') throw new Error('Multi-line notes mismatch');
		}
	]);
}

// ============================================================================
// Password Serialization Tests
// ============================================================================

function testPasswordSerialization() {
	runTests('Password Serialization Tests', [
		// Test basic serialization
		() => {
			const data: PasswordData = {
				name: 'Google账号',
				url: 'https://google.com',
				username: 'user@gmail.com',
				password: 'mypassword123',
				tags: ['工作', '重要'],
				notes: '主要工作账号',
				customFields: {}
			};
			
			const result = serializePassword(data);
			
			if (!result.includes('## Google账号')) throw new Error('Should include header');
			if (!result.includes('地址: "https://google.com"')) throw new Error('Should include URL');
			if (!result.includes('用户名: "user@gmail.com"')) throw new Error('Should include username');
			if (!result.includes('密码: "mypassword123"')) throw new Error('Should include password');
			if (!result.includes('标签: ["工作","重要"]')) throw new Error('Should include tags');
		},
		
		// Test serialization with custom fields
		() => {
			const data: PasswordData = {
				name: '银行卡',
				url: '',
				username: 'zhangsan',
				password: 'bankpass123',
				tags: [],
				notes: '',
				customFields: {
					'安全问题': '母亲的姓氏',
					'备用邮箱': 'backup@email.com'
				}
			};
			
			const result = serializePassword(data);
			
			if (!result.includes('自定义字段: {"安全问题":"母亲的姓氏","备用邮箱":"backup@email.com"}')) {
				throw new Error('Should include custom fields');
			}
		},
		
		// Test multiple entries serialization
		() => {
			const data1: PasswordData = {
				name: '账号1',
				url: 'https://example1.com',
				username: 'user1',
				password: 'pass1',
				tags: [],
				notes: '',
				customFields: {}
			};
			
			const data2: PasswordData = {
				name: '账号2',
				url: 'https://example2.com',
				username: 'user2',
				password: 'pass2',
				tags: [],
				notes: '',
				customFields: {}
			};
			
			const result = serializePasswordFile([data1, data2]);
			
			if (!result.includes('## 账号1')) throw new Error('Should include first entry');
			if (!result.includes('## 账号2')) throw new Error('Should include second entry');
		}
	]);
}

// ============================================================================
// Validation Tests
// ============================================================================

function testValidation() {
	runTests('Validation Tests', [
		// Test valid data
		() => {
			const data: PasswordData = {
				name: 'Valid',
				url: 'https://example.com',
				username: 'user',
				password: 'pass',
				tags: [],
				notes: '',
				customFields: {}
			};
			
			const result = validatePasswordData(data);
			if (!result.isValid) {
				throw new Error('Valid data should pass validation');
			}
		},
		
		// Test missing name
		() => {
			const data: PasswordData = {
				name: '',
				url: 'https://example.com',
				username: 'user',
				password: 'pass',
				tags: [],
				notes: '',
				customFields: {}
			};
			
			const result = validatePasswordData(data);
			if (result.isValid) {
				throw new Error('Should fail validation for missing name');
			}
			if (!result.errors.some(e => e.includes('名称'))) {
				throw new Error('Error should mention name field');
			}
		},
		
		// Test missing username
		() => {
			const data: PasswordData = {
				name: 'Test',
				url: 'https://example.com',
				username: '',
				password: 'pass',
				tags: [],
				notes: '',
				customFields: {}
			};
			
			const result = validatePasswordData(data);
			if (result.isValid) {
				throw new Error('Should fail validation for missing username');
			}
		},
		
		// Test missing password
		() => {
			const data: PasswordData = {
				name: 'Test',
				url: 'https://example.com',
				username: 'user',
				password: '',
				tags: [],
				notes: '',
				customFields: {}
			};
			
			const result = validatePasswordData(data);
			if (result.isValid) {
				throw new Error('Should fail validation for missing password');
			}
		},
		
		// Test invalid URL
		() => {
			const data: PasswordData = {
				name: 'Test',
				url: 'not-a-valid-url',
				username: 'user',
				password: 'pass',
				tags: [],
				notes: '',
				customFields: {}
			};
			
			const result = validatePasswordData(data);
			if (result.isValid) {
				throw new Error('Should fail validation for invalid URL');
			}
			if (!result.errors.some(e => e.includes('URL'))) {
				throw new Error('Error should mention URL');
			}
		}
	]);
}

// ============================================================================
// Utility Function Tests
// ============================================================================

function testUtilityFunctions() {
	runTests('Utility Function Tests', [
		// Test create password template
		() => {
			const template = createPasswordTemplate('测试账号');
			
			if (template.name !== '测试账号') throw new Error('Name mismatch');
			if (template.username !== '') throw new Error('Username should be empty');
			if (template.password !== '') throw new Error('Password should be empty');
			if (template.tags.length !== 0) throw new Error('Tags should be empty');
			if (Object.keys(template.customFields).length !== 0) {
				throw new Error('Custom fields should be empty');
			}
		},
		
		// Test clone password data
		() => {
			const original: PasswordData = {
				name: 'Original',
				url: 'https://example.com',
				username: 'user',
				password: 'pass',
				tags: ['tag1', 'tag2'],
				notes: 'Original notes',
				customFields: { 'field1': 'value1' }
			};
			
			const cloned = clonePasswordData(original);
			
			// Modify original
			original.name = 'Modified';
			original.tags.push('tag3');
			original.customFields['field2'] = 'value2';
			
			// Check clone is independent
			if (cloned.name !== 'Original') throw new Error('Clone should be independent');
			if (cloned.tags.length !== 2) throw new Error('Clone tags should be independent');
			if (Object.keys(cloned.customFields).length !== 1) {
				throw new Error('Clone custom fields should be independent');
			}
		}
	]);
}

// ============================================================================
// Round-trip Tests
// ============================================================================

function testRoundTrip() {
	runTests('Round-trip Tests (Parse -> Serialize -> Parse)', [
		// Test basic round-trip
		() => {
			const originalContent = `## Google账号
地址: https://google.com
用户名: user@gmail.com
密码: mypassword123
标签: #工作 #重要
备注: 主要工作账号`;
			
			const parsed = parsePasswordEntry(originalContent);
			const serialized = serializePassword(parsed);
			const reparsed = parsePasswordEntry(serialized);
			
			if (reparsed.name !== parsed.name) throw new Error('Name mismatch after round-trip');
			if (reparsed.url !== parsed.url) throw new Error('URL mismatch after round-trip');
			if (reparsed.username !== parsed.username) throw new Error('Username mismatch after round-trip');
			if (reparsed.password !== parsed.password) throw new Error('Password mismatch after round-trip');
			if (reparsed.tags.length !== parsed.tags.length) throw new Error('Tags count mismatch after round-trip');
		},
		
		// Test round-trip with custom fields
		() => {
			const originalContent = `## 复杂账号
用户名: complexuser
密码: complexpass123
安全问题: 母亲的姓氏
备用邮箱: backup@email.com
电话: 1234567890`;
			
			const parsed = parsePasswordEntry(originalContent);
			const serialized = serializePassword(parsed);
			const reparsed = parsePasswordEntry(serialized);
			
			if (Object.keys(reparsed.customFields).length !== 3) {
				throw new Error('Custom fields count mismatch after round-trip');
			}
			if (reparsed.customFields['安全问题'] !== '母亲的姓氏') {
				throw new Error('Custom field 1 mismatch after round-trip');
			}
		}
	]);
}

// ============================================================================
// Run All Tests
// ============================================================================

export function runAllTests(): void {
	console.log('\n🧪 Starting Password Parser & Serializer Test Suite...\n');
	
	testTagParsing();
	testTagSerialization();
	testPasswordParsing();
	testPasswordSerialization();
	testValidation();
	testUtilityFunctions();
	testRoundTrip();
	
	console.log('\n✅ Test suite completed!');
}

// Run tests if this file is executed directly
if (require.main === module) {
	runAllTests();
}
