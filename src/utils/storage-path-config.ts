import { FilePathConfig } from '../types';

export function createFilePathConfig(
	path: string,
	name: string,
	isRelative = true,
): FilePathConfig {
	if (!isRelative) throw new Error('Password storage must use a vault-relative path');
	const normalizedPath = path.trim().replace(/\\/g, '/');
	if (
		!normalizedPath ||
		normalizedPath.startsWith('/') ||
		/^[a-zA-Z]:\//.test(normalizedPath) ||
		normalizedPath.split('/').includes('..')
	) {
		throw new Error('Invalid vault-relative password storage path');
	}
	if (!name.trim()) throw new Error('Storage path display name is required');
	return {
		path: normalizedPath,
		name: name.trim(),
		isRelative: true,
		createdAt: Date.now(),
		lastAccessed: Date.now(),
	};
}
