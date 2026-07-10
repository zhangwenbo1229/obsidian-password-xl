/**
 * 多语言国际化系统
 * 支持中文和英文，根据 Obsidian 默认语言自动切换
 */

import { moment } from 'obsidian';

export interface Language {
	code: string;
	name: string;
	flag: string;
}

export interface TranslationStrings {
	// 通用
	common: {
		loading: string;
		saving: string;
		loadingFailed: string;
		savingFailed: string;
		empty: string;
		search: string;
		filter: string;
		cancel: string;
		confirm: string;
		delete: string;
		edit: string;
		copy: string;
		add: string;
		settings: string;
		enable: string;
		disable: string;
	};

	// 主界面
	mainView: {
		title: string;
		noPasswords: string;
		noPasswordsHint: string;
		searchPlaceholder: string;
		searchResults: string;
		allPasswords: string;
		favorites: string;
		tags: string;
		recent: string;
	};

	// 卡片相关
	card: {
		username: string;
		password: string;
		email: string;
		phone: string;
		url: string;
		note: string;
		customField: string;
		showPassword: string;
		hidePassword: string;
		copyPassword: string;
		copyUsername: string;
		copyEmail: string;
		copyUrl: string;
		passwordStrength: string;
		weak: string;
		fair: string;
		good: string;
		strong: string;
		addToFavorites: string;
		removeFromFavorites: string;
		expand: string;
		collapse: string;
	};

	// 搜索相关
	search: {
		placeholder: string;
		searchIn: string;
		matches: string;
		noResults: string;
		clearSearch: string;
		advancedSearch: string;
		regex: string;
		caseSensitive: string;
	};

	// 标签相关
	tags: {
		title: string;
		noTags: string;
		createTag: string;
		editTag: string;
		deleteTag: string;
		tagName: string;
		parentTag: string;
		filterMode: string;
		orMode: string;
		andMode: string;
		includeNoTag: string;
		filterByTags: string;
		tagStatistics: string;
		mergeTags: string;
		cloneTag: string;
		exportTags: string;
		importTags: string;
	};

	// 收藏相关
	favorites: {
		title: string;
		noFavorites: string;
		addToFavorites: string;
		removeFromFavorites: string;
		totalFavorites: string;
		recentAdded: string;
		clearFavorites: string;
		exportFavorites: string;
		importFavorites: string;
		goToCard: string;
	};

	// 设置相关
	settings: {
		title: string;
		general: string;
		security: string;
		encryption: string;
		backup: string;
		advanced: string;
		about: string;

		// 通用设置
		storagePath: string;
		storagePathDesc: string;
		defaultView: string;
		defaultViewDesc: string;
		cardSize: string;
		cardSizeDesc: string;
		theme: string;
		themeDesc: string;
		animation: string;
		animationDesc: string;

		// 安全设置
		autoHide: string;
		autoHideDesc: string;
		autoHideTimeout: string;
		clipboardTimeout: string;
		clipboardTimeoutDesc: string;
		passwordStrength: string;
		passwordStrengthDesc: string;
		screenshotProtection: string;
		screenshotProtectionDesc: string;
		autoLock: string;
		autoLockDesc: string;
		autoLockTimeout: string;

		// 加密设置
		encryptionEnabled: string;
		encryptionEnabledDesc: string;
		encryptionKey: string;
		encryptionKeyDesc: string;
		changeKey: string;
		changeKeyDesc: string;

		// 备份设置
		autoBackup: string;
		autoBackupDesc: string;
		backupPath: string;
		backupPathDesc: string;
		backupFrequency: string;
		backupFrequencyDesc: string;

		// 高级设置
		debugMode: string;
		debugModeDesc: string;
		performanceMode: string;
		performanceModeDesc: string;
		virtualScroll: string;
		virtualScrollDesc: string;
		maxCache: string;
		maxCacheDesc: string;

		// 关于
		version: string;
		author: string;
		license: string;
		repository: string;
		bugReport: string;
		featureRequest: string;
	};

	// 错误和警告
	errors: {
		loadFailed: string;
		saveFailed: string;
		invalidFile: string;
		encryptionFailed: string;
		decryptionFailed: string;
		keyNotFound: string;
		clipboardFailed: string;
		fileNotFound: string;
		permissionDenied: string;
		unknownError: string;
	};

	// 成功消息
	success: {
		saved: string;
		deleted: string;
		copied: string;
		encrypted: string;
		decrypted: string;
		imported: string;
		exported: string;
		settingsUpdated: string;
	};

	// 语言设置
	language: {
		title: string;
		auto: string;
		current: string;
		selectLanguage: string;
		restartRequired: string;
	};

