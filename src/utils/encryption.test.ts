import assert from 'node:assert/strict';
import test from 'node:test';
import { PasswordData } from '../types';
import {
	decryptStoredPassword,
	isPasswordEncrypted,
	parsePasswordContentWithDecryption,
	serializePasswordWithEncryption,
} from './encrypted-password-handler';
import { parsePasswordFile } from './password-parser';
import {
	clearKeyFromSession,
	storeKeyInSession,
} from './key-manager';
import { deserializeEncryptedData, isEncryptedData } from './encryption';

const TEST_PASSWORD: PasswordData = {
	id: '11111111-1111-4111-8111-111111111111',
	name: 'Test account',
	url: 'https://example.com/login',
	username: 'user@example.com',
	password: 'secret:with:colons',
	tags: ['test'],
	notes: 'first line\nsecond line',
	customFields: {
		'邮箱': 'backup@example.com',
		'电话': '+86 138 0000 0000',
	},
};

test('encrypted serialization is fail-closed and round-trips', async () => {
	clearKeyFromSession();
	await assert.rejects(
		serializePasswordWithEncryption(TEST_PASSWORD, true),
		/Encryption key not available/,
	);

	storeKeyInSession('StrongEncryptionKey-123!');
	const serialized = await serializePasswordWithEncryption(TEST_PASSWORD, true);
	const storedEntry = parsePasswordFile(serialized)[0];
	assert.ok(storedEntry);
	assert.equal(isPasswordEncrypted(storedEntry.password), true);
	assert.notEqual(storedEntry.password, TEST_PASSWORD.password);
	assert.equal(storedEntry.password.includes('{'), false);
	assert.ok(storedEntry.password.length < 140);
	assert.equal(
		await decryptStoredPassword(storedEntry.password, 'StrongEncryptionKey-123!'),
		TEST_PASSWORD.password,
	);

	const decryptedEntry = (await parsePasswordContentWithDecryption(serialized))[0];
	assert.ok(decryptedEntry);
	assert.deepEqual(decryptedEntry, TEST_PASSWORD);

	clearKeyFromSession();
});

test('legacy JSON encrypted payloads are rejected', () => {
	const legacy = JSON.stringify({
		ciphertext: '00',
		salt: '00',
		iv: '00',
		algorithm: 'AES-256-GCM',
	});
	assert.equal(isEncryptedData(legacy), false);
	assert.throws(() => deserializeEncryptedData(legacy), /deserialize/);
});
