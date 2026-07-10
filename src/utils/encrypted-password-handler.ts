/**
 * Encrypted Password Handler
 * Integrates encryption/decryption with password serialization/deserialization
 */

import { PasswordData } from '../types';
import { serializePassword, serializePasswordFile } from './password-serializer';
import { parsePasswordFile, parsePasswordEntry } from './password-parser';
import { 
	encryptPassword, 
	decryptPassword, 
	serializeEncryptedData, 
	deserializeEncryptedData,
	isEncryptedData 
} from './encryption';
import { getKeyFromSession } from './key-manager';

/**
 * Encrypts a password field in the password data
 * @param data The password data to encrypt
 * @returns Password data with encrypted password field
 */
export async function encryptPasswordField(data: PasswordData): Promise<PasswordData> {
	const key = getKeyFromSession();
	if (!key) {
		throw new Error('Encryption key not available. Please set up encryption first.');
	}

	if (!data.password || data.password.trim() === '') {
		return data; // No password to encrypt
	}

	try {
		const encryptedData = await encryptPassword(data.password, key);
		const serialized = serializeEncryptedData(encryptedData);
		
		return {
			...data,
			password: `ENC:${serialized}`
		};
	} catch (error) {
		console.error('Failed to encrypt password:', error);
		throw new Error('Failed to encrypt password. Please check your encryption key.');
	}
}

/**
 * Decrypts a password field in the password data
 * @param data The password data with potentially encrypted password
 * @returns Password data with decrypted password field
 */
export async function decryptPasswordField(data: PasswordData): Promise<PasswordData> {
	if (!data.password || data.password.trim() === '') {
		return data; // No password to decrypt
	}

	// Check if password is encrypted
	if (!data.password.startsWith('ENC:')) {
		return data; // Password is not encrypted
	}

	const key = getKeyFromSession();
	if (!key) {
		throw new Error('Encryption key not available. Please provide your encryption key to decrypt passwords.');
	}

	try {
		const encryptedDataStr = data.password.substring(4); // Remove 'ENC:' prefix
		const encryptedData = deserializeEncryptedData(encryptedDataStr);
		const decrypted = await decryptPassword(encryptedData, key);
		
		return {
			...data,
			password: decrypted
		};
	} catch (error) {
		console.error('Failed to decrypt password:', error);
		throw new Error('Failed to decrypt password. Please check your encryption key.');
	}
}

/**
 * Encrypts all password fields in an array of password data
 * @param passwords Array of password data to encrypt
 * @returns Array with encrypted password fields
 */
export async function encryptPasswordFields(passwords: PasswordData[]): Promise<PasswordData[]> {
	const encrypted: PasswordData[] = [];
	
	for (const password of passwords) {
		try {
			const encryptedData = await encryptPasswordField(password);
			encrypted.push(encryptedData);
		} catch (error) {
			console.error(`Failed to encrypt password for ${password.name}:`, error);
			// Still include the original data if encryption fails
			encrypted.push(password);
		}
	}
	
	return encrypted;
}

/**
 * Decrypts all password fields in an array of password data
 * @param passwords Array of password data with potentially encrypted passwords
 * @returns Array with decrypted password fields
 */
export async function decryptPasswordFields(passwords: PasswordData[]): Promise<PasswordData[]> {
	const decrypted: PasswordData[] = [];
	
	for (const password of passwords) {
		try {
			const decryptedData = await decryptPasswordField(password);
			decrypted.push(decryptedData);
		} catch (error) {
			console.error(`Failed to decrypt password for ${password.name}:`, error);
			// Still include the encrypted data if decryption fails
			decrypted.push(password);
		}
	}
	
	return decrypted;
}

/**
 * Serializes password data to markdown with optional encryption
 * @param data The password data to serialize
 * @param encrypt Whether to encrypt the password field
 * @returns Markdown string representation
 */
export async function serializePasswordWithEncryption(
	data: PasswordData, 
	encrypt: boolean = true
): Promise<string> {
	let processData = data;
	
	if (encrypt) {
		try {
			processData = await encryptPasswordField(data);
		} catch (error) {
			console.warn('Encryption failed, saving without encryption:', error);
		}
	}
	
	return serializePassword(processData);
}

/**
 * Serializes multiple password entries to markdown with optional encryption
 * @param passwords Array of password data to serialize
 * @param encrypt Whether to encrypt password fields
 * @returns Complete markdown file content
 */
export async function serializePasswordFileWithEncryption(
	passwords: PasswordData[], 
	encrypt: boolean = true
): Promise<string> {
	let processPasswords = passwords;
	
	if (encrypt) {
		try {
			processPasswords = await encryptPasswordFields(passwords);
		} catch (error) {
			console.warn('Encryption failed, saving without encryption:', error);
		}
	}
	
	return serializePasswordFile(processPasswords);
}

/**
 * Parses password content from markdown with automatic decryption
 * @param content The markdown content to parse
 * @returns Array of parsed password data with decrypted passwords
 */
export async function parsePasswordContentWithDecryption(content: string): Promise<PasswordData[]> {
	const parsed = parsePasswordFile(content);
	
	try {
		return await decryptPasswordFields(parsed);
	} catch (error) {
		console.warn('Decryption failed, returning encrypted data:', error);
		return parsed;
	}
}

/**
 * Checks if a password field appears to be encrypted
 * @param password The password field value to check
 * @returns True if the password appears to be encrypted
 */
export function isPasswordEncrypted(password: string): boolean {
	if (!password || password.trim() === '') {
		return false;
	}
	
	if (password.startsWith('ENC:')) {
		const encryptedPart = password.substring(4);
		return isEncryptedData(encryptedPart);
	}
	
	return false;
}

/**
 * Gets encryption status for password data
 * @param data The password data to check
 * @returns Object with encryption status information
 */
export function getEncryptionStatus(data: PasswordData): {
	hasPassword: boolean;
	isEncrypted: boolean;
	needsKey: boolean;
} {
	const hasPassword = !!(data.password && data.password.trim() !== '');
	const isEncrypted = hasPassword && isPasswordEncrypted(data.password);
	
	return {
		hasPassword,
		isEncrypted,
		needsKey: isEncrypted && !getKeyFromSession()
	};
}

/**
 * Batch encrypts passwords for better performance
 * @param passwords Array of password data to encrypt
 * @param batchSize Number of passwords to process in parallel
 * @returns Array with encrypted password fields
 */
export async function batchEncryptPasswords(
	passwords: PasswordData[], 
	batchSize: number = 10
): Promise<PasswordData[]> {
	const results: PasswordData[] = [];
	
	for (let i = 0; i < passwords.length; i += batchSize) {
		const batch = passwords.slice(i, i + batchSize);
		const encrypted = await Promise.all(
			batch.map(data => encryptPasswordField(data))
		);
		results.push(...encrypted);
	}
	
	return results;
}

/**
 * Batch decrypts passwords for better performance
 * @param passwords Array of password data to decrypt
 * @param batchSize Number of passwords to process in parallel
 * @returns Array with decrypted password fields
 */
export async function batchDecryptPasswords(
	passwords: PasswordData[], 
	batchSize: number = 10
): Promise<PasswordData[]> {
	const results: PasswordData[] = [];
	
	for (let i = 0; i < passwords.length; i += batchSize) {
		const batch = passwords.slice(i, i + batchSize);
		const decrypted = await Promise.all(
			batch.map(data => decryptPasswordField(data))
		);
		results.push(...decrypted);
	}
	
	return results;
}