	// 设置界面专用
	settingsTab: {
		title: string;
		reload: string;
		
		// 存储设置
		storage: string;
		storageFolder: string;
		storageFolderDesc: string;
		storageFolderPlaceholder: string;
		storageFilePaths: string;
		addStoragePath: string;
		addStoragePathDesc: string;
		addPath: string;
		defaultStoragePath: string;
		defaultStoragePathDesc: string;
		noPathsConfigured: string;
		storageStatistics: string;
		totalPaths: string;
		relativePaths: string;
		absolutePaths: string;
		refresh: string;
		noStoragePaths: string;
		relativePath: string;
		absolutePath: string;
		created: string;
		setDefault: string;
		defaultBadge: string;
		edit: string;
		remove: string;
		cannotRemoveOnlyPath: string;
		setAsDefault: string;
		pathRemoved: string;
		pathAdded: string;
		pathUpdated: string;
		failedAddPath: string;
		failedUpdatePath: string;
		
		// 加密设置
		encryption: string;
		encryptionEnabled: string;
		encryptionEnabledDesc: string;
		encryptionStatusEnabled: string;
		encryptionStatusNotConfigured: string;
		encryptionStatusDisabled: string;
		pleaseSetupKey: string;
		enableEncryption: string;
		enableEncryptionDesc: string;
		keyManagement: string;
		keyStatusActive: string;
		keyStatusInactive: string;
		setKey: string;
		setKeyDesc: string;
		setKeyButton: string;
		generateRandomKey: string;
		verifyKey: string;
		verifyKeyDesc: string;
		verifyKeyButton: string;
		keyHint: string;
		keyHintDesc: string;
		keyHintPlaceholder: string;
		storedHints: string;
		storedHintsDesc: string;
		viewHints: string;
		clearHints: string;
		hintsCleared: string;
		rememberKey: string;
		rememberKeyDesc: string;
		keyCleared: string;
		keyTimeout: string;
		keyTimeoutDesc: string;
		
		// 安全设置
		security: string;
		autoLockTimeout: string;
		autoLockTimeoutDesc: string;
		showPasswordPreview: string;
		showPasswordPreviewDesc: string;
		clipboardClearTimeout: string;
		clipboardClearTimeoutDesc: string;
		autoHidePassword: string;
		autoHidePasswordDesc: string;
		autoHideTimeout: string;
		autoHideTimeoutDesc: string;
		passwordStrengthIndicator: string;
		passwordStrengthIndicatorDesc: string;
		confirmSensitiveActions: string;
		confirmSensitiveActionsDesc: string;
		antiScreenshotProtection: string;
		antiScreenshotProtectionDesc: string;
		
		// UI设置
		ui: string;
		cardLayoutPreference: string;
		cardLayoutPreferenceDesc: string;
		gridView: string;
		listView: string;
		passwordVisibilityDefault: string;
		passwordVisibilityDefaultDesc: string;
		hidden: string;
		visible: string;
		themeColor: string;
		themeColorDesc: string;
		defaultTheme: string;
		blueTheme: string;
		greenTheme: string;
		purpleTheme: string;
		redTheme: string;
		defaultCardTemplate: string;
		defaultCardTemplateDesc: string;
		defaultTemplate: string;
		minimalTemplate: string;
		detailedTemplate: string;
		
		// 高级设置
		advanced: string;
		enableAutoBackup: string;
		enableAutoBackupDesc: string;
		backupFrequency: string;
		backupFrequencyDesc: string;
		autoBackupPath: string;
		autoBackupPathDesc: string;
		maxBackupCount: string;
		maxBackupCountDesc: string;
		
		// 导入导出设置
		importExport: string;
		enableExportEncryption: string;
		enableExportEncryptionDesc: string;
		includeMetadata: string;
		includeMetadataDesc: string;
		importSettings: string;
		importSettingsDesc: string;
		importSettingsButton: string;
		exportSettings: string;
		exportSettingsDesc: string;
		exportSettingsButton: string;
		resetSettings: string;
		resetSettingsDesc: string;
		resetToDefaults: string;
		resetSettingsModal: string;
		resetWarning: string;
		confirmReset: string;
		confirmResetDesc: string;
		resetConfirm: string;
		mergeWithExisting: string;
		mergeWithExistingDesc: string;
		includeSensitive: string;
		includeSensitiveDesc: string;
		
		// 模态框
		setupKey: string;
		setupKeyDesc: string;
		encryptionKey: string;
		encryptionKeyDesc: string;
		encryptionKeyPlaceholder: string;
		confirmEncryptionKey: string;
		confirmEncryptionKeyDesc: string;
		confirmKeyPlaceholder: string;
		setEncryptionKey: string;
		keyStrength: string;
		keyNotEntered: string;
		keyDoesntMeetRequirements: string;
		keySetSuccess: string;
		keyDoesntMatch: string;
		generatedKey: string;
		generatedKeyDesc: string;
		saveKeyWarning: string;
		addPathModal: string;
		addPathModalDesc: string;
		filePath: string;
		filePathDesc: string;
		filePathPlaceholder: string;
		displayName: string;
		displayNameDesc: string;
		displayNamePlaceholder: string;
		relativePathToggle: string;
		relativePathToggleDesc: string;
		
		editPathModal: string;
		saveChanges: string;
		
		importSettingsModal: string;
		importSettingsModalDesc: string;
		selectJsonFile: string;
		import: string;
		pleaseSelectJson: string;
		settingsImported: string;
		importFailed: string;
		
		exportSettingsModal: string;
		exportSettingsModalDesc: string;
		export: string;
		settingsExported: string;
		exportFailed: string;
		
		typeResetToConfirm: string;
		typeResetDesc: string;
		resetPlaceholder: string;
		settingsReset: string;
		resetFailed: string;
		
		verifyKeyModal: string;
		verifyKeyModalDesc: string;
		verifyKeyPlaceholder: string;
		verify: string;
		keyVerificationCompleted: string;
		wontSeeKeyAgain: string;
		copyToClipboard: string;
		keyCopied: string;
		iHaveSavedKey: string;
		
		keyHintsTitle: string;
		noKeyHints: string;
		hintNumber: string;
		hintCreated: string;
		close: string;
	};
}

