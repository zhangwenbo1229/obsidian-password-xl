/**
 * Sample Password Data for Testing
 * Contains example password entries for testing the parser and validator
 */

import { PasswordData } from '../types';

/**
 * Sample password entries that demonstrate all features
 */
export const samplePasswords: PasswordData[] = [
	{
		name: 'GitHub 账户',
		url: 'https://github.com',
		username: 'developer@example.com',
		password: 'ghp_SampleToken123456',
		tags: ['开发', '工作', '代码托管'],
		notes: '主要用于公司项目代码管理，API Token有效期到2025年底',
		customFields: {
			'备份邮箱': 'backup@example.com',
			'2FA密钥': 'TOTP'
		}
	},
	{
		name: 'AWS 控制台',
		url: 'https://console.aws.amazon.com',
		username: 'admin@company.com',
		password: 'AwsSamplePassword!2025',
		tags: ['云服务', '工作', '基础设施'],
		notes: '生产环境访问权限，需要定期轮换密钥',
		customFields: {
			'账户ID': '123456789012',
			'区域': 'us-east-1',
			'MFA设备': 'Virtual'
		}
	},
	{
		name: '公司邮箱',
		url: 'https://outlook.office.com',
		username: 'employee@company.com',
		password: 'EmailSamplePassword123',
		tags: ['工作', '通讯'],
		notes: '用于日常邮件沟通和日历管理',
		customFields: {
			'服务器地址': 'outlook.office365.com',
			'协议': 'IMAP4',
			'端口': '993'
		}
	},
	{
		name: '个人银行',
		url: 'https://bank.example.com',
		username: 'zhangshan',
		password: 'BankPassword789!',
		tags: ['金融', '个人'],
		notes: '主要用于个人理财和工资管理',
		customFields: {
			'安全问题1': '母亲的姓氏',
			'安全问题2': '出生城市',
			'备用手机': '13800138000'
		}
	},
	{
		name: 'Netflix',
		url: 'https://netflix.com',
		username: 'family@example.com',
		password: 'NetflixPassword2025',
		tags: ['娱乐', '家庭'],
		notes: '家庭会员，支持4个屏幕同时观看',
		customFields: {
			'会员类型': 'Premium',
			'到期日期': '2025-12-31',
			'支付方式': '信用卡'
		}
	}
];

/**
 * Single password entry example
 */
export const singlePasswordExample: PasswordData = {
	name: 'Google 账户',
	url: 'https://accounts.google.com',
	username: 'user@gmail.com',
	password: 'GoogleSamplePass123',
	tags: ['个人', '邮件', '云存储'],
	notes: '主要个人账户，关联Gmail和Google Drive',
	customFields: {
		'恢复邮箱': 'recovery@gmail.com',
		'恢复电话': '+86 138 0000 0000',
		'2FA': '已启用'
	}
};

/**
 * Minimal password entry example
 */
export const minimalPasswordExample: PasswordData = {
	name: '测试账户',
	url: '',
	username: 'test@example.com',
	password: 'TestPassword123',
	tags: [],
	notes: '',
	customFields: {}
};

/**
 * Password entry with complex custom fields
 */
export const complexPasswordExample: PasswordData = {
	name: 'VPN 服务',
	url: 'https://vpn.company.com',
	username: 'employee@company.com',
	password: 'VpnSecurePassword2025!',
	tags: ['工作', '网络', '远程'],
	notes: '远程办公必需，支持多设备同时连接',
	customFields: {
		'服务器地址': 'vpn.company.com',
		'协议': 'OpenVPN',
		'端口': '1194',
		'证书文件': '/path/to/cert.ovpn',
		'连接方式': 'UDP',
		'设备限制': '5台设备',
		'到期日期': '2025-06-30',
		'技术支持': 'support@company.com'
	}
};

/**
 * Sample markdown content for testing parser
 */
export const sampleMarkdownContent = `## GitHub 账户
地址: https://github.com
用户名: developer@example.com
密码: ghp_SampleToken123456
标签: #开发 #工作 #代码托管
备注: 主要用于公司项目代码管理，API Token有效期到2025年底
备份邮箱: backup@example.com
2FA密钥: TOTP

## AWS 控制台
地址: https://console.aws.amazon.com
用户名: admin@company.com
密码: AwsSamplePassword!2025
标签: #云服务 #工作 #基础设施
备注: 生产环境访问权限，需要定期轮换密钥
账户ID: 123456789012
区域: us-east-1
MFA设备: Virtual
`;

/**
 * Sample markdown content for single entry
 */
export const singleEntryMarkdown = `## Google 账户
地址: https://accounts.google.com
用户名: user@gmail.com
密码: GoogleSamplePass123
标签: #个人 #邮件 #云存储
备注: 主要个人账户，关联Gmail和Google Drive
恢复邮箱: recovery@gmail.com
恢复电话: +86 138 0000 0000
2FA: 已启用
`;

/**
 * Empty/minimal markdown examples for edge case testing
 */
export const edgeCaseExamples = {
	emptyContent: '',
	onlyHeader: '## 测试账户',
	missingFields: `## 测试账户
用户名: test@example.com
`,
	invalidUrl: `## 测试账户
地址: not-a-valid-url
用户名: test@example.com
密码: password123
`,
	multiLineNotes: `## 测试账户
用户名: test@example.com
密码: password123
备注: 这是第一行备注
这是第二行备注
这是第三行备注
`
};
