import { App, normalizePath, TFile, TFolder } from 'obsidian';
import { FilePathConfig, PasswordCard, PasswordData } from '../types';
import { ensurePasswordEntryIds, parsePasswordFile } from './password-parser';
import { serializePassword, serializePasswordFile } from './password-serializer';
import { movePasswordEntryAcrossFiles, reorderPasswordEntries } from './password-order';
import {
	encryptPasswordField,
	isPasswordEncrypted,
	serializePasswordWithEncryption,
} from './encrypted-password-handler';
import {
	encryptPassword,
	decryptPassword,
	deserializeEncryptedData,
	serializeEncryptedData,
} from './encryption';
import { withPasswordId } from './password-id';

export interface PasswordLoadError {
	path: string;
	message: string;
}

export interface PasswordLoadResult {
	cards: PasswordCard[];
	errors: PasswordLoadError[];
	lockedCount: number;
}

interface PendingMoveTransaction {
	version: 1;
	sourcePath: string;
	targetPath: string;
	cardId: string;
}

function getMoveTransactionKey(app: App): string {
	return `password-xl-move-transaction:${app.vault.getName()}`;
}

function saveMoveTransaction(app: App, transaction: PendingMoveTransaction): void {
	app.saveLocalStorage(getMoveTransactionKey(app), transaction);
}

function clearMoveTransaction(app: App): void {
	app.saveLocalStorage(getMoveTransactionKey(app), null);
}

async function recoverPendingMove(app: App): Promise<void> {
	const stored: unknown = app.loadLocalStorage(getMoveTransactionKey(app));
	if (typeof stored !== 'object' || stored === null) return;
	const transaction = stored as PendingMoveTransaction;
	const source = app.vault.getAbstractFileByPath(getVaultPath(transaction.sourcePath));
	const target = app.vault.getAbstractFileByPath(getVaultPath(transaction.targetPath));
	if (!(source instanceof TFile)) {
		clearMoveTransaction(app);
		return;
	}
	const sourceEntries = parsePasswordFile(await app.vault.read(source));
	const sourceIndex = sourceEntries.findIndex((entry) => entry.id === transaction.cardId);
	const targetEntries = target instanceof TFile
		? parsePasswordFile(await app.vault.read(target))
		: [];
	const existsInTarget = targetEntries.some((entry) => entry.id === transaction.cardId);
	if (sourceIndex >= 0 && existsInTarget) {
		sourceEntries.splice(sourceIndex, 1);
		await app.vault.modify(source, serializePasswordFile(sourceEntries));
	}
	clearMoveTransaction(app);
}

function getVaultPath(path: string): string {
	const rawPath = path.trim().replace(/\\/g, '/');
	const segments = rawPath.split('/');

	if (
		!rawPath ||
		rawPath.startsWith('/') ||
		/^[a-zA-Z]:\//.test(rawPath) ||
		segments.includes('..')
	) {
		throw new Error('Password storage paths must stay inside the vault');
	}

	return normalizePath(rawPath);
}

async function ensureParentFolders(app: App, filePath: string): Promise<void> {
	const parts = filePath.split('/');
	parts.pop();

	let currentPath = '';
	for (const part of parts) {
		currentPath = currentPath ? `${currentPath}/${part}` : part;
		if (!app.vault.getAbstractFileByPath(currentPath)) {
			await app.vault.createFolder(currentPath);
		}
	}
}

function toPasswordCard(
	data: PasswordData,
	file: TFile,
	index: number,
	isEncrypted: boolean,
	isLocked: boolean,
): PasswordCard {
	return {
		id: data.id ?? `${file.path}:${index}`,
		title: data.name,
		url: data.url || undefined,
		username: data.username || undefined,
		password: isEncrypted ? undefined : data.password || undefined,
		encryptedPassword: isEncrypted ? data.password : undefined,
		notes: data.notes || undefined,
		tags: [...data.tags],
		customFields: { ...data.customFields },
		isEncrypted,
		isLocked,
		sourcePath: file.path,
		createdAt: file.stat.ctime,
		updatedAt: file.stat.mtime,
	};
}