// 中文语言包
const zhCN: TranslationStrings = {
	common: {
		loading: '加载中...',
		saving: '保存中...',
		loadingFailed: '加载失败',
		savingFailed: '保存失败',
		empty: '暂无数据',
		search: '搜索',
		filter: '筛选',
		cancel: '取消',
		confirm: '确认',
		delete: '删除',
		edit: '编辑',
		copy: '复制',
		add: '添加',
		settings: '设置',
		enable: '启用',
		disable: '禁用',
	},

	mainView: {
		title: '密码管理',
		noPasswords: '暂无密码记录',
		noPasswordsHint: '点击"+"按钮添加您的第一个密码记录',
		searchPlaceholder: '搜索用户名、网站、备注...',
		searchResults: '搜索结果',
		allPasswords: '所有密码',
		favorites: '收藏',
		tags: '标签',
		recent: '最近使用',
	},

	card: {
		username: '用户名',
		password: '密码',
		email: '邮箱',
		phone: '电话',
		url: '网站',
		note: '备注',
		customField: '自定义字段',
		showPassword: '显示密码',
		hidePassword: '隐藏密码',
		copyPassword: '复制密码',
		copyUsername: '复制用户名',
		copyEmail: '复制邮箱',
		copyUrl: '复制网址',
		passwordStrength: '密码强度',
		weak: '弱',
		fair: '一般',
		good: '良好',
		strong: '强',
		addToFavorites: '添加到收藏',
		removeFromFavorites: '取消收藏',
		expand: '展开',
		collapse: '收起',
	},

	search: {
		placeholder: '搜索密码...',
		searchIn: '搜索范围',
		matches: '个匹配',
		noResults: '未找到匹配结果',
		clearSearch: '清除搜索',
		advancedSearch: '高级搜索',
		regex: '正则表达式',
		caseSensitive: '区分大小写',
	},

	tags: {
		title: '标签管理',
		noTags: '暂无标签',
		createTag: '创建标签',
		editTag: '编辑标签',
		deleteTag: '删除标签',
		tagName: '标签名称',
		parentTag: '父标签',
		filterMode: '筛选模式',
		orMode: '或 (OR)',
		andMode: '且 (AND)',
		includeNoTag: '包含无标签项目',
		filterByTags: '按标签筛选',
		tagStatistics: '标签统计',
		mergeTags: '合并标签',
		cloneTag: '克隆标签',
		exportTags: '导出标签',
		importTags: '导入标签',
	},

	favorites: {
		title: '收藏管理',
		noFavorites: '暂无收藏',
		addToFavorites: '添加到收藏',
		removeFromFavorites: '取消收藏',
		totalFavorites: '收藏总数',
		recentAdded: '最近添加',
		clearFavorites: '清空收藏',
		exportFavorites: '导出收藏',
		importFavorites: '导入收藏',
		goToCard: '跳转到卡片',
	},

	settings: {
		title: '设置',
		general: '通用设置',
		security: '安全设置',
		encryption: '加密设置',
		backup: '备份设置',
		advanced: '高级设置',
		about: '关于',

		storagePath: '存储路径',
		storagePathDesc: '账密数据文件存储路径',
		defaultView: '默认视图',
		defaultViewDesc: '选择卡片展示方式',
		cardSize: '卡片大小',
		cardSizeDesc: '调整卡片显示大小',
		theme: '主题设置',
		themeDesc: '选择界面主题风格',
		animation: '动画效果',
		animationDesc: '启用或禁用界面动画',

		autoHide: '自动隐藏密码',
		autoHideDesc: '鼠标不动时自动隐藏密码',
		autoHideTimeout: '自动隐藏时间',
		clipboardTimeout: '剪贴板清空时间',
		clipboardTimeoutDesc: '复制后多久自动清空剪贴板',
		passwordStrength: '密码强度指示',
		passwordStrengthDesc: '显示密码强度提示',
		screenshotProtection: '防截图保护',
		screenshotProtectionDesc: '启用基础防截图功能',
		autoLock: '自动锁定',
		autoLockDesc: '不活动时自动锁定插件',
		autoLockTimeout: '自动锁定时间',

		encryptionEnabled: '启用加密',
		encryptionEnabledDesc: '对密码字段进行加密存储',
		encryptionKey: '加密密钥',
		encryptionKeyDesc: '设置或修改加密密钥',
		changeKey: '修改密钥',
		changeKeyDesc: '更改加密密钥需要重新加密所有密码',

		autoBackup: '自动备份',
		autoBackupDesc: '定期自动备份账密数据',
		backupPath: '备份路径',
		backupPathDesc: '备份数据存储位置',
		backupFrequency: '备份频率',
		backupFrequencyDesc: '设置自动备份间隔时间',

		debugMode: '调试模式',
		debugModeDesc: '启用调试日志输出',
		performanceMode: '性能模式',
		performanceModeDesc: '启用性能优化功能',
		virtualScroll: '虚拟滚动',
		virtualScrollDesc: '大数据集时启用虚拟滚动',
		maxCache: '最大缓存',
		maxCacheDesc: '设置缓存大小限制',

		version: '版本',
		author: '作者',
		license: '许可证',
		repository: '代码仓库',
		bugReport: '报告问题',
		featureRequest: '功能建议',
	},

	errors: {
		loadFailed: '加载数据失败',
		saveFailed: '保存数据失败',
		invalidFile: '无效的文件格式',
		encryptionFailed: '加密失败',
		decryptionFailed: '解密失败',
		keyNotFound: '未找到加密密钥',
		clipboardFailed: '复制到剪贴板失败',
		fileNotFound: '文件未找到',
		permissionDenied: '权限不足',
		unknownError: '未知错误',
	},

	success: {
		saved: '保存成功',
		deleted: '删除成功',
		copied: '复制成功',
		encrypted: '加密成功',
		decrypted: '解密成功',
		imported: '导入成功',
		exported: '导出成功',
		settingsUpdated: '设置已更新',
	},

	language: {
		title: '语言设置',
		auto: '自动检测',
		current: '当前语言',
		selectLanguage: '选择界面语言',
		restartRequired: '更改语言需要重启插件',
	},

	// 设置界面专用
	settingsTab: {
		title: '账密管理器设置',
		reload: '重新加载',
		
		// 存储设置
		storage: '存储设置',
		storageFolder: '存储文件夹',
		storageFolderDesc: '存储密码卡片的文件夹名称',
		storageFolderPlaceholder: '密码卡片',
		storageFilePaths: '存储文件路径',
		addStoragePath: '添加存储路径',
		addStoragePathDesc: '添加新的密码存储文件路径',
		addPath: '添加路径',
		defaultStoragePath: '默认存储路径',
		defaultStoragePathDesc: '存储新密码时使用的默认路径',
		noPathsConfigured: '未配置路径',
		storageStatistics: '存储统计',
		totalPaths: '总计',
		relativePaths: '相对',
		absolutePaths: '绝对',
		refresh: '刷新',
		noStoragePaths: '尚未配置存储路径',
		relativePath: '相对路径',
		absolutePath: '绝对路径',
		created: '创建时间',
		setDefault: '设为默认',
		defaultBadge: '✓ 默认',
		edit: '编辑',
		remove: '移除',
		cannotRemoveOnlyPath: '无法移除唯一的存储路径',
		setAsDefault: '设为默认',
		pathRemoved: '已移除存储路径',
		pathAdded: '已添加存储路径',
		pathUpdated: '已更新存储路径',
		failedAddPath: '添加存储路径失败',
		failedUpdatePath: '更新存储路径失败',
		
		// 加密设置
		encryption: '加密设置',
		encryptionEnabled: '启用加密',
		encryptionEnabledDesc: '对存储的密码进行加密（需要额外设置）',
		encryptionStatusEnabled: '🔒 加密已启用并配置',
		encryptionStatusNotConfigured: '⚠️ 加密已启用但未配置',
		encryptionStatusDisabled: '○ 加密未启用',
		pleaseSetupKey: '请先设置加密密钥',
		enableEncryption: '启用加密',
		enableEncryptionDesc: '加密存储的密码（需要额外设置）',
		keyManagement: '加密密钥管理',
		keyStatusActive: '✓ 加密密钥已激活',
		keyStatusInactive: '○ 未设置加密密钥',
		setKey: '设置加密密钥',
		setKeyDesc: '设置或更改加密密钥（密码加密必需）',
		setKeyButton: '设置密钥',
		generateRandomKey: '生成随机密钥',
		verifyKey: '验证加密密钥',
		verifyKeyDesc: '通过加密和解密测试字符串来验证加密密钥',
		verifyKeyButton: '验证密钥',
		keyHint: '加密密钥提示',
		keyHintDesc: '存储提示以帮助记忆加密密钥（不要存储密钥本身）',
		keyHintPlaceholder: '例如："我最喜欢的度假地点"',
		storedHints: '已存储的密钥提示',
		storedHintsDesc: '您已存储的密钥提示数量',
		viewHints: '查看提示',
		clearHints: '清除提示',
		hintsCleared: '密钥提示已清除',
		rememberKey: '记住加密密钥',
		rememberKeyDesc: '在会话存储中存储加密密钥（浏览器关闭时清除）',
		keyCleared: '加密密钥已从会话中清除',
		keyTimeout: '加密密钥超时',
		keyTimeoutDesc: '自动从会话中清除加密密钥的时间（分钟）（0 表示禁用）',
		
		// 安全设置
		security: '安全设置',
		autoLockTimeout: '自动锁定超时',
		autoLockTimeoutDesc: '不活动后锁定插件的时间（分钟）（0 表示禁用）',
		showPasswordPreview: '显示密码预览',
		showPasswordPreviewDesc: '在卡片列表中显示密码（不推荐在共享屏幕上使用）',
		clipboardClearTimeout: '剪贴板清除超时',
		clipboardClearTimeoutDesc: '复制密码后清除剪贴板的时间（秒）',
		autoHidePassword: '自动隐藏密码',
		autoHidePasswordDesc: '不活动时自动隐藏密码',
		autoHideTimeout: '自动隐藏超时',
		autoHideTimeoutDesc: '不活动时隐藏密码的时间（秒）',
		passwordStrengthIndicator: '密码强度指示器',
		passwordStrengthIndicatorDesc: '在密码卡片上显示密码强度指示器',
		confirmSensitiveActions: '确认敏感操作',
		confirmSensitiveActionsDesc: '对删除卡片等敏感操作显示确认对话框',
		antiScreenshotProtection: '防截图保护',
		antiScreenshotProtectionDesc: '启用基础防截图保护（效果有限）',
		
		// UI设置
		ui: '界面设置',
		cardLayoutPreference: '卡片布局偏好',
		cardLayoutPreferenceDesc: '选择密码卡片的显示方式',
		gridView: '网格视图',
		listView: '列表视图',
		passwordVisibilityDefault: '密码可见性默认值',
		passwordVisibilityDefaultDesc: '卡片中密码可见性的默认状态',
		hidden: '隐藏',
		visible: '可见',
		themeColor: '主题颜色',
		themeColorDesc: '插件界面的颜色主题',
		defaultTheme: '默认',
		blueTheme: '蓝色',
		greenTheme: '绿色',
		purpleTheme: '紫色',
		redTheme: '红色',
		defaultCardTemplate: '默认卡片模板',
		defaultCardTemplateDesc: '创建新密码卡片时使用的模板',
		defaultTemplate: '默认',
		minimalTemplate: '简约',
		detailedTemplate: '详细',
		
		// 高级设置
		advanced: '高级设置',
		enableAutoBackup: '启用自动备份',
		enableAutoBackupDesc: '定期自动备份密码数据',
		backupFrequency: '备份频率',
		backupFrequencyDesc: '设置自动备份间隔时间（小时）',
		autoBackupPath: '自动备份路径',
		autoBackupPathDesc: '设置备份数据的存储路径',
		maxBackupCount: '最大备份数量',
		maxBackupCountDesc: '保留的备份文件最大数量',
		
		// 导入导出设置
		importExport: '导入/导出设置',
		enableExportEncryption: '启用导出加密',
		enableExportEncryptionDesc: '加密导出的密码数据',
		includeMetadata: '在导出中包含元数据',
		includeMetadataDesc: '在导出中包含创建日期、修改日期和其他元数据',
		importSettings: '导入设置',
		importSettingsDesc: '从 JSON 文件导入插件设置',
		importSettingsButton: '导入设置',
		exportSettings: '导出设置',
		exportSettingsDesc: '将当前插件设置导出为 JSON 文件',
		exportSettingsButton: '导出设置',
		resetSettings: '重置设置',
		resetSettingsDesc: '将所有设置重置为默认值',
		resetToDefaults: '重置为默认值',
		resetSettingsModal: '重置设置',
		resetWarning: '⚠️ 警告：这将把所有设置重置为默认值。此操作无法撤销。',
		confirmReset: '确认重置',
		confirmResetDesc: '输入 RESET 确认要重置所有设置',
		resetConfirm: 'RESET',
		mergeWithExisting: '与现有设置合并',
		mergeWithExistingDesc: '启用后，导入的设置将与当前设置合并。否则，所有设置都将被替换。',
		includeSensitive: '包含敏感信息',
		includeSensitiveDesc: '在导出中包含加密密钥提示和其他敏感信息',
		
		// 模态框
		setupKey: '设置加密密钥',
		setupKeyDesc: '创建一个强加密密钥来保护您的密码。此密钥将用于加密和解密您的密码数据。',
		encryptionKey: '加密密钥',
		encryptionKeyDesc: '输入强加密密钥（最少 12 个字符）',
		encryptionKeyPlaceholder: '输入您的加密密钥',
		confirmEncryptionKey: '确认加密密钥',
		confirmEncryptionKeyDesc: '重新输入加密密钥以确认',
		confirmKeyPlaceholder: '确认您的加密密钥',
		setEncryptionKey: '设置加密密钥',
		keyStrength: '密钥强度',
		keyNotEntered: '未输入',
		keyDoesntMeetRequirements: '不符合要求',
		keySetSuccess: '加密密钥设置成功',
		keyDoesntMatch: '加密密钥不匹配',
		generatedKey: '生成的加密密钥',
		generatedKeyDesc: '您的随机加密密钥已生成。请安全保存 - 您需要它来访问加密的密码。',
		saveKeyWarning: '⚠️ 重要提示：现在立即保存此密钥。您将无法再次看到它！',
		
		addPathModal: '添加存储路径',
		addPathModalDesc: '添加新的文件路径来存储密码卡片。您可以使用相对路径（从库根目录）或绝对路径。',
		filePath: '文件路径',
		filePathDesc: '输入存储密码卡片的路径',
		filePathPlaceholder: 'passwords/storage.md',
		displayName: '显示名称',
		displayNameDesc: '此存储路径的友好名称',
		displayNamePlaceholder: '主存储',
		relativePathToggle: '相对路径',
		relativePathToggleDesc: '使用从库根目录的相对路径（推荐）',
		
		editPathModal: '编辑存储路径',
		saveChanges: '保存更改',
		
		importSettingsModal: '导入设置',
		importSettingsModalDesc: '从 JSON 文件导入插件设置。您可以选择与现有设置合并或替换所有设置。',
		selectJsonFile: '选择 JSON 文件',
		import: '导入',
		pleaseSelectJson: '请选择 JSON 文件',
		settingsImported: '设置导入成功',
		importFailed: '导入设置失败',
		
		exportSettingsModal: '导出设置',
		exportSettingsModalDesc: '将当前插件设置导出为 JSON 文件。您可以选择包含加密密钥提示等敏感信息。',
		export: '导出',
		settingsExported: '设置导出成功',
		exportFailed: '导出设置失败',
		
		typeResetToConfirm: '输入 "RESET" 以确认',
		typeResetDesc: '输入 RESET 以确认您要重置所有设置',
		resetPlaceholder: 'RESET',
		settingsReset: '设置已重置为默认值',
		resetFailed: '重置设置失败',
		
		verifyKeyModal: '验证加密密钥',
		verifyKeyModalDesc: '输入您的加密密钥以验证其工作正常：',
		verifyKeyPlaceholder: '输入您的加密密钥',
		verify: '验证',
		keyVerificationCompleted: '密钥验证完成',
		wontSeeKeyAgain: '⚠️ 重要：现在保存此密钥。您将无法再次看到它！',
		copyToClipboard: '复制到剪贴板',
		keyCopied: '密钥已复制到剪贴板',
		iHaveSavedKey: '我已保存密钥',
		
		keyHintsTitle: '已存储的密钥提示',
		noKeyHints: '没有存储密钥提示',
		hintNumber: '提示 #',
		hintCreated: '创建时间',
		close: '关闭',
	},
};

