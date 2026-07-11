/**
 * Encryption utilities using Web Crypto API
 * Provides secure AES-256-GCM encryption for password storage
 */

export interface EncryptedData {
	ciphertext: string;
	salt: string;
	iv: string;
	algorithm: string;
	version?: 2;
	iterations?: number;
}

const SALT_BYTE_LENGTH = 16;
const IV_BYTE_LENGTH = 12;
const CURRENT_FORMAT_VERSION = 2;
const CURRENT_PBKDF2_ITERATIONS = 200000;

/**
 * Derives a cryptographic key from a password using PBKDF2
 * @param password The user's encryption key/password
 * @param Salt hex string for key derivation
 * @returns CryptoKey object for encryption/decryption
 */
async function deriveKey(
	password: string,
	salt: string,
	iterations = 100000,
	useRawSalt = false,
): Promise<CryptoKey> {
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
			salt: (useRawSalt ? hexToUint8Array(salt) : encoder.encode(salt)).buffer as ArrayBuffer,
			iterations,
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
	const key = await deriveKey(password, salt, CURRENT_PBKDF2_ITERATIONS, true);

	const encoder = new TextEncoder();
	const data = encoder.encode(plaintext);

	const ciphertext = await crypto.subtle.encrypt(
		{ name: 'AES-GCM', iv: hexToUint8Array(iv).buffer as ArrayBuffer },
		key,
		data,
	);

	return {
		ciphertext: uint8ArrayToHex(new Uint8Array(ciphertext)),
		salt,
		iv,
		algorithm: 'AES-256-GCM',
		version: CURRENT_FORMAT_VERSION,
		iterations: CURRENT_PBKDF2_ITERATIONS,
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
		const key = await deriveKey(
			password,
			encryptedData.salt,
			encryptedData.iterations ?? 100000,
			encryptedData.version === CURRENT_FORMAT_VERSION,
		);

		const ciphertext = hexToUint8Array(encryptedData.ciphertext);
		const iv = hexToUint8Array(encryptedData.iv);

		const decrypted = await crypto.subtle.decrypt(
			{ name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
			key,
			ciphertext.buffer as ArrayBuffer,
		);

		const decoder = new TextDecoder();
		return decoder.decode(decrypted);
	} catch {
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
		array[i] = parseInt(cleanHex.substring(i * 2, i * 2 + 2), 16);
	}

	return array;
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
	const salt = hexToUint8Array(encryptedData.salt);
	const iv = hexToUint8Array(encryptedData.iv);
	const ciphertext = hexToUint8Array(encryptedData.ciphertext);
	if (salt.length !== SALT_BYTE_LENGTH || iv.length !== IV_BYTE_LENGTH || ciphertext.length < 17) {
		throw new Error('Invalid encrypted data format');
	}
	const iterations = encryptedData.iterations ?? CURRENT_PBKDF2_ITERATIONS;
	const packed = new Uint8Array(1 + 4 + salt.length + iv.length + ciphertext.length);
	packed[0] = CURRENT_FORMAT_VERSION;
	new DataView(packed.buffer).setUint32(1, iterations, false);
	packed.set(salt, 5);
	packed.set(iv, 5 + salt.length);
	packed.set(ciphertext, 5 + salt.length + iv.length);
	return `2.${uint8ArrayToBase64Url(packed)}`;
}

/**
 * Deserializes encrypted data from JSON string
 * @param serialized JSON string of encrypted data
 * @returns Encrypted data object
 */
export function deserializeEncryptedData(serialized: string): EncryptedData {
	try {
		if (serialized.startsWith('2.')) {
			const packed = base64UrlToUint8Array(serialized.substring(2));
			if (packed[0] !== CURRENT_FORMAT_VERSION || packed.length <= 5 + SALT_BYTE_LENGTH + IV_BYTE_LENGTH + 16) {
				throw new Error('Invalid encrypted data format');
			}
			const iterations = new DataView(packed.buffer, packed.byteOffset, packed.byteLength).getUint32(1, false);
			if (iterations < 100000 || iterations > 2000000) throw new Error('Invalid PBKDF2 iterations');
			return {
				salt: uint8ArrayToHex(packed.slice(5, 5 + SALT_BYTE_LENGTH)),
				iv: uint8ArrayToHex(packed.slice(5 + SALT_BYTE_LENGTH, 5 + SALT_BYTE_LENGTH + IV_BYTE_LENGTH)),
				ciphertext: uint8ArrayToHex(packed.slice(5 + SALT_BYTE_LENGTH + IV_BYTE_LENGTH)),
				algorithm: 'AES-256-GCM',
				version: 2,
				iterations,
			};
		}
		const packed = base64UrlToUint8Array(serialized);
		if (packed.length <= SALT_BYTE_LENGTH + IV_BYTE_LENGTH + 16) {
			throw new Error('Invalid encrypted data format');
		}
		return {
			salt: uint8ArrayToHex(packed.slice(0, SALT_BYTE_LENGTH)),
			iv: uint8ArrayToHex(packed.slice(SALT_BYTE_LENGTH, SALT_BYTE_LENGTH + IV_BYTE_LENGTH)),
			ciphertext: uint8ArrayToHex(packed.slice(SALT_BYTE_LENGTH + IV_BYTE_LENGTH)),
			algorithm: 'AES-256-GCM',
		};
	} catch {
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
		deserializeEncryptedData(data);
		return true;
	} catch {
		return false;
	}
}

function uint8ArrayToBase64Url(bytes: Uint8Array): string {
	let binary = '';
	for (let index = 0; index < bytes.length; index++) {
		binary += String.fromCharCode(bytes[index] ?? 0);
	}
	return btoa(binary)
		.replace(/\+/g, '-')
		.replace(/\//g, '_')
		.replace(/=+$/g, '');
}

function base64UrlToUint8Array(value: string): Uint8Array {
	if (!value || !/^[A-Za-z0-9_-]+$/.test(value)) {
		throw new Error('Invalid Base64URL data');
	}
	const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
	const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
	const binary = atob(padded);
	const bytes = new Uint8Array(binary.length);
	for (let index = 0; index < binary.length; index++) {
		bytes[index] = binary.charCodeAt(index);
	}
	return bytes;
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