export async function loadPasswordCards(
	app: App,
	storagePaths: FilePathConfig[],
): Promise<PasswordLoadResult> {
	const cards: PasswordCard[] = [];
	const errors: PasswordLoadError[] = [];
	let lockedCount = 0;
	try {
		await recoverPendingMove(app);
	} catch (error) {
		// Keep the transaction journal for a later recovery attempt, but do not let one
		// damaged move target prevent every other configured file from loading.
		errors.push({
			path: 'pending cross-file move',
			message: error instanceof Error ? error.message : String(error),
		});
	}

	for (const pathConfig of storagePaths) {
		try {
			if (!pathConfig.isRelative) {
				throw new Error('Absolute password storage paths are not supported');
			}

			const filePath = getVaultPath(pathConfig.path);
			const abstractFile = app.vault.getAbstractFileByPath(filePath);
			if (!abstractFile) {
				continue;
			}
			if (!(abstractFile instanceof TFile)) {
				throw new Error('Configured password storage path is not a file');
			}

			let content = await app.vault.cachedRead(abstractFile);
			const migration = ensurePasswordEntryIds(content);
			if (migration.changed) {
				content = await app.vault.process(abstractFile, (current) => ensurePasswordEntryIds(current).content);
			}
			const entries = parsePasswordFile(content);

			for (const [index, entry] of entries.entries()) {
				const isEncrypted = isPasswordEncrypted(entry.password);
				const isLocked = isEncrypted;
				if (isLocked) lockedCount++;

				cards.push(toPasswordCard(
					entry,
					abstractFile,
					index,
					isEncrypted,
					isLocked,
				));
			}
		} catch (error) {
			errors.push({
				path: pathConfig.path,
				message: error instanceof Error ? error.message : String(error),
			});
		}
	}

	return { cards, errors, lockedCount };
}

export async function appendPassword(
	app: App,
	storagePath: string,
	data: PasswordData,
	encrypt: boolean,
): Promise<void> {
	const filePath = getVaultPath(storagePath);
	const markdown = await serializePasswordWithEncryption(withPasswordId(data), encrypt);
	const abstractFile = app.vault.getAbstractFileByPath(filePath);

	if (abstractFile) {
		if (!(abstractFile instanceof TFile)) {
			throw new Error('Configured password storage path is not a file');
		}

		const existingContent = await app.vault.read(abstractFile);
		const separator = existingContent.trim().length > 0 ? '\n\n' : '';
		await app.vault.modify(
			abstractFile,
			`${existingContent.trimEnd()}${separator}${markdown}\n`,
		);
		return;
	}

	await ensureParentFolders(app, filePath);
	await app.vault.create(filePath, `${markdown}\n`);
}

export async function appendPasswords(
	app: App,
	storagePath: string,
	passwords: PasswordData[],
	encrypt: boolean,
): Promise<void> {
	const filePath = getVaultPath(storagePath);
	const sections: string[] = [];
	for (const password of passwords) {
		sections.push(await serializePasswordWithEncryption(withPasswordId(password), encrypt));
	}
	const markdown = `${sections.join('\n\n')}\n`;
	const abstractFile = app.vault.getAbstractFileByPath(filePath);
	if (abstractFile) {
		if (!(abstractFile instanceof TFile)) {
			throw new Error('Configured password storage path is not a file');
		}
		const existing = await app.vault.read(abstractFile);
		const separator = existing.trim().length > 0 ? '\n\n' : '';
		await app.vault.modify(abstractFile, `${existing.trimEnd()}${separator}${markdown}`);
		return;
	}
	await ensureParentFolders(app, filePath);
	await app.vault.create(filePath, markdown);
}

function getPasswordCardLocation(card: PasswordCard): { filePath: string; cardId: string } {
	if (!card.sourcePath) {
		throw new Error('Password card source path is missing');
	}

	const filePath = getVaultPath(card.sourcePath);
	return { filePath, cardId: card.id };
}