// 英文语言包
const enUS: TranslationStrings = {
	common: {
		loading: 'Loading...',
		saving: 'Saving...',
		loadingFailed: 'Failed to load',
		savingFailed: 'Failed to save',
		empty: 'No data',
		search: 'Search',
		filter: 'Filter',
		cancel: 'Cancel',
		confirm: 'Confirm',
		delete: 'Delete',
		edit: 'Edit',
		copy: 'Copy',
		add: 'Add',
		settings: 'Settings',
		enable: 'Enable',
		disable: 'Disable',
	},

	mainView: {
		title: 'Password Manager',
		noPasswords: 'No passwords yet',
		noPasswordsHint: 'Click "+" button to add your first password',
		searchPlaceholder: 'Search username, website, notes...',
		searchResults: 'Search Results',
		allPasswords: 'All Passwords',
		favorites: 'Favorites',
		tags: 'Tags',
		recent: 'Recent',
	},

	card: {
		username: 'Username',
		password: 'Password',
		email: 'Email',
		phone: 'Phone',
		url: 'Website',
		note: 'Note',
		customField: 'Custom Field',
		showPassword: 'Show Password',
		hidePassword: 'Hide Password',
		copyPassword: 'Copy Password',
		copyUsername: 'Copy Username',
		copyEmail: 'Copy Email',
		copyUrl: 'Copy URL',
		passwordStrength: 'Password Strength',
		weak: 'Weak',
		fair: 'Fair',
		good: 'Good',
		strong: 'Strong',
		addToFavorites: 'Add to Favorites',
		removeFromFavorites: 'Remove from Favorites',
		expand: 'Expand',
		collapse: 'Collapse',
	},

	search: {
		placeholder: 'Search passwords...',
		searchIn: 'Search in',
		matches: 'matches',
		noResults: 'No results found',
		clearSearch: 'Clear search',
		advancedSearch: 'Advanced search',
		regex: 'Regular expression',
		caseSensitive: 'Case sensitive',
	},

	tags: {
		title: 'Tag Manager',
		noTags: 'No tags yet',
		createTag: 'Create tag',
		editTag: 'Edit tag',
		deleteTag: 'Delete tag',
		tagName: 'Tag name',
		parentTag: 'Parent tag',
		filterMode: 'Filter mode',
		orMode: 'OR',
		andMode: 'AND',
		includeNoTag: 'Include items without tags',
		filterByTags: 'Filter by tags',
		tagStatistics: 'Tag statistics',
		mergeTags: 'Merge tags',
		cloneTag: 'Clone tag',
		exportTags: 'Export tags',
		importTags: 'Import tags',
	},

	favorites: {
		title: 'Favorites Manager',
		noFavorites: 'No favorites yet',
		addToFavorites: 'Add to favorites',
		removeFromFavorites: 'Remove from favorites',
		totalFavorites: 'Total favorites',
		recentAdded: 'Recently added',
		clearFavorites: 'Clear favorites',
		exportFavorites: 'Export favorites',
		importFavorites: 'Import favorites',
		goToCard: 'Go to card',
	},

	settings: {
		title: 'Settings',
		general: 'General',
		security: 'Security',
		encryption: 'Encryption',
		backup: 'Backup',
		advanced: 'Advanced',
		about: 'About',

		storagePath: 'Storage path',
		storagePathDesc: 'Path to password data files',
		defaultView: 'Default view',
		defaultViewDesc: 'Choose card display mode',
		cardSize: 'Card size',
		cardSizeDesc: 'Adjust card display size',
		theme: 'Theme',
		themeDesc: 'Select interface theme',
		animation: 'Animation',
		animationDesc: 'Enable or disable animations',

		autoHide: 'Auto hide passwords',
		autoHideDesc: 'Auto hide passwords when inactive',
		autoHideTimeout: 'Auto hide timeout',
		clipboardTimeout: 'Clipboard clear timeout',
		clipboardTimeoutDesc: 'Time to clear clipboard after copying',
		passwordStrength: 'Password strength indicator',
		passwordStrengthDesc: 'Show password strength hints',
		screenshotProtection: 'Screenshot protection',
		screenshotProtectionDesc: 'Enable basic screenshot protection',
		autoLock: 'Auto lock',
		autoLockDesc: 'Auto lock plugin when inactive',
		autoLockTimeout: 'Auto lock timeout',

		encryptionEnabled: 'Enable encryption',
		encryptionEnabledDesc: 'Encrypt password fields for storage',
		encryptionKey: 'Encryption key',
		encryptionKeyDesc: 'Set or change encryption key',
		changeKey: 'Change key',
		changeKeyDesc: 'Changing key requires re-encrypting all passwords',

		autoBackup: 'Auto backup',
		autoBackupDesc: 'Automatically backup password data',
		backupPath: 'Backup path',
		backupPathDesc: 'Location for backup data',
		backupFrequency: 'Backup frequency',
		backupFrequencyDesc: 'Set backup interval',

		debugMode: 'Debug mode',
		debugModeDesc: 'Enable debug logging',
		performanceMode: 'Performance mode',
		performanceModeDesc: 'Enable performance optimizations',
		virtualScroll: 'Virtual scroll',
		virtualScrollDesc: 'Enable virtual scroll for large datasets',
		maxCache: 'Max cache',
		maxCacheDesc: 'Set cache size limit',

		version: 'Version',
		author: 'Author',
		license: 'License',
		repository: 'Repository',
		bugReport: 'Report issue',
		featureRequest: 'Feature request',
	},

	errors: {
		loadFailed: 'Failed to load data',
		saveFailed: 'Failed to save data',
		invalidFile: 'Invalid file format',
		encryptionFailed: 'Encryption failed',
		decryptionFailed: 'Decryption failed',
		keyNotFound: 'Encryption key not found',
		clipboardFailed: 'Failed to copy to clipboard',
		fileNotFound: 'File not found',
		permissionDenied: 'Permission denied',
		unknownError: 'Unknown error',
	},

	success: {
		saved: 'Saved successfully',
		deleted: 'Deleted successfully',
		copied: 'Copied successfully',
		encrypted: 'Encrypted successfully',
		decrypted: 'Decrypted successfully',
		imported: 'Imported successfully',
		exported: 'Exported successfully',
		settingsUpdated: 'Settings updated',
	},

	language: {
		title: 'Language',
		auto: 'Auto detect',
		current: 'Current language',
		selectLanguage: 'Select interface language',
		restartRequired: 'Plugin restart required for language change',
	},

	// Settings tab specific
	settingsTab: {
		title: 'Password Card Manager Settings',
		reload: 'Reload',
		
		// Storage settings
		storage: 'Storage Settings',
		storageFolder: 'Storage folder',
		storageFolderDesc: 'Folder name where password cards will be stored',
		storageFolderPlaceholder: 'Password Cards',
		storageFilePaths: 'Storage File Paths',
		addStoragePath: 'Add storage path',
		addStoragePathDesc: 'Add a new file path for password storage',
		addPath: 'Add Path',
		defaultStoragePath: 'Default storage path',
		defaultStoragePathDesc: 'Default path to use for storing new passwords',
		noPathsConfigured: 'No paths configured',
		storageStatistics: 'Storage statistics',
		totalPaths: 'Total',
		relativePaths: 'Relative',
		absolutePaths: 'Absolute',
		refresh: 'Refresh',
		noStoragePaths: 'No storage paths configured yet',
		relativePath: 'Relative path',
		absolutePath: 'Absolute path',
		created: 'Created',
		setDefault: 'Set Default',
		defaultBadge: '✓ Default',
		edit: 'Edit',
		remove: 'Remove',
		cannotRemoveOnlyPath: 'Cannot remove the only storage path',
		setAsDefault: 'Set as default',
		pathRemoved: 'Removed storage path',
		pathAdded: 'Added storage path',
		pathUpdated: 'Updated storage path',
		failedAddPath: 'Failed to add storage path',
		failedUpdatePath: 'Failed to update storage path',
		
		// Encryption settings
		encryption: 'Encryption Settings',
		encryptionEnabled: 'Enable encryption',
		encryptionEnabledDesc: 'Encrypt stored passwords (requires additional setup)',
		encryptionStatusEnabled: '🔒 Encryption Enabled & Configured',
		encryptionStatusNotConfigured: '⚠️ Encryption Enabled but Not Configured',
		encryptionStatusDisabled: '○ Encryption Disabled',
		pleaseSetupKey: 'Please set up encryption key first',
		enableEncryption: 'Enable encryption',
		enableEncryptionDesc: 'Encrypt stored passwords (requires additional setup)',
		keyManagement: 'Encryption Key Management',
		keyStatusActive: '✓ Encryption key is active',
		keyStatusInactive: '○ No encryption key set',
		setKey: 'Set encryption key',
		setKeyDesc: 'Set or change your encryption key (required for password encryption)',
		setKeyButton: 'Set Key',
		generateRandomKey: 'Generate Random Key',
		verifyKey: 'Verify encryption key',
		verifyKeyDesc: 'Test your encryption key by encrypting and decrypting a test string',
		verifyKeyButton: 'Verify Key',
		keyHint: 'Encryption key hint',
		keyHintDesc: 'Store a hint to help remember your encryption key (do not store the key itself)',
		keyHintPlaceholder: 'e.g., "My favorite vacation spot"',
		storedHints: 'Stored key hints',
		storedHintsDesc: 'Number of key hints you have stored',
		viewHints: 'View Hints',
		clearHints: 'Clear Hints',
		hintsCleared: 'Key hints cleared',
		rememberKey: 'Remember encryption key',
		rememberKeyDesc: 'Store encryption key in session storage (cleared when browser closes)',
		keyCleared: 'Encryption key cleared from session',
		keyTimeout: 'Encryption key timeout',
		keyTimeoutDesc: 'Minutes before encryption key is automatically cleared from session (0 to disable)',
		
		// Security settings
		security: 'Security Settings',
		autoLockTimeout: 'Auto-lock timeout',
		autoLockTimeoutDesc: 'Minutes of inactivity before locking the plugin (0 to disable)',
		showPasswordPreview: 'Show password preview',
		showPasswordPreviewDesc: 'Show passwords in the card list (not recommended for shared screens)',
		clipboardClearTimeout: 'Clipboard clear timeout',
		clipboardClearTimeoutDesc: 'Seconds before clearing clipboard after copying a password',
		autoHidePassword: 'Auto-hide password',
		autoHidePasswordDesc: 'Automatically hide passwords after a period of inactivity',
		autoHideTimeout: 'Auto-hide timeout',
		autoHideTimeoutDesc: 'Seconds before hiding password when inactive',
		passwordStrengthIndicator: 'Password strength indicator',
		passwordStrengthIndicatorDesc: 'Show password strength indicator on password cards',
		confirmSensitiveActions: 'Confirm sensitive actions',
		confirmSensitiveActionsDesc: 'Show confirmation dialog for sensitive operations like deleting cards',
		antiScreenshotProtection: 'Anti-screenshot protection',
		antiScreenshotProtectionDesc: 'Enable basic protection against screenshots (limited effectiveness)',
		
		// UI settings
		ui: 'UI Settings',
		cardLayoutPreference: 'Card layout preference',
		cardLayoutPreferenceDesc: 'Choose how password cards should be displayed',
		gridView: 'Grid View',
		listView: 'List View',
		passwordVisibilityDefault: 'Password visibility default',
		passwordVisibilityDefaultDesc: 'Default state for password visibility in cards',
		hidden: 'Hidden',
		visible: 'Visible',
		themeColor: 'Theme color',
		themeColorDesc: 'Color theme for the plugin interface',
		defaultTheme: 'Default',
		blueTheme: 'Blue',
		greenTheme: 'Green',
		purpleTheme: 'Purple',
		redTheme: 'Red',
		defaultCardTemplate: 'Default card template',
		defaultCardTemplateDesc: 'Template to use when creating new password cards',
		defaultTemplate: 'Default',
		minimalTemplate: 'Minimal',
		detailedTemplate: 'Detailed',
		
		// Advanced settings
		advanced: 'Advanced Settings',
		enableAutoBackup: 'Enable auto backup',
		enableAutoBackupDesc: 'Automatically backup password data at regular intervals',
		backupFrequency: 'Backup frequency',
		backupFrequencyDesc: 'Time between automatic backups (hours)',
		autoBackupPath: 'Auto backup path',
		autoBackupPathDesc: 'Storage path for automatic backup files',
		maxBackupCount: 'Max backup count',
		maxBackupCountDesc: 'Maximum number of backup files to keep',
		
		// Import/Export settings
		importExport: 'Import/Export Settings',
		enableExportEncryption: 'Enable export encryption',
		enableExportEncryptionDesc: 'Encrypt exported password data',
		includeMetadata: 'Include metadata in exports',
		includeMetadataDesc: 'Include creation dates, modification dates, and other metadata in exports',
		importSettings: 'Import settings',
		importSettingsDesc: 'Import plugin settings from a JSON file',
		importSettingsButton: 'Import Settings',
		exportSettings: 'Export settings',
		exportSettingsDesc: 'Export current plugin settings to a JSON file',
		exportSettingsButton: 'Export Settings',
		resetSettings: 'Reset settings',
		resetSettingsDesc: 'Reset all settings to default values',
		resetToDefaults: 'Reset to Defaults',
		resetSettingsModal: 'Reset Settings',
		resetWarning: '⚠️ Warning: This will reset all settings to their default values. This action cannot be undone.',
		confirmReset: 'Confirm reset',
		confirmResetDesc: 'Type RESET to confirm that you want to reset all settings',
		resetConfirm: 'RESET',
		mergeWithExisting: 'Merge with existing settings',
		mergeWithExistingDesc: 'If enabled, imported settings will be merged with current settings. Otherwise, all settings will be replaced.',
		includeSensitive: 'Include sensitive information',
		includeSensitiveDesc: 'Include encryption key hints and other sensitive information in the export',
		
		// Modals
		setupKey: 'Setup Encryption Key',
		setupKeyDesc: 'Create a strong encryption key to protect your passwords. This key will be required to encrypt and decrypt your password data.',
		encryptionKey: 'Encryption key',
		encryptionKeyDesc: 'Enter a strong encryption key (minimum 12 characters)',
		encryptionKeyPlaceholder: 'Enter your encryption key',
		confirmEncryptionKey: 'Confirm encryption key',
		confirmEncryptionKeyDesc: 'Re-enter the encryption key to confirm',
		confirmKeyPlaceholder: 'Confirm your encryption key',
		setEncryptionKey: 'Set Encryption Key',
		keyStrength: 'Key Strength',
		keyNotEntered: 'Not entered',
		keyDoesntMeetRequirements: 'Does not meet requirements',
		keySetSuccess: 'Encryption key set successfully',
		keyDoesntMatch: 'Encryption keys do not match',
		generatedKey: 'Generated Encryption Key',
		generatedKeyDesc: 'Your random encryption key has been generated. Please save it securely - you will need it to access your encrypted passwords.',
		saveKeyWarning: '⚠️ Important: Save this key now. You won\'t be able to see it again!',
		
		addPathModal: 'Add Storage Path',
		addPathModalDesc: 'Add a new file path for storing password cards. You can use relative paths (from vault root) or absolute paths.',
		filePath: 'File path',
		filePathDesc: 'Enter the path where password cards will be stored',
		filePathPlaceholder: 'passwords/storage.md',
		displayName: 'Display name',
		displayNameDesc: 'A friendly name for this storage path',
		displayNamePlaceholder: 'Main Storage',
		relativePathToggle: 'Relative path',
		relativePathToggleDesc: 'Use relative path from vault root (recommended)',
		
		editPathModal: 'Edit Storage Path',
		saveChanges: 'Save Changes',
		
		importSettingsModal: 'Import Settings',
		importSettingsModalDesc: 'Import plugin settings from a JSON file. You can choose to merge with existing settings or replace all settings.',
		selectJsonFile: 'Select JSON file',
		import: 'Import',
		pleaseSelectJson: 'Please select a JSON file',
		settingsImported: 'Settings imported successfully',
		importFailed: 'Failed to import settings',
		
		exportSettingsModal: 'Export Settings',
		exportSettingsModalDesc: 'Export current plugin settings to a JSON file. You can choose to include sensitive information like encryption key hints.',
		export: 'Export',
		settingsExported: 'Settings exported successfully',
		exportFailed: 'Failed to export settings',
		
		typeResetToConfirm: 'Type "RESET" to confirm',
		typeResetDesc: 'Type RESET to confirm that you want to reset all settings',
		resetPlaceholder: 'RESET',
		settingsReset: 'Settings reset to defaults',
		resetFailed: 'Failed to reset settings',
		
		verifyKeyModal: 'Verify Encryption Key',
		verifyKeyModalDesc: 'Enter your encryption key to verify it works correctly:',
		verifyKeyPlaceholder: 'Enter your encryption key',
		verify: 'Verify',
		keyVerificationCompleted: 'Key verification completed',
		wontSeeKeyAgain: '⚠️ Important: Save this key now. You won\'t be able to see it again!',
		copyToClipboard: 'Copy to Clipboard',
		keyCopied: 'Key copied to clipboard',
		iHaveSavedKey: 'I Have Saved the Key',
		
		keyHintsTitle: 'Stored Key Hints',
		noKeyHints: 'No key hints stored',
		hintNumber: 'Hint #',
		hintCreated: 'Created',
		close: 'Close',
	},
};

