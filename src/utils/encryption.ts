/**
 * Encryption utilities using Web Crypto API
 * Provides secure AES-256-GCM encryption for password storage
 */

export interface EncryptedData {
	ciphertext: string;
	salt: string;
	iv: string;
	algorithm: string;
}

/**
 * Derives a cryptographic key from a password using PBKDF2
 * @param password The user's encryption key/password
 * @param Salt hex string for key derivation
 * @returns CryptoKey object for encryption/decryption
 */
async function deriveKey(password: string, salt: string): Promise<CryptoKey> {
	const encoder = new TextEncoder();
	const keyMaterial = await crypto.subtle.importKey(
		'raw',
		encoder.encode(password),
		'PBKDF2',
		false,
		['deriveKey'],
	);

	return crypto.subtle.deriveKey(
		{
			name: 'PBKDF2',
			salt: encoder.encode(salt),
			iterations: 100000,
			hash: 'SHA-256',
		},
		keyMaterial,
		{ name: 'AES-GCM', length: 256 },
		false,
		['encrypt', 'decrypt'],
	);
}

/**
 * Generates a cryptographically secure random salt
 * @returns Hex string representing the salt
 */
export function generateSalt(): string {
	const salt = new Uint8Array(16);
	crypto.getRandomValues(salt);
	return Array.from(salt)
		.map((b) => b.toString(16).padStart(2, '0'))
		.join('');
}

/**
 * Generates a cryptographically secure random IV (Initialization Vector)
 * @returns Hex string representing the IV
 */
export function generateIV(): string {
	const iv = new Uint8Array(12);
	crypto.getRandomValues(iv);
	return Array.from(iv)
		.map((b) => b.toString(16).padStart(2, '0'))
		.join('');
}

/**
 * Encrypts plaintext data using AES-256-GCM
 * @param plaintext The sensitive data to encrypt
 * @param password The user's encryption key/password
 * @returns Encrypted data object with salt, IV, and ciphertext
 */
export async function encryptPassword(
	plaintext: string,
	password: string,
): Promise<EncryptedData> {
	if (!plaintext || !password) {
		throw new Error('Plaintext and password are required for encryption');
	}

	const salt = generateSalt();
	const iv = generateIV();
	const key = await deriveKey(password, salt);

	const encoder = new TextEncoder();
	const data = encoder.encode(plaintext);

	const ciphertext = await crypto.subtle.encrypt(
		{ name: 'AES-GCM', iv: hexToUint8Array(iv).buffer as any },
		key,
		data,
	);

	return {
		ciphertext: uint8ArrayToHex(new Uint8Array(ciphertext)),
		salt,
		iv,
		algorithm: 'AES-256-GCM',
	};
}

/**
 * Decrypts encrypted data using AES-256-GCM
 * @param encryptedData The encrypted data object
 * @param password The user's encryption key/password
 * @returns Decrypted plaintext string
 */
export async function decryptPassword(
	encryptedData: EncryptedData,
	password: string,
): Promise<string> {
	if (!encryptedData || !password) {
		throw new Error('Encrypted data and password are required for decryption');
	}

	try {
		const key = await deriveKey(password, encryptedData.salt);

		const ciphertext = hexToUint8Array(encryptedData.ciphertext);
		const iv = hexToUint8Array(encryptedData.iv);

		const decrypted = await crypto.subtle.decrypt(
			{ name: 'AES-GCM', iv: iv.buffer as any },
			key,
			ciphertext.buffer as any,
		);

		const decoder = new TextDecoder();
		return decoder.decode(decrypted);
	} catch (error) {
		throw new Error('Decryption failed. Incorrect password or corrupted data.');
	}
}

/**
 * Converts a hex string to Uint8Array
 * @param hex Hex string to convert
 * @returns Uint8Array representation
 */
function hexToUint8Array(hex: string): Uint8Array {
	const cleanHex = hex.replace(/\s/g, '');
	const length = cleanHex.length / 2;
	const array = new Uint8Array(length);

	for (let i = 0; i < length; i++) {
		array[i] = parseInt(cleanHex.substr(i * 2, 2), 16);
	}

	return array as unknown as Uint8Array;
}

/**
 * Converts a Uint8Array to hex string
 * @param array Uint8Array to convert
 * @returns Hex string representation
 */
function uint8ArrayToHex(array: Uint8Array): string {
	return Array.from(array)
		.map((b) => b.toString(16).padStart(2, '0'))
		.join('');
}

/**
 * Serializes encrypted data to JSON string for storage
 * @param encryptedData The encrypted data object
 * @returns JSON string representation
 */
export function serializeEncryptedData(encryptedData: EncryptedData): string {
	return JSON.stringify(encryptedData);
}

/**
 * Deserializes encrypted data from JSON string
 * @param serialized JSON string of encrypted data
 * @returns Encrypted data object
 */
export function deserializeEncryptedData(serialized: string): EncryptedData {
	try {
		const parsed = JSON.parse(serialized);
		
		if (!parsed.ciphertext || !parsed.salt || !parsed.iv) {
			throw new Error('Invalid encrypted data format');
		}
		
		return parsed as EncryptedData;
	} catch (error) {
		throw new Error('Failed to deserialize encrypted data');
	}
}

/**
 * Validates if a string appears to be encrypted data
 * @param data String to validate
 * @returns True if the string appears to be encrypted data
 */
export function isEncryptedData(data: string): boolean {
	try {
		const parsed = JSON.parse(data);
		return (
			typeof parsed === 'object' &&
			typeof parsed.ciphertext === 'string' &&
			typeof parsed.salt === 'string' &&
			typeof parsed.iv === 'string' &&
			typeof parsed.algorithm === 'string'
		);
	} catch {
		return false;
	}
}

/**
 * Hashes a password for verification purposes
 * @param password The password to hash
 * @returns Hashed password string
 */
export async function hashPassword(password: string): Promise<string> {
	const encoder = new TextEncoder();
	const data = encoder.encode(password);
	const hashBuffer = await crypto.subtle.digest('SHA-256', data);
	return Array.from(new Uint8Array(hashBuffer))
		.map((b) => b.toString(16).padStart(2, '0'))
		.join('');
}