async function getPasswordFileEntries(
	app: App,
	card: PasswordCard,
): Promise<{ file: TFile; entries: PasswordData[]; index: number }> {
	const { filePath, cardId } = getPasswordCardLocation(card);
	const abstractFile = app.vault.getAbstractFileByPath(filePath);
	if (!(abstractFile instanceof TFile)) {
		throw new Error('Password storage file was not found');
	}

	const entries = parsePasswordFile(await app.vault.read(abstractFile));
	const index = entries.findIndex((entry) => entry.id === cardId);
	if (index < 0) {
		throw new Error('Password card no longer exists in its source file');
	}

	return { file: abstractFile, entries, index };
}

export async function updatePassword(
	app: App,
	card: PasswordCard,
	data: PasswordData,
	encrypt: boolean,
): Promise<void> {
	const { file, entries, index } = await getPasswordFileEntries(app, card);
	const updatedData = { ...data, id: card.id };
	entries[index] = encrypt ? await encryptPasswordField(updatedData) : updatedData;
	await app.vault.modify(file, serializePasswordFile(entries));
}

export async function movePassword(
	app: App,
	card: PasswordCard,
	targetPath: string,
	data: PasswordData,
	encrypt: boolean,
): Promise<void> {
	const source = await getPasswordFileEntries(app, card);
	const normalizedTargetPath = getVaultPath(targetPath);
	if (normalizedTargetPath === source.file.path) {
		const updatedData = { ...data, id: card.id };
		source.entries[source.index] = encrypt ? await encryptPasswordField(updatedData) : updatedData;
		await app.vault.modify(source.file, serializePasswordFile(source.entries));
		return;
	}

	const processedData = encrypt ? await encryptPasswordField({ ...data, id: card.id }) : { ...data, id: card.id };
	const targetAbstractFile = app.vault.getAbstractFileByPath(normalizedTargetPath);
	if (targetAbstractFile && !(targetAbstractFile instanceof TFile)) {
		throw new Error('目标存储路径不是文件');
	}
	const targetFile = targetAbstractFile instanceof TFile ? targetAbstractFile : null;
	const targetOriginal = targetFile ? await app.vault.read(targetFile) : '';
	const targetEntry = serializePassword(processedData);
	const targetContent = targetOriginal.trim().length > 0
		? `${targetOriginal.trimEnd()}\n\n${targetEntry}\n`
		: `${targetEntry}\n`;
	const sourceOriginal = await app.vault.read(source.file);
	const sourceEntries = [...source.entries];
	sourceEntries.splice(source.index, 1);
	const sourceContent = serializePasswordFile(sourceEntries);

	let createdTarget: TFile | null = null;
	saveMoveTransaction(app, {
		version: 1,
		sourcePath: source.file.path,
		targetPath: normalizedTargetPath,
		cardId: card.id,
	});
	try {
		if (targetFile) {
			await app.vault.modify(targetFile, targetContent);
		} else {
			await ensureParentFolders(app, normalizedTargetPath);
			createdTarget = await app.vault.create(normalizedTargetPath, targetContent);
		}
		await app.vault.modify(source.file, sourceContent);
		clearMoveTransaction(app);
	} catch (error) {
		if (createdTarget) {
			await app.vault.delete(createdTarget).catch(() => undefined);
		} else if (targetFile) {
			await app.vault.modify(targetFile, targetOriginal).catch(() => undefined);
		}
		await app.vault.modify(source.file, sourceOriginal).catch(() => undefined);
		clearMoveTransaction(app);
		throw error;
	}
}

export async function deletePassword(app: App, card: PasswordCard): Promise<void> {
	const { file, entries, index } = await getPasswordFileEntries(app, card);
	entries.splice(index, 1);
	await app.vault.modify(file, serializePasswordFile(entries));
}

export async function reorderPasswordFile(
	app: App,
	sourcePath: string,
	orderedCardIds: string[],
): Promise<void> {
	const filePath = getVaultPath(sourcePath);
	const file = app.vault.getAbstractFileByPath(filePath);
	if (!(file instanceof TFile)) {
		throw new Error('密码存储文件不存在');
	}
	const entries = parsePasswordFile(await app.vault.read(file));
	const reordered = reorderPasswordEntries(entries, sourcePath, orderedCardIds);
	await app.vault.modify(file, serializePasswordFile(reordered));
}