// 支持的语言列表
export const SUPPORTED_LANGUAGES: Language[] = [
	{ code: 'zh-CN', name: '简体中文', flag: '🇨🇳' },
	{ code: 'en-US', name: 'English', flag: '🇺🇸' },
];

/**
 * 国际化管理器
 */
export class I18nManager {
	private currentLanguage: string = 'auto'; // 'auto' 表示自动检测
	private currentLocale: string = 'zh-CN'; // 当前实际使用的语言
	private translations: Map<string, TranslationStrings> = new Map();

	constructor() {
		// 注册语言包
		this.translations.set('zh-CN', zhCN);
		this.translations.set('en-US', enUS);

		// 初始化默认语言
		this.currentLocale = this.detectLanguage();
	}

	/**
	 * 检测系统语言
	 */
	private detectLanguage(): string {
		// 如果设置为自动，则检测 Obsidian 语言
		if (this.currentLanguage === 'auto') {
			const obsidianLocale = moment.locale();
			
			// 检测是否为中文
			if (obsidianLocale.startsWith('zh')) {
				return 'zh-CN';
			}
			
			// 默认使用英文
			return 'en-US';
		}
		
		// 使用用户指定的语言
		return this.currentLanguage;
	}

	/**
	 * 设置语言
	 */
	setLanguage(language: string): void {
		this.currentLanguage = language;
		this.currentLocale = this.detectLanguage();
	}

