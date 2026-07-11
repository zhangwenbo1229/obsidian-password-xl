import assert from 'node:assert/strict';
import test from 'node:test';
import {
	parsePasswordCsv,
	parsePasswordExcel,
	serializePasswordsToExcel,
} from './password-file-transfer';
import { PasswordData } from '../types';

const sample: PasswordData = {
	name: '测试账户',
	url: 'https://example.com',
	username: 'user@example.com',
	password: 'p@ss,word\nline2',
	tags: ['工作', '重要'],
	notes: '第一行\n第二行',
	customFields: { 手机号: '13800000000' },
};

test('CSV import handles quoted commas and line breaks', () => {
	const csv = '\uFEFF标题,网站,用户名,密码,标签,备注,自定义字段\r\n' +
		'测试账户,https://example.com,user@example.com,"p@ss,word\nline2","工作, 重要","第一行\n第二行","{""手机号"":""13800000000""}"';
	assert.deepEqual(parsePasswordCsv(csv), [sample]);
});

test('Excel export and import round-trip password data', async () => {
	const buffer = await serializePasswordsToExcel([sample]);
	assert.deepEqual(await parsePasswordExcel(buffer), [sample]);
});