export async function movePasswordCardAcrossFiles(
	app: App,
	draggedCard: PasswordCard,
	targetCard: PasswordCard,
	insertAfter: boolean,
): Promise<void> {
	const source = await getPasswordFileEntries(app, draggedCard);
	const target = await getPasswordFileEntries(app, targetCard);
	if (source.file.path === target.file.path) {
		throw new Error('跨文件移动要求原文件与目标文件不同');
	}
	const sourceOriginal = await app.vault.read(source.file);
	const targetOriginal = await app.vault.read(target.file);
	const moved = movePasswordEntryAcrossFiles(
		source.entries,
		source.index,
		target.entries,
		target.index,
		insertAfter,
	);
	const sourceContent = serializePasswordFile(moved.sourceEntries);
	const targetContent = serializePasswordFile(moved.targetEntries);
	saveMoveTransaction(app, {
		version: 1,
		sourcePath: source.file.path,
		targetPath: target.file.path,
		cardId: draggedCard.id,
	});

	try {
		await app.vault.modify(target.file, targetContent);
		await app.vault.modify(source.file, sourceContent);
		clearMoveTransaction(app);
	} catch (error) {
		await Promise.allSettled([
			app.vault.modify(source.file, sourceOriginal),
			app.vault.modify(target.file, targetOriginal),
		]);
		clearMoveTransaction(app);
		throw error;
	}
}

export async function encryptPlaintextPasswordsForStorage(
	app: App,
	storagePaths: FilePathConfig[],
): Promise<void> {
	const staged: Array<{ file: TFile; original: string; encrypted: string }> = [];
	for (const pathConfig of storagePaths) {
		if (!pathConfig.isRelative) continue;
		const file = app.vault.getAbstractFileByPath(getVaultPath(pathConfig.path));
		if (!(file instanceof TFile)) continue;
		const original = await app.vault.read(file);
		const entries = parsePasswordFile(original);
		let changed = false;
		for (let index = 0; index < entries.length; index++) {
			const entry = entries[index];
			if (!entry || isPasswordEncrypted(entry.password)) continue;
			entries[index] = await encryptPasswordField(entry);
			changed = true;
		}
		if (changed) staged.push({ file, original, encrypted: serializePasswordFile(entries) });
	}
	const written: typeof staged = [];
	try {
		for (const item of staged) {
			await app.vault.modify(item.file, item.encrypted);
			written.push(item);
		}
	} catch (error) {
		await Promise.allSettled(written.map((item) => app.vault.modify(item.file, item.original)));
		throw error;
	}
}

export async function validateEncryptionKeyForStorage(
	app: App,
	storagePaths: FilePathConfig[],
	key: string,
): Promise<boolean | null> {
	let foundEncryptedEntry = false;

	for (const pathConfig of storagePaths) {
		if (!pathConfig.isRelative) {
			continue;
		}

		const filePath = getVaultPath(pathConfig.path);
		const abstractFile = app.vault.getAbstractFileByPath(filePath);
		if (!(abstractFile instanceof TFile)) {
			continue;
		}

		const entries = parsePasswordFile(await app.vault.cachedRead(abstractFile));
		for (const entry of entries) {
			if (!isPasswordEncrypted(entry.password)) {
				continue;
			}

			try {
				const encryptedData = deserializeEncryptedData(entry.password.substring(4));
				foundEncryptedEntry = true;
				await decryptPassword(encryptedData, key);
			} catch {
				if (isCompactEncryptedPassword(entry.password)) {
					return false;
				}
			}
		}
	}

	return foundEncryptedEntry ? true : null;
}

function isCompactEncryptedPassword(password: string): boolean {
	try {
		deserializeEncryptedData(password.substring(4));
		return true;
	} catch {
		return false;
	}
}