	/**
	 * 获取当前语言
	 */
	getCurrentLanguage(): string {
		return this.currentLocale;
	}

	/**
	 * 获取当前语言设置（可能为 'auto'）
	 */
	getLanguageSetting(): string {
		return this.currentLanguage;
	}

	/**
	 * 获取翻译文本
	 */
	t(key: string): string {
		const keys = key.split('.');
		let value: any = this.translations.get(this.currentLocale);

		for (const k of keys) {
			if (value && typeof value === 'object') {
				value = value[k];
			} else {
				// 如果找不到翻译，返回 key 本身
				return key;
			}
		}

		return typeof value === 'string' ? value : key;
	}

	/**
	 * 获取所有翻译字符串
	 */
	getTranslations(): TranslationStrings {
		return this.translations.get(this.currentLocale) || enUS;
	}

	/**
	 * 获取支持的语言列表
	 */
	getSupportedLanguages(): Language[] {
		return SUPPORTED_LANGUAGES;
	}

	/**
	 * 格式化数字
	 */
	formatNumber(num: number): string {
		if (this.currentLocale === 'zh-CN') {
			return num.toLocaleString('zh-CN');
		}
		return num.toLocaleString('en-US');
	}

	/**
	 * 格式化日期
	 */
	formatDate(date: Date): string {
		if (this.currentLocale === 'zh-CN') {
			return date.toLocaleDateString('zh-CN', {
				year: 'numeric',
				month: 'long',
				day: 'numeric'
			});
		}
		return date.toLocaleDateString('en-US', {
			year: 'numeric',
			month: 'short',
			day: 'numeric'
		});
	}

