import { App, TFile } from 'obsidian';
import ExcelJS from 'exceljs';
import Papa from 'papaparse';
import { FilePathConfig, PasswordData } from '../types';
import { decryptPassword, deserializeEncryptedData } from './encryption';
import { isPasswordEncrypted } from './encrypted-password-handler';
import { parsePasswordFile } from './password-parser';

type TransferRow = {
	'标题': string;
	'网站': string;
	'用户名': string;
	'密码': string;
	'标签': string;
	'备注': string;
	'自定义字段': string;
};

const HEADERS: Array<keyof TransferRow> = [
	'标题', '网站', '用户名', '密码', '标签', '备注', '自定义字段',
];

export async function loadPasswordsForExport(
	app: App,
	storagePaths: FilePathConfig[],
	key: string | null,
): Promise<PasswordData[]> {
	const passwords: PasswordData[] = [];
	for (const pathConfig of storagePaths) {
		if (!pathConfig.isRelative) continue;
		const file = app.vault.getAbstractFileByPath(pathConfig.path);
		if (!(file instanceof TFile)) continue;
		for (const entry of parsePasswordFile(await app.vault.read(file))) {
			if (isPasswordEncrypted(entry.password)) {
				if (!key) throw new Error('存在加密密码，请先设置并解锁加密密钥');
				entry.password = await decryptPassword(
					deserializeEncryptedData(entry.password.substring(4)),
					key,
				);
			}
			passwords.push(entry);
		}
	}
	return passwords;
}

export function downloadPasswordsAsCsv(passwords: PasswordData[]): void {
	const csv = `\uFEFF${Papa.unparse(passwords.map(toTransferRow), { newline: '\r\n' })}`;
	downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'password-xl.csv');
}

export async function downloadPasswordsAsExcel(passwords: PasswordData[]): Promise<void> {
	const buffer = await serializePasswordsToExcel(passwords);
	downloadBlob(
		new Blob([buffer], {
			type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
		}),
		'password-xl.xlsx',
	);
}

export async function serializePasswordsToExcel(passwords: PasswordData[]): Promise<ArrayBuffer> {
	const workbook = new ExcelJS.Workbook();
	const sheet = workbook.addWorksheet('密码');
	sheet.addRow(HEADERS);
	for (const password of passwords) {
		const row = toTransferRow(password);
		sheet.addRow(HEADERS.map((header) => row[header]));
	}
	sheet.getRow(1).font = { bold: true };
	sheet.columns.forEach((column, index) => {
		column.width = index === 5 || index === 6 ? 28 : 20;
	});
	return workbook.xlsx.writeBuffer();
}

export async function parsePasswordTransferFile(file: File): Promise<PasswordData[]> {
	const extension = file.name.split('.').pop()?.toLowerCase();
	if (extension === 'csv') {
		return parsePasswordCsv(await file.text());
	}
	if (extension === 'xlsx') {
		return parsePasswordExcel(await file.arrayBuffer());
	}
	throw new Error('仅支持 CSV 或 XLSX 文件');
}

export function parsePasswordCsv(content: string): PasswordData[] {
	const result = Papa.parse<Record<string, string>>(content.replace(/^\uFEFF/, ''), {
		header: true,
		skipEmptyLines: 'greedy',
		transformHeader: (header) => header.trim(),
	});
	if (result.errors.length > 0) {
		throw new Error(`CSV 解析失败：${result.errors[0]?.message ?? '格式错误'}`);
	}
	return validatePasswords(result.data.map(fromRecord));
}

export async function parsePasswordExcel(buffer: ArrayBuffer): Promise<PasswordData[]> {
	const workbook = new ExcelJS.Workbook();
	await workbook.xlsx.load(buffer);
	const sheet = workbook.worksheets[0];
	if (!sheet) throw new Error('Excel 文件中没有工作表');
	const headers = new Map<number, string>();
	sheet.getRow(1).eachCell((cell, column) => headers.set(column, cell.text.trim()));
	const passwords: PasswordData[] = [];
	for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber++) {
		const row = sheet.getRow(rowNumber);
		const record: Record<string, string> = {};
		headers.forEach((header, column) => {
			record[header] = row.getCell(column).text;
		});
		if (Object.values(record).some((value) => value.trim().length > 0)) {
			passwords.push(fromRecord(record));
		}
	}
	return validatePasswords(passwords);
}

function toTransferRow(password: PasswordData): TransferRow {
	return {
		'标题': password.name,
		'网站': password.url,
		'用户名': password.username,
		'密码': password.password,
		'标签': password.tags.join(', '),
		'备注': password.notes,
		'自定义字段': JSON.stringify(password.customFields),
	};
}

function fromRecord(record: Record<string, string>): PasswordData {
	return {
		name: getField(record, ['标题', '名称', 'name', 'title']),
		url: getField(record, ['网站', '网址', '地址', 'url']),
		username: getField(record, ['用户名', 'username']),
		password: getField(record, ['密码', 'password']),
		tags: getField(record, ['标签', 'tags'])
			.split(/[,，;]/)
			.map((tag) => tag.trim().replace(/^#/, ''))
			.filter(Boolean),
		notes: getField(record, ['备注', 'notes']),
		customFields: parseCustomFields(getField(record, ['自定义字段', 'customFields', 'custom fields'])),
	};
}

function getField(record: Record<string, string>, names: string[]): string {
	const entry = Object.entries(record).find(([key]) =>
		names.some((name) => key.trim().toLowerCase() === name.toLowerCase()),
	);
	return entry?.[1]?.trim() ?? '';
}

function parseCustomFields(value: string): Record<string, string> {
	if (!value) return {};
	try {
		const parsed: unknown = JSON.parse(value);
		if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
			throw new Error('自定义字段必须是 JSON 对象');
		}
		return Object.fromEntries(
			Object.entries(parsed).map(([key, fieldValue]) => [key, String(fieldValue ?? '')]),
		);
	} catch (error) {
		throw new Error(`自定义字段解析失败：${error instanceof Error ? error.message : String(error)}`);
	}
}

function validatePasswords(passwords: PasswordData[]): PasswordData[] {
	if (passwords.length === 0) throw new Error('文件中没有可导入的密码记录');
	passwords.forEach((password, index) => {
		if (!password.name) throw new Error(`第 ${index + 2} 行缺少标题`);
		if (!password.username) throw new Error(`第 ${index + 2} 行缺少用户名`);
		if (!password.password) throw new Error(`第 ${index + 2} 行缺少密码`);
	});
	return passwords;
}

function downloadBlob(blob: Blob, filename: string): void {
	const url = URL.createObjectURL(blob);
	const link = createEl('a');
	link.href = url;
	link.download = filename;
	link.click();
	window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