export async function rotateEncryptionKeyForStorage(
	app: App,
	storagePaths: FilePathConfig[],
	oldKey: string,
	newKey: string,
	previousVerifier?: string,
): Promise<{ rollback: () => Promise<void>; commit: () => Promise<void> }> {
	const staged: Array<{ file: TFile; original: string; rotated: string }> = [];

	for (const pathConfig of storagePaths) {
		if (!pathConfig.isRelative) continue;
		const file = app.vault.getAbstractFileByPath(getVaultPath(pathConfig.path));
		if (!(file instanceof TFile)) continue;

		const original = await app.vault.read(file);
		const entries = parsePasswordFile(original);
		let changed = false;
		for (const entry of entries) {
			if (!isPasswordEncrypted(entry.password)) continue;
			const encrypted = deserializeEncryptedData(entry.password.substring(4));
			const plaintext = await decryptPassword(encrypted, oldKey);
			entry.password = `ENC:${serializeEncryptedData(await encryptPassword(plaintext, newKey))}`;
			changed = true;
		}
		if (changed) {
			staged.push({ file, original, rotated: serializePasswordFile(entries) });
		}
	}

	const recoveryFolder = normalizePath(`.password-xl-recovery/key-rotation-${Date.now()}`);
	const recoveryItems: Array<{ originalPath: string; backupPath: string }> = [];
	for (const [index, item] of staged.entries()) {
		const backupPath = normalizePath(`${recoveryFolder}/${index}.md`);
		await ensureParentFolders(app, backupPath);
		await app.vault.create(backupPath, item.original);
		recoveryItems.push({ originalPath: item.file.path, backupPath });
	}
	const manifestPath = normalizePath(`${recoveryFolder}/manifest.json`);
	await app.vault.create(manifestPath, JSON.stringify({
		version: 1,
		items: recoveryItems,
		previousVerifier: previousVerifier ?? null,
	}, null, 2));

	const cleanupRecovery = async () => {
		const folder = app.vault.getAbstractFileByPath(recoveryFolder);
		if (folder instanceof TFolder) await app.vault.delete(folder, true);
	};
	const restoreOriginals = async () => {
		for (const item of staged) await app.vault.modify(item.file, item.original);
		await cleanupRecovery();
	};

	const written: Array<{ file: TFile; original: string }> = [];
	try {
		for (const item of staged) {
			await app.vault.modify(item.file, item.rotated);
			written.push({ file: item.file, original: item.original });
		}
	} catch (error) {
		await Promise.allSettled(written.map((item) => app.vault.modify(item.file, item.original)));
		await cleanupRecovery().catch(() => undefined);
		throw error;
	}

	return {
		rollback: restoreOriginals,
		commit: cleanupRecovery,
	};
}

export async function recoverInterruptedKeyRotation(
	app: App,
): Promise<{ recovered: boolean; previousVerifier?: string }> {
	const manifests = app.vault.getFiles().filter((file) => (
		file.path.startsWith('.password-xl-recovery/key-rotation-') && file.name === 'manifest.json'
	));
	let recovered = false;
	let previousVerifier: string | undefined;
	for (const manifestFile of manifests) {
		const parsed = JSON.parse(await app.vault.read(manifestFile)) as {
			version?: number;
			items?: Array<{ originalPath: string; backupPath: string }>;
			previousVerifier?: string | null;
		};
		if (parsed.version !== 1 || !Array.isArray(parsed.items)) continue;
		if (typeof parsed.previousVerifier === 'string') previousVerifier = parsed.previousVerifier;
		for (const item of parsed.items) {
			const backup = app.vault.getAbstractFileByPath(item.backupPath);
			const original = app.vault.getAbstractFileByPath(item.originalPath);
			if (!(backup instanceof TFile)) continue;
			const content = await app.vault.read(backup);
			if (original instanceof TFile) await app.vault.modify(original, content);
			else {
				await ensureParentFolders(app, item.originalPath);
				await app.vault.create(item.originalPath, content);
			}
		}
		const folder = manifestFile.parent;
		if (folder) await app.vault.delete(folder, true);
		recovered = true;
	}
	return { recovered, previousVerifier };
}