	/**
	 * 格式化时间
	 */
	formatTime(date: Date): string {
		if (this.currentLocale === 'zh-CN') {
			return date.toLocaleTimeString('zh-CN');
		}
		return date.toLocaleTimeString('en-US');
	}

	/**
	 * 格式化日期时间
	 */
	formatDateTime(date: Date): string {
		if (this.currentLocale === 'zh-CN') {
			return date.toLocaleString('zh-CN', {
				year: 'numeric',
				month: 'long',
				day: 'numeric',
				hour: '2-digit',
				minute: '2-digit'
			});
		}
		return date.toLocaleString('en-US', {
			year: 'numeric',
			month: 'short',
			day: 'numeric',
			hour: '2-digit',
			minute: '2-digit'
		});
	}
}

// 创建全局实例
let i18nInstance: I18nManager | null = null;

/**
 * 获取 i18n 管理器实例
 */
export function getI18nManager(): I18nManager {
	if (!i18nInstance) {
		i18nInstance = new I18nManager();
	}
	return i18nInstance;
}

/**
 * 翻译辅助函数
 */
export function t(key: string): string {
	return getI18nManager().t(key);
}

/**
 * 初始化多语言系统
 */
export function initI18n(language: string = 'auto'): void {
	const manager = getI18nManager();
	manager.setLanguage(language);
}